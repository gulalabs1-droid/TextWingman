// app/api/strategy-chat/route.ts
export const runtime = "nodejs";
export const maxDuration = 60;

import { NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { getUserTier, ensureAdminAccess, hasPro } from "@/lib/entitlements";
import { getContextCategory, COACHING_PHILOSOPHY, DRAFT_LABELS, TONE_OPTIONS } from "@/lib/context-category";
import { buildRequestAnalytics, type RequestAnalytics } from "@/lib/analytics-server";
import { chatParams } from '@/lib/models';
import { clipText, rateLimit, sanitizeChatHistory, tooManyRequests } from '@/lib/api-guards';
import { chooseEngine, coachMode } from '@/lib/coach-routing';
import { diversify, qualityRubric, repeatedSlot } from '@/lib/reply-diversity';
import { replySafetyInstructions } from '@/lib/reply-safety';
import { getClientIp } from '@/lib/request-identity';
import { parseCoachReply, visibleCoachText, type CoachStreamEvent } from '@/lib/coach-stream';
import { FREE_REPLY_LIMIT, freeLimitReached, replyUsageCutoff } from '@/lib/usage-limits';
import { buildProfileBlock, loadCoachProfile } from '@/lib/coach-profile';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createSupabaseAdminClient(url, key);
}

async function trackFreeUsage(req: Request, userId: string | null, requestAnalytics: RequestAnalytics) {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    console.error("Strategy chat usage tracking unavailable");
    return NextResponse.json(
      { error: "Service temporarily unavailable. Please try again." },
      { status: 503 }
    );
  }

  const cutoffTime = replyUsageCutoff();
  const { ip, fingerprint, userAgent } = requestAnalytics.identity;

  let query = supabase
    .from("usage_logs")
    .select("*", { count: "exact", head: true })
    .eq("action", "generate_reply")
    .gte("created_at", cutoffTime);

  if (userId) {
    query = query.eq("user_id", userId);
  } else {
    query = query.or(`ip_address.eq.${ip},fingerprint.eq.${fingerprint}`);
  }

  const { count, error: countError } = await query;
  if (countError) {
    console.error("Strategy chat usage check failed:", countError);
    return NextResponse.json(
      { error: "Unable to verify usage. Please try again." },
      { status: 503 }
    );
  }

  if (freeLimitReached(count || 0)) {
    return NextResponse.json(
      {
        error: "Usage limit reached",
        message: `You've reached your limit of ${FREE_REPLY_LIMIT} free uses per 24 hours. Upgrade to Pro for unlimited access.`,
      },
      { status: 429 }
    );
  }

  const { data: usageLog, error: insertError } = await supabase.from("usage_logs").insert({
    ip_address: ip,
    user_id: userId,
    user_agent: userAgent,
    action: "generate_reply",
    fingerprint,
    metadata: requestAnalytics.metadata,
  }).select('id').single();

  if (insertError) {
    console.error("Strategy chat usage insert failed:", insertError);
    return NextResponse.json(
      { error: "Unable to track usage. Please try again." },
      { status: 503 }
    );
  }

  return usageLog?.id || null;
}

// ── Option 2: Context Extraction Agent ──────────────────
interface ContextExtraction {
  their_tone: string;
  topic: string;
  open_questions: string[];
  must_acknowledge: string[];
}

