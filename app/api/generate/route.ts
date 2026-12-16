import { NextRequest, NextResponse } from 'next/server';
import { generateReplies, generateRepliesWithAgent } from '@/lib/openai';
import { createClient } from '@supabase/supabase-js';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { getUserTier, ensureAdminAccess, hasPro } from '@/lib/entitlements';
import { buildRequestAnalytics } from '@/lib/analytics-server';
import { validateMessage, validateQuickReplies } from '@/lib/quick-reply';
import { rateLimit, tooManyRequests } from '@/lib/api-guards';
import { reserveIntro, releaseIntro, exhausted } from '@/lib/intro-use';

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
    const { context, customContext, userIntent, analytics } = input;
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
          ? await generateRepliesWithAgent(message, context)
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
    const pendingMetadata = requestAnalytics.metadata;
    const id = await reserveIntro(supabase, request, userId, pendingMetadata);
    if (!id) return NextResponse.json(exhausted, { status: 429 });
    const usageLog = { id };
    let replies;
    try {
      const options = process.env.TEXT_WINGMAN_AGENT_ID
        ? await generateRepliesWithAgent(message, context)
        : await generateReplies(message, context, customContext, userIntent);
      replies = validateQuickReplies(options).slice(0, 1);
    } catch (error) {
      await releaseIntro(supabase, request, userId);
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

    return NextResponse.json({ replies, isPro: false });
  } catch (error) {
    console.error('Error in generate API:', error);
    return NextResponse.json(
      { error: 'Failed to generate replies' },
      { status: 500 }
    );
  }
}
