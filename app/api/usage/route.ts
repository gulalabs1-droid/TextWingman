import { NextRequest, NextResponse } from 'next/server';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { getUserTier, ensureAdminAccess, hasPro } from '@/lib/entitlements';
import { introUsed, getUsageStats } from '@/lib/intro-use';
import { FREE_REPLY_LIMIT, freeLimitReached, remainingFreeUses, nextFreeAt } from '@/lib/usage-limits';

let supabase: SupabaseClient | null = null;

function getSupabase() {
  if (!supabase) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    
    if (!supabaseUrl || !supabaseServiceKey) {
      throw new Error('Missing Supabase environment variables');
    }
    
    supabase = createClient(supabaseUrl, supabaseServiceKey);
  }
  return supabase;
}


export async function GET(request: NextRequest) {
  try {
    // Check if user is logged in
    const serverSupabase = await createServerClient();
    const { data: { user } } = await serverSupabase.auth.getUser();
    const userId = user?.id || null;

    // Check entitlements (includes admin, beta, and Stripe users)
    let isPro = false;
    let isBetaTester = false;
    let isAdmin = false;
    let tier = 'free';
    let passExpires: string | undefined;
    
    let trialDaysLeft: number | null = null;
    let userName: string | null = null;
    
    if (userId && user?.email) {
      // Fetch profile name
      const { data: profile } = await getSupabase()
        .from('profiles')
        .select('full_name')
        .eq('id', userId)
        .single();
      userName = profile?.full_name || null;
      // Auto-grant elite access for admin emails
      await ensureAdminAccess(userId, user.email);
      
      // Get user's tier from entitlements system
      const entitlement = await getUserTier(userId, user.email, user.app_metadata);
      passExpires = entitlement.passExpires;
      tier = entitlement.tier;
      isAdmin = entitlement.isAdmin;
      isPro = hasPro(entitlement.tier);
      
      // Check for trial entitlement expiry
      const { data: ent } = await getSupabase()
        .from('entitlements')
        .select('expires_at')
        .eq('user_id', userId)
        .single();
      if (ent?.expires_at) {
        const diffMs = new Date(ent.expires_at).getTime() - Date.now();
        trialDaysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
      }
      
      // Check if beta tester (from subscriptions table for FAMTEST7 users)
      const { data: subscription } = await getSupabase()
        .from('subscriptions')
        .select('is_beta_tester')
        .eq('user_id', userId)
        .single();
      isBetaTester = subscription?.is_beta_tester === true;
    }
    
    // Determine user's limit
    const userLimit = FREE_REPLY_LIMIT;

    // Pro/Elite users get unlimited - skip usage check
    if (isPro) {
      return NextResponse.json({
        usageCount: 0,
        remaining: 999,
        limit: FREE_REPLY_LIMIT,
        canGenerate: true,
        resetHours: null,
        isPro: true,
        passExpires,
        isAdmin,
        tier,
        userId: userId,
        userEmail: user?.email || null,
        userName,
        trialDaysLeft,
      });
    }

    const usageStats = await getUsageStats(getSupabase(), request, userId);
    const usageCount = usageStats.count;
    const remaining = remainingFreeUses(usageCount);
    const canGenerate = !freeLimitReached(usageCount);
    const nextFreeDate = freeLimitReached(usageCount) ? nextFreeAt(usageStats.oldestAt) : null;

    return NextResponse.json({
      usageCount,
      remaining,
      limit: userLimit,
      canGenerate,
      resetHours: null,
      nextFreeAt: nextFreeDate?.toISOString() ?? null,
      isPro: false,
      isBetaTester,
      userId: userId,
      userEmail: user?.email || null,
      userName,
    });
  } catch (error) {
    console.error('Usage API error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Only generation endpoints may consume a preview.
export async function POST(request: NextRequest) {
  return GET(request);
}