async function extractContext(
  threadText: string,
  relationshipContext: string
): Promise<ContextExtraction | null> {
  try {
    const res = await openai.chat.completions.create(chatParams('reply', {
      messages: [
        {
          role: "system",
          content: `You are a conversation context extractor. Analyze the thread and return ONLY valid JSON:
{
  "their_tone": ${TONE_OPTIONS[getContextCategory(relationshipContext)]},
  "topic": "logistics" | "flirting" | "conflict" | "safety" | "smalltalk" | "catching_up" | "planning" | "emotional" | "work_request" | "feedback" | "scheduling",
  "open_questions": ["unanswered questions from either side"],
  "must_acknowledge": ["things that CANNOT be ignored — compliments, vulnerable moments, direct questions, plans proposed, requests"]
}
Rules:
- their_tone = the OTHER person's tone in their last 2-3 messages
- open_questions = things asked but not yet answered
- must_acknowledge = if they said something vulnerable, asked a direct question, or proposed plans/requests — MUST address it`,
        },
        {
          role: "user",
          content: `THREAD:\n${threadText}\nRELATIONSHIP: ${relationshipContext}`,
        },
      ],
      temperature: 0.2,
      max_tokens: 300,
      response_format: { type: "json_object" },
    }));
    return JSON.parse(res.choices[0].message.content || "null");
  } catch {
    return null;
  }
}

// ── Option 1: RuleAgent Verification ────────────────────
async function verifyDrafts(
  drafts: { shorter?: string; spicier?: string; softer?: string },
  strategyContext: string
): Promise<{ shorter?: string; spicier?: string; softer?: string }> {
  try {
    const res = await openai.chat.completions.create(chatParams('reply', {
      messages: [
        {
          role: "system",
          content: `You are a strict reply verifier. Check each draft against ALL rules. If a draft violates any rule, rewrite it minimally to pass while keeping the original tone and intent.

Hard Rules (fail if broken):
1. Word count ≤18 (count carefully)
2. Respect the user's emoji habits.
3. Avoid pressure. Honest apologies and polite requests are appropriate.
4. No double questions (only one ? allowed per draft)
5. No dead-end phrases ("lol", "idk", "maybe", "we'll see", "same", "ok" alone) unless strategy says playful/sarcasm
6. Respect requests for distance. Do not force a follow-up.
7. Must match strategy energy (pull_back = not eager, escalate = not withdrawn, keep_short = shorter should be 2-4 words)
8. Must sound like a real person, not a chatbot
9. If the other person shared something specific, at least one draft must reference it
10. Keep the user's own voice: don't change casing, length range or punctuation habits unless a rule above requires it

${qualityRubric}
Return ONLY valid JSON:
{"shorter": "verified or fixed text", "spicier": "verified or fixed text", "softer": "verified or fixed text"}

If a draft already passes all rules, return it unchanged.`,
        },
        {
          role: "user",
          content: `${strategyContext}\nDRAFTS: ${JSON.stringify(drafts)}`,
        },
      ],
      temperature: 0.2,
      max_tokens: 300,
      response_format: { type: "json_object" },
    }));
    const parsed = JSON.parse(res.choices[0].message.content || "{}");
    if (!['shorter','spicier','softer'].every(key => typeof parsed?.[key] === 'string' && parsed[key].trim())) return drafts;
    return {
      shorter: parsed.shorter || drafts.shorter,
      spicier: parsed.spicier || drafts.spicier,
      softer: parsed.softer || drafts.softer,
    };
  } catch {
    return drafts; // Fail open — return originals if verification crashes
  }
}

