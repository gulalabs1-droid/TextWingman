// app/api/x2/orchestrate/route.ts
// "Text God" orchestrator — multi-agent pipeline with verification
export const runtime = "nodejs";
export const maxDuration = 60;

import { NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { getUserTier, ensureAdminAccess, hasPro } from "@/lib/entitlements";
import { clipText, rateLimit, sanitizeChatHistory, tooManyRequests } from "@/lib/api-guards";
import {
  analyzeStrategy,
  formatStrategyForDraft,
  SAFE_DEFAULT,
  type StrategyResult,
  type ThreadMetrics,
} from "@/lib/strategy";
import {
  getContextCategory,
  CANDIDATE_STYLES,
  COACHING_PHILOSOPHY,
  TONE_OPTIONS,
} from "@/lib/context-category";
import { buildRequestAnalytics, type RequestAnalytics } from "@/lib/analytics-server";
import { chatParams } from '@/lib/models';
import { qualityRubric, similarReply, weightedScore } from '@/lib/reply-diversity';
import { replySafetyInstructions } from '@/lib/reply-safety';
import { buildProfileBlock, loadCoachProfile } from '@/lib/coach-profile';

let openaiClient: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openaiClient;
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

async function recordReplySuccess(userId: string, requestAnalytics: RequestAnalytics, engine: 'thread' | 'deep', started: number) {
  const admin = getSupabaseAdmin();
  if (!admin) return;
  const { error } = await admin.from('usage_logs').insert({
    ip_address: requestAnalytics.identity.ip,
    user_id: userId,
    user_agent: requestAnalytics.identity.userAgent,
    action: 'generate_reply',
    fingerprint: requestAnalytics.identity.fingerprint,
    metadata: { ...requestAnalytics.metadata, outcome: 'success', engine, latency_ms: Date.now() - started },
  });
  if (error) console.error('X2 usage analytics insert error:', error.message);
}

// ── Types ────────────────────────────────────────────────
type Goal = "set_date" | "tease" | "recover" | "support" | "de_escalate" | "general";

interface ContextExtraction {
  their_tone: string;
  topic: string;
  open_questions: string[];
  must_acknowledge: string[];
  goal_detected: string;
}

interface Candidate {
  quality?: number[];
  eligible?: boolean;
  text: string;
  style: string;
  word_count: number;
  scores: {
    neediness_risk: number;
    clarity: number;
    forward_motion: number;
    tone_match: number;
    one_breath: boolean;
  };
  notes: string;
}

interface CriticResult {
  candidates: Candidate[];
  winner_id: number;
  backup_id: number;
  winner_reason: string;
}

// ── Step 0: OpenAI Moderation ────────────────────────────
async function moderateInput(text: string): Promise<{
  flagged: boolean;
  categories: Record<string, boolean> | null;
}> {
  try {
    const res = await getOpenAI().moderations.create({ input: text });
    const result = res.results[0];
    return {
      flagged: result.flagged,
      categories: result.flagged ? (result.categories as unknown as Record<string, boolean>) : null,
    };
  } catch {
    return { flagged: false, categories: null };
  }
}

// ── Step 1: Context Extractor Agent ──────────────────────
async function extractContext(
  threadText: string,
  goal: Goal,
  relationshipContext: string
): Promise<ContextExtraction> {
  const res = await getOpenAI().chat.completions.create(chatParams('reply', {
    messages: [
      {
        role: "system",
        content: `You are a conversation context extractor. Analyze the conversation thread and extract structured context.

Return ONLY valid JSON with these exact keys:
{
  "their_tone": ${TONE_OPTIONS[getContextCategory(relationshipContext)]},
  "topic": "logistics" | "flirting" | "conflict" | "safety" | "smalltalk" | "catching_up" | "planning" | "emotional" | "work_request" | "feedback" | "scheduling",
  "open_questions": ["list of unanswered questions from either side"],
  "must_acknowledge": ["things that CANNOT be ignored in the next reply — compliments, vulnerable moments, direct questions, plans proposed, requests"],
  "goal_detected": "set_date" | "tease" | "recover" | "support" | "de_escalate" | "general"
}

Rules:
- their_tone = the OTHER person's tone in their last 2-3 messages
- open_questions = things asked but not yet answered
- must_acknowledge = if they said something vulnerable, asked a direct question, or proposed plans/requests — you MUST address it
- goal_detected = what the user is probably trying to do based on the conversation flow (override with user's explicit goal if provided)`,
      },
      {
        role: "user",
        content: `THREAD:\n${threadText}\n\nUSER'S GOAL: ${goal}\nRELATIONSHIP: ${relationshipContext}`,
      },
    ],
    temperature: 0.2,
    max_tokens: 400,
    response_format: { type: "json_object" },
  }));

  try {
    return JSON.parse(res.choices[0].message.content || "{}");
  } catch {
    return {
      their_tone: "neutral",
      topic: "general" as any,
      open_questions: [],
      must_acknowledge: [],
      goal_detected: goal,
    };
  }
}

// ── Step 3: Copy Generator Agent (4-6 candidates) ───────
async function generateCandidates(
  threadText: string,
  context: ContextExtraction,
  strategy: StrategyResult,
  metrics: ThreadMetrics | undefined,
  goal: Goal,
  relationshipContext: string,
  chatHistory: { role: string; content: string }[],
  profileBlock = ""
): Promise<{ text: string; style: string }[]> {
  const strategyHint = formatStrategyForDraft(strategy, metrics);

  const historyBlock =
    chatHistory.length > 0
      ? `\nPREVIOUS COACHING CHAT (for continuity):\n${chatHistory
          .map((m) => `${m.role === "user" ? "User" : "Coach"}: ${m.content}`)
          .join("\n")}\n`
      : "";

  const res = await getOpenAI().chat.completions.create(chatParams('reply', {
    messages: [
      {
        role: "system",
        content: (() => {
          const cat = getContextCategory(relationshipContext);
          const styles = CANDIDATE_STYLES[cat];
          const styleLines = styles.map((s, i) => `${i + 1}. "${s.name}" — ${s.description}`).join("\n");
          const styleNames = styles.map(s => `{"text": "...", "style": "${s.name}"}`).join(", ");
          const isPro = cat === "professional";
          const wordLimit = isPro ? "≤20 words" : "≤12 words MAX. Aim for 4-8 words";
          const toneRule = isPro
            ? "Professional messages may use proper capitalization. Be clear and direct. No slang."
            : `Sound like a REAL text message, not a written sentence. No periods at the end unless it adds tone. Lowercase.`;
          return `You are an elite message copy generator. Generate exactly 6 reply candidates in different styles.

STYLES (generate one of each):
${styleLines}

RULES:
- Each reply ${wordLimit}. Shorter = better. No emojis.
- ${toneRule}
- One thought per reply. Never two sentences.
- Each reply MUST address what they actually said (reference their words/topic).
- Follow the STRATEGY constraints exactly.
- If must_acknowledge items exist, at least 4 of 6 candidates should address them.
- Match their energy level EXACTLY.

${strategyHint}

CONTEXT EXTRACTION:
- Their tone: ${context.their_tone}
- Topic: ${context.topic}
- Open questions: ${context.open_questions.join(", ") || "none"}
- Must acknowledge: ${context.must_acknowledge.join(", ") || "none"}
- Goal: ${goal}
- Relationship: ${relationshipContext}
${profileBlock}
${qualityRubric}
Return ONLY valid JSON object with a "candidates" key:
{"candidates": [${styleNames}]}`;
        })(),
      },
      {
        role: "user",
        content: `${historyBlock}THREAD:\n${threadText}`,
      },
    ],
    temperature: 0.85,
    max_tokens: 1200,
    response_format: { type: "json_object" },
  }));

  try {
    const raw = res.choices[0].message.content || "{}";
    const parsed = JSON.parse(raw);
    // Handle any key name: find the first array value in the object
    if (Array.isArray(parsed)) return parsed;
    const arrKey = Object.keys(parsed).find((k) => Array.isArray(parsed[k]));
    if (arrKey && parsed[arrKey].length > 0) return parsed[arrKey];
    console.error("generateCandidates: no array found in response:", raw.slice(0, 300));
    return [];
  } catch (e) {
    console.error("generateCandidates parse error:", e, res.choices[0].message.content?.slice(0, 300));
    return [];
  }
}

// ── Step 4: Critic / Scorer / Selector Agent ─────────────
async function criticAndSelect(
  candidates: { text: string; style: string }[],
  threadText: string,
  context: ContextExtraction,
  strategy: StrategyResult,
  goal: Goal,
  profileBlock = ""
): Promise<CriticResult> {
  const res = await getOpenAI().chat.completions.create(chatParams('deep', {
    messages: [
      {
        role: "system",
        content: `You are an elite texting critic. Score each candidate reply and pick the winner.

SCORING (0-100 for each):
- neediness_risk: 0 = zero neediness, 100 = extremely needy. LOWER IS BETTER.
- clarity: does the reply clearly communicate one idea? 100 = crystal clear.
- forward_motion: does it move the conversation forward or create a response opportunity? 100 = strong forward motion.
- tone_match: does it match the intended style AND the conversation vibe? 100 = perfect match.
- one_breath: can you read it in one breath? true/false.

${qualityRubric.replace('Do not print scores.', '')}
Return six quality ratings per candidate, each 0 to 100: relevance, naturalness, personal style, intent, progression, brevity, in that order.
Mark any pressure, boundary violation or invented commitment ineligible. Choose a backup with a different purpose. Use these tie-breakers after the weighted score:
1. Prefer concise replies without sacrificing meaning or boundaries.
2. Low neediness_risk (< 20 ideal)
3. High clarity (> 80)
4. High forward_motion (> 70)
5. Addresses must_acknowledge items
6. Follows strategy constraints
7. Sounds like a real text message, not a crafted sentence. One thought only.
8. When a profile of the user is given below, prefer candidates that sound like them and lean toward what has worked for them.

FACT-RISK CHECK:
- If any candidate claims a specific fact (weather, schedules, legal info, scores), flag it.
- Hedge uncertain facts: "from what I saw...", "sounds like...", or ask to confirm.

CONTEXT:
- Their tone: ${context.their_tone}
- Must acknowledge: ${context.must_acknowledge.join(", ") || "none"}
- Strategy energy: ${strategy.move.energy}
- Strategy one-liner: "${strategy.move.one_liner}"
- Goal: ${goal}
${profileBlock}
Return ONLY valid JSON:
{
  "candidates": [
    {
      "text": "exact text from input",
      "style": "style name",
      "word_count": number,
      "eligible": true/false,
      "quality": [number, number, number, number, number, number],
      "scores": {
        "neediness_risk": 0-100,
        "clarity": 0-100,
        "forward_motion": 0-100,
        "tone_match": 0-100,
        "one_breath": true/false
      },
      "notes": "brief note on strengths/weaknesses"
    }
  ],
  "winner_id": 0,
  "backup_id": 1,
  "winner_reason": "why this one wins in 1-2 sentences"
}`,
      },
      {
        role: "user",
        content: `THREAD:\n${threadText}\n\nCANDIDATES:\n${JSON.stringify(candidates, null, 2)}`,
      },
    ],
    temperature: 0.3,
    max_tokens: 2100,
    response_format: { type: "json_object" },
  }));

  try {
    const parsed = JSON.parse(res.choices[0].message.content || "{}");
    // Ensure candidates array exists — model might use a different key
    if (!parsed.candidates && !Array.isArray(parsed)) {
      const arrKey = Object.keys(parsed).find((k) => Array.isArray(parsed[k]));
      if (arrKey) parsed.candidates = parsed[arrKey];
    }
    return parsed;
  } catch (e) {
    console.error("criticAndSelect parse error:", e);
    return {
      candidates: candidates.map((c) => ({
        ...c,
        word_count: c.text.split(" ").length,
        scores: { neediness_risk: 50, clarity: 50, forward_motion: 50, tone_match: 50, one_breath: true },
        notes: "Scoring failed",
      })),
      winner_id: 0,
      backup_id: 1,
      winner_reason: "Default selection — scoring failed",
    };
  }
}

// ── Coaching wrapper (for non-thread messages) ───────────
async function coachResponse(
  userMessage: string,
  chatHistory: { role: string; content: string }[],
  goal: Goal,
  relationshipContext: string,
  threadText?: string,
  profileBlock = ""
): Promise<{ reply: string; draft: any }> {
  const threadBlock = threadText
    ? `\nTHEIR CONVERSATION THREAD (from screenshot — this is the conversation the user is asking about):\n${threadText}\n`
    : "";

  const res = await getOpenAI().chat.completions.create(chatParams('reply', {
    messages: [
      {
        role: "system",
        content: `You are the user's personal texting coach — a sharp, emotionally intelligent friend who reads situations fast and tells them exactly what to do.

PERSONALITY:
- Talk like a smart friend, not a therapist or a chatbot
- Direct, no sugarcoating, no fluff, no therapy-speak
- Warm but honest — protect them, don't validate bad moves
- Never preachy. Never say "I understand your feelings." Just tell them the move.
- Use casual language. Short sentences. High signal.
- NEVER give generic advice like "keep it engaging" — be SPECIFIC

RELATIONSHIP CONTEXT: ${relationshipContext || "crush/dating"}
GOAL: ${goal}
${threadBlock}${profileBlock}
${COACHING_PHILOSOPHY[getContextCategory(relationshipContext)]}

MEMORY & CONTEXT RULES:
- This is a CONTINUOUS coaching session. You have FULL memory of everything said in this chat.
- The chat history includes your previous suggestions (winner replies, drafts, all candidate options). YOU KNOW what you already recommended.
- If a conversation thread was provided above, ALL your advice and replies MUST be based on that specific conversation. Do NOT invent new scenarios or generic advice.
- If the user uploads a NEW screenshot mid-conversation, the thread text will update. Acknowledge the new conversation naturally ("New convo — let me read this...") and adapt. Don't confuse the old thread with the new one.

WHAT THE USER MIGHT DO (detect and handle each):
1. **Ask for a reply** ("what should I say?", "set a date then", "how do I respond?") → Generate drafts based on the conversation thread. Always include DRAFT.
2. **Micro-edit a reply** ("would 'you' sound better?", "period or no period?", "should I say 'lol' at the end?", "which one looks better?", "make it shorter") → Compare the options directly. Give your pick and WHY. Show both versions if helpful. Be opinionated.
3. **Choose a reply** ("ok say that", "I'll use the spicy one", "going with the winner") → Acknowledge, then ask what happened next or offer the next move.
4. **Report what happened** ("she replied...", "he said...", "left on read", "got a response") → That's a message they RECEIVED. Coach the next move, update your read. Include DRAFT if a reply is needed.
5. **Ask for strategy** ("am I overthinking?", "is she interested?", "what does this mean?") → Give your sharp read based on the actual thread. Be specific, reference their actual messages.
6. **Type something short** ("hello", "good and u", "lol ok") → This is almost certainly a message they RECEIVED from the other person. Treat it as new context, not a greeting to you. Update your read and suggest the next move.
7. **Drop a new conversation** (new screenshot or pasted thread) → Read the new thread fresh. Don't carry assumptions from the old one.

DRAFT RULES (when suggesting replies):
- 3 options: shorter (brief/casual), spicier (bold/playful), softer (warm/genuine)
- ≤18 words each, no emojis, lowercase, sound like a real person
- Put them at the END in this exact format:
  DRAFT: {"shorter": "...", "spicier": "...", "softer": "..."}
- Only include DRAFT when suggesting reply options. Not for pure coaching or micro-edit comparisons.
- Every draft MUST reference what they actually said. No generic responses.
- ZERO needy language. Match their energy level.

Keep responses punchy (2-5 sentences) unless they need a deeper breakdown.`,
      },
      ...chatHistory.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
      { role: "user", content: userMessage },
    ],
    temperature: 0.75,
    max_tokens: 1000,
  }));

  const raw = res.choices[0].message.content || "";
  const draftMatch = raw.match(/DRAFT:\s*(\{[\s\S]*?\})\s*$/);
  let draft = null;
  let reply = raw;

  if (draftMatch) {
    try {
      draft = JSON.parse(draftMatch[1]);
      reply = raw.slice(0, draftMatch.index).trim();
    } catch {}
  }

  return { reply, draft };
}

// ── Main Handler ─────────────────────────────────────────
export async function POST(req: Request) {
  const startTime = Date.now();

  // Auth
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  await ensureAdminAccess(user.id, user.email || "");
  const entitlement = await getUserTier(user.id, user.email || "", user.app_metadata);
  if (!hasPro(entitlement.tier)) {
    return NextResponse.json({ error: "X2 requires Pro access" }, { status: 403 });
  }

  const limit = rateLimit(`x2:${user.id}`, 20, 60_000);
  if (!limit.ok) return tooManyRequests(limit.retryAfter);

  const body = await req.json().catch(() => null) || {};
  const {
    goal = "general" as Goal,
    relationshipContext = "crush",
    mode = "chat", // "chat" (coaching) or "orchestrate" (full pipeline on a thread)
    analytics,
  } = body;
  const threadText = clipText(body.threadText, 12000) || '';
  const userMessage = clipText(body.userMessage, 6000) || '';
  const chatHistory = sanitizeChatHistory(body.chatHistory);

  if (!userMessage?.trim() && !threadText?.trim()) {
    return NextResponse.json({ error: "Message or thread required" }, { status: 400 });
  }

  // Who Coach is talking to; loads during moderation and never fails the request.
  const profilePromise = loadCoachProfile(user.id, body.you, relationshipContext)
    .then(buildProfileBlock)
    .catch(() => "");

  const effectiveText = threadText?.trim() || userMessage?.trim() || "";
  const requestAnalytics = buildRequestAnalytics(req, analytics, 'success', {
    mode: 'x2_orchestrate',
    engine: 'verified',
  });

  // ── Step 0: Moderation ──────────────────────────────────
  const modResult = await moderateInput(effectiveText);
  if (modResult.flagged) {
    return NextResponse.json({
      reply: "I can't help with that kind of message. Let's keep it positive — what else you got?",
      flagged: true,
      moderation_categories: modResult.categories,
    });
  }

  // ── Determine mode ──────────────────────────────────────
  // If there's a conversation thread (multi-line You:/Them: format), run full pipeline
  // Otherwise, run coaching mode
  const hasThread =
    effectiveText.includes("You:") && effectiveText.includes("Them:");
  const safety = replySafetyInstructions(effectiveText);
  if (safety.startsWith('BOUNDARY')) {
    return NextResponse.json({ mode: 'coach', reply: 'They asked for space. Respect that and leave the conversation here.', latencyMs: Date.now() - startTime });
  }
  const shouldOrchestrate = !safety && (mode === "orchestrate" || (mode !== "chat" && hasThread));

  if (!shouldOrchestrate) {
    // Coaching mode — pass threadText so follow-ups have screenshot context
    const { reply, draft } = await coachResponse(
      safety ? safety + '\n' + userMessage : userMessage,
      chatHistory,
      goal,
      relationshipContext,
      threadText?.trim() || undefined,
      await profilePromise
    );
    await recordReplySuccess(user.id, requestAnalytics, 'thread', startTime);
    return NextResponse.json({
      mode: "coach",
      reply,
      draft,
      latencyMs: Date.now() - startTime,
    });
  }

  // ── Full Orchestration Pipeline ─────────────────────────
  try {
    // Steps 1+2: Context Extraction & Strategy Analysis (parallelized — they're independent)
    const parallelStart = Date.now();
    const [contextExtraction, strategyResult, profileBlock] = await Promise.all([
      extractContext(effectiveText, goal, relationshipContext),
      analyzeStrategy(effectiveText, relationshipContext),
      profilePromise,
    ]);
    const { strategy, metrics } = strategyResult;
    const strategyLatency = Date.now() - parallelStart;

    // Step 3: Generate 6 candidates (with retry)
    const genStart = Date.now();
    let rawCandidates = await generateCandidates(
      effectiveText,
      contextExtraction,
      strategy,
      metrics,
      goal,
      relationshipContext,
      chatHistory,
      profileBlock
    );

    // Retry once if empty
    if (!rawCandidates || rawCandidates.length === 0) {
      console.log("X2: First generation attempt returned empty, retrying...");
      rawCandidates = await generateCandidates(
        effectiveText,
        contextExtraction,
        strategy,
        metrics,
        goal,
        relationshipContext,
        chatHistory,
        profileBlock
      );
    }
    const generationLatency = Date.now() - genStart;

    // If still empty after retry, fall back to coach mode
    if (!rawCandidates || rawCandidates.length === 0) {
      console.error("X2: Generation failed after retry, falling back to coach mode");
      const { reply, draft } = await coachResponse(
        userMessage || `Analyze this conversation and suggest replies:\n${effectiveText}`,
        chatHistory,
        goal,
        relationshipContext,
        effectiveText,
        profileBlock
      );
      await recordReplySuccess(user.id, requestAnalytics, 'thread', startTime);
      return NextResponse.json({
        mode: "coach",
        reply,
        draft,
        latencyMs: Date.now() - startTime,
        fallback: true,
      });
    }

    // Step 4: Critic scores and selects
    const criticStart = Date.now();
    const criticResult = await criticAndSelect(
      rawCandidates,
      effectiveText,
      contextExtraction,
      strategy,
      goal,
      profileBlock
    );
    const criticLatency = Date.now() - criticStart;

    const totalLatency = Date.now() - startTime;
    const original = criticResult.candidates || [];
    const ranked = original.filter(c => c?.eligible === true && typeof c.text === 'string' && c.text.trim() &&
      rawCandidates.some(input => input.text === c.text) && weightedScore(c.quality) !== null)
      .sort((a,b) => weightedScore(b.quality)! - weightedScore(a.quality)!);
    if (!ranked.length) {
      const fallback = await coachResponse(userMessage, chatHistory, goal, relationshipContext, threadText, profileBlock);
      await recordReplySuccess(user.id, requestAnalytics, 'thread', startTime);
      return NextResponse.json({ ...fallback, mode: 'coach', latencyMs: Date.now() - startTime });
    }
    const best = ranked[0];
    const backup = ranked.slice(1).find(candidate => !similarReply(best.text, candidate.text));
    const reason = best === original[criticResult.winner_id] ? criticResult.winner_reason : best.notes;
    criticResult.candidates = ranked;
    criticResult.winner_id = 0;
    criticResult.backup_id = backup ? ranked.indexOf(backup) : -1;
    criticResult.winner_reason = reason;

    // Build response
    const payload = {
      mode: "orchestrate",
      // The winner and backup
      winner: criticResult.candidates?.[criticResult.winner_id] || null,
      backup: backup || null,
      winner_reason: criticResult.winner_reason,
      // All candidates with scores
      candidates: criticResult.candidates,
      // Context and strategy for display
      context_extraction: contextExtraction,
      strategy: {
        momentum: strategy.momentum,
        balance: strategy.balance,
        energy_level: strategy.energy_level,
        sarcasm_detected: strategy.sarcasm_detected,
        is_kidding: strategy.is_kidding,
        risk_flags: strategy.risk_flags,
        move: strategy.move,
      },
      // Performance
      latency: {
        total: totalLatency,
        strategy: strategyLatency,
        generation: generationLatency,
        critic: criticLatency,
      },
    };

    // Log to x2_runs (async, don't block)
    const admin = getSupabaseAdmin();
    if (admin) {
      const avgScores = (criticResult.candidates || []).reduce(
        (acc, c) => {
          acc.neediness += c.scores?.neediness_risk || 0;
          acc.clarity += c.scores?.clarity || 0;
          acc.forward += c.scores?.forward_motion || 0;
          acc.tone += c.scores?.tone_match || 0;
          acc.count++;
          return acc;
        },
        { neediness: 0, clarity: 0, forward: 0, tone: 0, count: 0 }
      );
      const n = avgScores.count || 1;

      admin
        .from("x2_runs")
        .insert({
          user_id: user.id,
          goal,
          relationship_context: relationshipContext,
          thread_text: effectiveText.substring(0, 2000),
          moderation_flagged: false,
          moderation_categories: null,
          context_extraction: contextExtraction,
          strategy: payload.strategy,
          candidates: criticResult.candidates,
          winner_id: criticResult.winner_id,
          backup_id: criticResult.backup_id,
          winner_reason: criticResult.winner_reason,
          avg_neediness_risk: Math.round(avgScores.neediness / n),
          avg_clarity: Math.round(avgScores.clarity / n),
          avg_forward_motion: Math.round(avgScores.forward / n),
          avg_tone_match: Math.round(avgScores.tone / n),
          total_latency_ms: totalLatency,
          strategy_latency_ms: strategyLatency,
          generation_latency_ms: generationLatency,
          critic_latency_ms: criticLatency,
        })
        .then(({ error }) => {
          if (error) console.error("x2_runs log error:", error.message);
        });
    }

    await recordReplySuccess(user.id, requestAnalytics, 'deep', startTime);
    return NextResponse.json(payload);
  } catch (error) {
    console.error("X2 orchestrate error:", error);
    return NextResponse.json(
      { error: "Orchestration failed" },
      { status: 500 }
    );
  }
}
