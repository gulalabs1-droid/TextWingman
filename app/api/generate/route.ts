import { NextRequest, NextResponse } from 'next/server';
import { generateReplies, generateRepliesWithAgent } from '@/lib/openai';
import { createClient } from '@supabase/supabase-js';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { getUserTier, ensureAdminAccess, hasPro } from '@/lib/entitlements';
import { buildRequestAnalytics } from '@/lib/analytics-server';
import { validateMessage } from '@/lib/quick-reply';
import { goalFor, goals, opening, rankedReplies } from '@/lib/preview-choice';
import { seal, lifetime, previewCookie } from '@/lib/preview-envelope';
import { randomUUID } from 'node:crypto';
import { rateLimit, tooManyRequests } from '@/lib/api-guards';
import { reserveIntro, releaseIntro, getUsageStats } from '@/lib/intro-use';
import { FREE_REPLY_LIMIT, nextFreeAt as computeNextFreeAt } from '@/lib/usage-limits';

// Use service role key to bypass RLS for usage tracking
function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

export async function POST(request: NextRequest) {
  const started = Date.now();
  try {
    const input = await request.json().catch(() => null);
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return NextResponse.json({ error: 'Enter a message to get started.' }, { status: 400 });
    }
    const { context, customContext, analytics } = input;
    const goal = goalFor(input.goal);
    const userIntent = goal ? goals[goal] : input.userIntent;
    const { message, error: validationError } = validateMessage(input.message);
    if (validationError) {
      return NextResponse.json(
        { error: validationError },
        { status: 400 }
      );
    }

    const requestAnalytics = buildRequestAnalytics(request, analytics, 'pending', {
      mode: 'reply',
      engine: process.env.TEXT_WINGMAN_AGENT_ID ? 'agent' : 'reply',
    });
    const requestIdentity = requestAnalytics.identity;
    const { ip, userAgent, fingerprint } = requestIdentity;
    
    // Check if user is logged in
    const serverSupabase = await createServerClient();
    const { data: { user } } = await serverSupabase.auth.getUser();
    const userId = user?.id || null;
    
    // Check Pro access via entitlements (covers admin, beta, and Stripe users)
    if (userId && user?.email) {
      await ensureAdminAccess(userId, user.email);
      const entitlement = await getUserTier(userId, user.email, user.app_metadata);
      
      if (hasPro(entitlement.tier)) {
        // Pro/Elite user - generate without limits
        const replies = process.env.TEXT_WINGMAN_AGENT_ID
          ? await generateRepliesWithAgent(message, context, userIntent)
          : await generateReplies(message, context, customContext, userIntent);
        
        // Save to reply history + log usage for analytics
        const supabaseAdmin = getSupabaseAdmin();
        if (supabaseAdmin) {
          try {
            await Promise.all([
              supabaseAdmin.from('reply_history').insert({
                user_id: userId,
                their_message: message,
                generated_replies: JSON.stringify(replies),
                context: context || null,
              }),
              supabaseAdmin.from('usage_logs').insert({
                ip_address: ip,
                user_id: userId,
                user_agent: userAgent,
                action: 'generate_reply',
                fingerprint,
                metadata: { ...requestAnalytics.metadata, outcome: 'success', latency_ms: Date.now() - started },
              }),
            ]);
          } catch (insertErr) {
            console.error('Reply history/usage insert exception:', insertErr);
          }
        }
        
        return NextResponse.json({ replies, isPro: true });
      }
    }
    
    // FAIL-CLOSED: If we can't verify usage, deny the request
    const supabase = getSupabaseAdmin();
    
    if (!supabase) {
      console.error('CRITICAL: No Supabase admin client — blocking free-tier generate');
      return NextResponse.json(
        { error: 'Service temporarily unavailable. Please try again.' },
        { status: 503 }
      );
    }

    const limit = rateLimit(`intro-reply:${userId || ip}`, 10, 60_000);
    if (!limit.ok) return tooManyRequests(limit.retryAfter);
    // Randomize only on the server; both arms consume the same single intro claim.
    const previewCount = process.env.TW_PREVIEW_EXPERIMENT === 'on' && Math.random() < 0.5 ? 2 : 1;
    const pendingMetadata = { ...requestAnalytics.metadata, preview_count: previewCount };
    const reservation = await reserveIntro(supabase, request, userId, pendingMetadata);
    if (!reservation) {
      // Compute nextFreeAt for the 429 response
      let nextFreeAt: string | null = null;
      try {
        const stats = await getUsageStats(supabase, request, userId);
        const nextAt = computeNextFreeAt(stats.oldestAt);
        nextFreeAt = nextAt?.toISOString() ?? null;
      } catch {}
      return NextResponse.json({
        error: 'Usage limit reached',
        message: `You've used today's ${FREE_REPLY_LIMIT} free tries.`,
        nextFreeAt,
      }, { status: 429 });
    }
    const usageLog = reservation;
    let drafts;
    let replies;
    try {
      const options = process.env.TEXT_WINGMAN_AGENT_ID
        ? await generateRepliesWithAgent(message, context, userIntent)
        : await generateReplies(message, context, customContext, userIntent);
      drafts = rankedReplies(options,message,context,goal);
      replies = drafts.slice(0,previewCount);
    } catch (error) {
      await releaseIntro(supabase, reservation);
      throw error;
    }

    // Mark the pre-authorized usage row complete only after a real result exists.
    if (usageLog?.id) {
      const { error: outcomeError } = await supabase
        .from('usage_logs')
        .update({ metadata: { ...pendingMetadata, outcome: 'success', latency_ms: Date.now() - started } })
        .eq('id', usageLog.id);
      if (outcomeError) console.error('Failed to mark reply usage successful:', outcomeError.message);
    }

    // Save to reply history for logged-in users
    if (userId && supabase) {
      try {
        const { error: historyError } = await supabase
          .from('reply_history')
          .insert({
            user_id: userId,
            their_message: message,
            generated_replies: JSON.stringify(replies),
            context: context || null,
          });
        
        if (historyError) {
          console.error('Failed to save reply history for free user:', historyError.message);
        }
      } catch (insertErr) {
        console.error('Reply history insert exception (free):', insertErr);
      }
    }

    const idToken = randomUUID();
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    const cookie = seal({id:idToken,owner:userId,drafts,count:previewCount,until:Date.now()+lifetime*1000}, secret);
    const locked = drafts.slice(previewCount).map(({tone,text})=>({tone,opening:opening(text)}));
    
    // Get current usage stats to tell client if they've hit the limit
    let usageInfo: { used: number; remaining: number; nextFreeAt: string | null } | undefined;
    try {
      const stats = await getUsageStats(supabase, request, userId);
      const remaining = Math.max(0, FREE_REPLY_LIMIT - stats.count);
      const nextAt = computeNextFreeAt(stats.oldestAt);
      usageInfo = { used: stats.count, remaining, nextFreeAt: nextAt?.toISOString() ?? null };
    } catch {}
    
    const response = NextResponse.json({ replies, locked, isPro:false, previewId:cookie ? idToken : null, usage: usageInfo });
    if (cookie) response.cookies.set(previewCookie,cookie,{httpOnly:true,secure:true,sameSite:'lax',path:'/api/pass',maxAge:lifetime});
    else response.cookies.set(previewCookie,'',{path:'/api/pass',maxAge:0});
    return response;
  } catch (error) {
    console.error('Error in generate API:', error);
    return NextResponse.json(
      { error: 'Failed to generate replies' },
      { status: 500 }
    );
  }
}