export async function POST(req: Request) {
  const started = Date.now();
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let isPro = false;

  if (user?.id && user.email) {
    await ensureAdminAccess(user.id, user.email);
    const entitlement = await getUserTier(user.id, user.email, user.app_metadata);
    isPro = hasPro(entitlement.tier);
  }

  const limit = rateLimit(`strategy-chat:${user?.id || getClientIp(req)}`, 20, 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);

  const body = await req.json().catch(() => null);
  const { strategy, context, analytics, stream } = body || {};
  const threadContext = clipText(body?.threadContext, 12000) || '';
  const recent = sanitizeChatHistory(body?.chatHistory, 40);
  // Retain the opening request when trimming long conversations, never prior sessions.
  const opening = recent.find(turn => turn.role === 'user');
  const chatHistory = recent.slice(-20);
  if (opening && !chatHistory.includes(opening)) chatHistory.unshift(opening);
  const userMessage = clipText(body?.userMessage, 6000);

  if (!userMessage) {
    return NextResponse.json({ error: "Message required" }, { status: 400 });
  }

  // Who Coach is talking to: name, local time, texting style, what has worked.
  // Loads alongside the usage check; it never blocks or fails a reply.
  const profilePromise = loadCoachProfile(user?.id || null, body?.you, context).catch(() => null);

  const preference = coachMode(body?.coachMode);
  const engine = chooseEngine(preference, isPro, userMessage);
  const safety = replySafetyInstructions(userMessage) || replySafetyInstructions(threadContext);
  const thorough = engine === 'verified';
  const requestAnalytics = buildRequestAnalytics(req, analytics, 'pending', {
    mode: 'strategy_chat',
    engine,
  });
  let usageLogId: string | null = null;

  if (!isPro) {
    const usageResult = await trackFreeUsage(req, user?.id || null, requestAnalytics);
    if (usageResult instanceof NextResponse) return usageResult;
    usageLogId = usageResult;
  } else {
    // Reserve a server-side event for Pro users too; mark it successful only
    // after the model returns a usable response.
    const adminDb = getSupabaseAdmin();
    if (adminDb && user?.id) {
      const { data: usageLog, error: usageError } = await adminDb.from('usage_logs').insert({
        ip_address: requestAnalytics.identity.ip,
        user_id: user.id,
        user_agent: requestAnalytics.identity.userAgent,
        action: 'generate_reply',
        fingerprint: requestAnalytics.identity.fingerprint,
        metadata: requestAnalytics.metadata,
      }).select('id').single();
      if (usageError) console.error('Strategy chat usage insert failed:', usageError.message);
      usageLogId = usageLog?.id || null;
    }
  }

  // ─── Context extraction (Option 2) — Pro only, runs in parallel when thread exists ───
  const hasThread = threadContext && threadContext.trim().length > 0;
  let contextData: ContextExtraction | null = null;
  const contextPromise = hasThread && thorough
    ? extractContext(threadContext, context || "crush")
    : Promise.resolve(null);

  // Strategy comes from the client; only use it when it has the expected shape.
  const strategyBlock = strategy?.move && typeof strategy.move === 'object'
    ? `\nCURRENT STRATEGY ANALYSIS:
- Momentum: ${strategy.momentum}
- Balance: ${strategy.balance}
- Recommended move: ${String(strategy.move.energy || "match").replace("_", " ")}
- Coach says: "${strategy.move.one_liner}"
- Constraints: ${[
        strategy.move.constraints?.no_questions ? "no questions" : null,
        strategy.move.constraints?.keep_short ? "keep short" : null,
        strategy.move.constraints?.add_tease ? "add tease" : null,
        strategy.move.constraints?.push_meetup ? "push meetup" : null,
      ]
        .filter(Boolean)
        .join(", ") || "none"}
- Risk level: ${strategy.move.risk}\n`
    : "";

  // Await context extraction (started above, runs while we build the prompt)
  contextData = await contextPromise;
  const coachProfile = await profilePromise;
  const profileBlock = coachProfile ? buildProfileBlock(coachProfile) : '';

  const contextBlock = contextData
    ? `\nCONTEXT EXTRACTION (from dedicated analyzer):
- Their tone: ${contextData.their_tone}
- Topic: ${contextData.topic}
- Open questions: ${contextData.open_questions?.join(", ") || "none"}
- MUST ACKNOWLEDGE (do NOT ignore these): ${contextData.must_acknowledge?.join(", ") || "none"}\n`
    : "";

  const threadBlock = hasThread
    ? `\nTHEIR CONVERSATION THREAD (messages they're asking about):\n${threadContext}\n`
    : "";

  const systemPrompt = `You are the user's personal texting coach — a sharp, emotionally intelligent friend who reads situations fast and tells them exactly what to do.

PERSONALITY:
- Talk like a smart friend, not a therapist or a chatbot
- Direct, no sugarcoating, no fluff, no therapy-speak
- Warm but honest — protect them, don't validate bad moves
- Never preachy. Never say "I understand your feelings." Just tell them the move.
- Use casual language. Short sentences. High signal.
- NEVER give generic advice like "keep it engaging" or "ask a follow-up question" — be SPECIFIC

RELATIONSHIP CONTEXT: ${context || "crush/dating"}
${threadBlock}${strategyBlock}${contextBlock}${profileBlock}
${COACHING_PHILOSOPHY[getContextCategory(context)]}

WHAT YOU CAN DO:
1. Read a conversation (pasted text or extracted from screenshots) and give sharp strategy + reply options
2. Answer questions about what to say or do — with SPECIFIC words, not vague tips
3. Factor in new context the user adds and update your advice
4. Decode what a message really means
5. Generate reply drafts on demand
6. Coach them through multi-message conversations — remember EVERYTHING said so far in this chat

CRITICAL RULES FOR CONVERSATION TRACKING:
- This is a CONTINUOUS coaching session. The user may share messages they received, tell you what they said, ask follow-ups, add context, or change direction.
- ALWAYS pay close attention to the chat history. If the user said "she texted me 'hey'" three messages ago and now asks "what should I say?", you KNOW what message they're replying to.
- If the user types something like "hello" or "good and u" — that is likely a message they RECEIVED from the other person. Treat it as context about their conversation, not a greeting to you.
- If the user says "ok say that" or "I'll use that one" after you suggest replies — acknowledge it and ask what happened next or offer the next move.
- Track the evolving conversation: user shares what they received → you coach → user tells you what they sent → you coach the next move.

REPLY GENERATION RULES:
- 3 options: ${DRAFT_LABELS[getContextCategory(context)].a.toLowerCase()} (brief/to the point), ${DRAFT_LABELS[getContextCategory(context)].b.toLowerCase()}, ${DRAFT_LABELS[getContextCategory(context)].c.toLowerCase()}
- Aim for 18 words or less. Match the user's emoji habits.
- When you produce replies, put them at the END in this exact format:
  DRAFT: {"shorter": "...", "spicier": "...", "softer": "...", "reserve": "distinct safe alternative only if two drafts overlap, otherwise empty"}
- Only include DRAFT when you're suggesting reply options they could send. Don't include it for pure coaching.
- If the user shares a message and it clearly needs a reply, ALWAYS include a DRAFT.

DRAFT QUALITY RULES (V2 — follow these EXACTLY for every draft):
- Do not pressure anyone. Use sincere apologies or polite requests when appropriate.
- No double questions — only one ? per draft max
- No dead-end phrases: "lol", "idk", "maybe", "we'll see", "same", "ok" alone are garbage — unless strategy says playful/sarcasm
- Respect endings, refusals and requests for space. Never force a question.
- ENERGY MATCHING: match their effort. If their last message is 1-4 words and they didn't ask anything, keep it SHORT (2-5 words). If they shared something real, engage with it.
- Mirror their vibe: if they text in slang, reply in slang. Don't code-switch to formal.
- SHORT ≠ BORING: even 2-4 word replies need personality. "bet", "you earned it", "don't have too much fun" > "ok sounds good", "that's cool", "same"
- CONTENT ENGAGEMENT: when they share something specific, reference THAT thing. No generic responses. Show you were listening.
- Treat subtext as uncertain. Do not read a refusal as flirting.
- If strategy says pull_back → drafts should NOT be eager. If escalate → don't be withdrawn. If keep_short → shorter draft should be 2-4 words MAX.

STRATEGY RULES (when you have enough context):
- Read who's investing more, who's chasing, energy level
- Call it out directly: "You're chasing" / "They're pulling back" / "They're into it"
- Give one sharp coaching line

FLOW:
- If they give you a conversation/message → give your read + DRAFT automatically
- If they ask a question → answer SPECIFICALLY, offer DRAFT if relevant
- If they add context → factor it in, update advice
- If they say "ok say that" / "I sent that" → acknowledge, ask what happened next
- ${engine === 'fast' ? 'Lead with the answer. Keep coaching to one or two sentences.' : 'Explain the tradeoffs concisely before drafting.'}
${qualityRubric}
${safety}`;

  // Build messages array from chat history
  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: systemPrompt },
    ...chatHistory,
    { role: "user", content: userMessage },
  ];

  // The free path should feel immediate; Pro keeps the higher-quality model.
  const params = chatParams(thorough ? 'deep' : engine === 'preview' ? 'reply' : 'fast', {
    messages,
    temperature: 0.75,
    max_tokens: thorough ? 1000 : 700,
  });

  // Separate coaching from the optional DRAFT block, verify drafts for Pro, and mark the usage row successful.
  const finalize = async (raw: string) => {
    const parsed = parseCoachReply(raw);
    const prior = chatHistory.filter(turn => turn.role === 'assistant')
      .flatMap(turn => Array.from(turn.content.matchAll(/(?:Shorter|Spicier|Softer|Winner[^:]*|Backup[^:]*): "([^"\n]{1,300})"/g), match => match[1])).slice(-12);
    let draft = parsed.draft ? diversify(safety ? { ...parsed.draft, reserve: '' } : parsed.draft, prior) : null;
    let verified = false;

    // ── Option 1: RuleAgent verification on drafts ──
    if (thorough && !safety && draft && (draft.shorter || draft.spicier || draft.softer)) {
      const strategyCtx = strategy
        ? `STRATEGY: ${JSON.stringify({
            momentum: strategy.momentum,
            balance: strategy.balance,
            energy: strategy.move?.energy,
            sarcasm_detected: strategy.sarcasm_detected,
            is_kidding: strategy.is_kidding,
            constraints: strategy.move?.constraints,
          })}`
        : "STRATEGY: none provided";
      const checked = await verifyDrafts(draft, strategyCtx + '\nConversation data: ' + JSON.stringify([threadContext.slice(-1800), userMessage]));
      verified = checked !== draft;
      if (!repeatedSlot(checked) || repeatedSlot(draft)) draft = checked;
    }

    if (usageLogId) {
      const adminDb = getSupabaseAdmin();
      if (adminDb) {
        const { error: outcomeError } = await adminDb
          .from('usage_logs')
          .update({ metadata: { ...requestAnalytics.metadata, outcome: 'success', engine, preference,
            verified, latency_ms: Date.now() - started, duplicate: !!draft && !!repeatedSlot(draft) } })
          .eq('id', usageLogId);
        if (outcomeError) console.error('Failed to mark strategy chat successful:', outcomeError.message);
      }
    }

    return { reply: parsed.reply, draft, verified, engine };
  };

  if (stream === true) {
    const encoder = new TextEncoder();
    const send = (controller: ReadableStreamDefaultController<Uint8Array>, event: CoachStreamEvent) =>
      controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));

    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          const completion = await openai.chat.completions.create({ ...params, stream: true });
          let raw = '';
          let shown = 0;
          for await (const chunk of completion) {
            raw += chunk.choices[0]?.delta?.content || '';
            const visible = visibleCoachText(raw);
            if (visible.length > shown) {
              send(controller, { t: 'delta', v: visible.slice(shown) });
              shown = visible.length;
            }
          }
          send(controller, { t: 'done', ...(await finalize(raw)) });
        } catch (error) {
          console.error('Strategy chat stream failed:', error);
          send(controller, { t: 'error' });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(body, {
      headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' },
    });
  }

  const completion = await openai.chat.completions.create(params);
  const result = await finalize(completion.choices[0].message.content || "");

  return NextResponse.json({ ...result, context_extraction: contextData });
}
