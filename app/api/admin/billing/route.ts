import { NextResponse } from 'next/server';
import { requireAdmin, getAdminSupabase } from '@/lib/admin';
import { planForStripePriceId, PRICING, stripe } from '@/lib/stripe';
import { PLAN_PRICES } from '@/lib/pricing';
import type Stripe from 'stripe';

type PriceHealth = {
  configured: boolean;
  active: boolean;
  amountCents: number | null;
  currency: string | null;
  interval: string | null;
  intervalCount: number | null;
  matchesApp: boolean;
};

function inspectPrice(price: Stripe.Price | null, expectedAmount: number, expectedInterval: string): PriceHealth {
  const amountCents = price?.unit_amount ?? null;
  const interval = price?.recurring?.interval ?? null;
  const intervalCount = price?.recurring?.interval_count ?? null;
  return {
    configured: Boolean(price),
    active: Boolean(price?.active),
    amountCents,
    currency: price?.currency ?? null,
    interval,
    intervalCount,
    matchesApp: Boolean(
      price?.active &&
      price?.currency === 'usd' &&
      amountCents === Math.round(expectedAmount * 100) &&
      interval === expectedInterval &&
      intervalCount === 1,
    ),
  };
}

// Only repair a single unambiguous cancellation. Never mutate Stripe or entitlements.
export async function POST(request: Request) {
  if (!(await requireAdmin()).isAdmin) return NextResponse.json({}, {status:401});
  if (request.headers.get('origin') !== 'https://textwingman.app' ||
      request.headers.get('x-reconcile') !== 'canceled-only' || process.env.VERCEL_ENV !== 'production')
    return NextResponse.json({}, {status:403});
  const result = (message: string) => NextResponse.json({message}, {headers:{'Cache-Control':'no-store'}});
  const db = getAdminSupabase();
  const {data, error} = await db.from('subscriptions')
    .select('user_id,stripe_customer_id,stripe_subscription_id,status,is_beta_tester')
    .in('status',['active','trialing']).limit(2);
  if (error || data?.length !== 1) return result('No change: manual review required for multiple or missing records.');
  const row = data[0];
  if (!row.user_id || !row.stripe_customer_id || !row.stripe_subscription_id || row.is_beta_tester)
    return result('No change: incomplete or beta record.');
  try {
    const sub = await stripe.subscriptions.retrieve(row.stripe_subscription_id);
    if (!sub.livemode || sub.id !== row.stripe_subscription_id || sub.customer !== row.stripe_customer_id ||
        sub.metadata.user_id !== row.user_id || sub.status !== 'canceled' || !sub.ended_at || sub.ended_at > Date.now()/1000)
      return result('No change: Stripe did not confirm both ownership and an ended cancellation.');
    const {data: updated,error: writeError} = await db.from('subscriptions').update({status:'canceled'})
      .eq('user_id',row.user_id).eq('stripe_customer_id',sub.customer)
      .eq('stripe_subscription_id',sub.id).eq('status',row.status).not('is_beta_tester','is',true)
      .select('status');
    if (writeError || updated?.length !== 1) return result('Update not confirmed. Refresh billing before retrying.');
    return result('Verified cancellation synchronized. Stripe and separate entitlements were not changed.');
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'resource_missing')
      return result('No change: subscription not found in the configured Stripe account. Verify account, live mode and original subscription ID before reconciling.');
    return result('Update not confirmed. Refresh billing and check Stripe connectivity and database availability.');
  }
}

export async function GET() {
  const { isAdmin } = await requireAdmin();
  if (!isAdmin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getAdminSupabase();
  const now = new Date();
  const in7d = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const [
    { data: allSubs },
    { data: cancelingSubs },
    { data: upcomingRenewals },
  ] = await Promise.all([
    db.from('subscriptions').select('*'),
    db.from('subscriptions').select('*, profiles!inner(email)').eq('cancel_at_period_end', true),
    db.from('subscriptions').select('*, profiles!inner(email)').in('status', ['active', 'trialing']).lte('current_period_end', in7d).gte('current_period_end', now.toISOString()),
  ]);

  // Orphaned: active/trialing but missing stripe ids
  const orphaned = allSubs?.filter(s =>
    ['active', 'trialing'].includes(s.status) &&
    (!s.stripe_subscription_id || !s.stripe_customer_id)
  ) || [];

  // Mismatch: profile.plan doesn't match derived plan
  const activeUserIds = new Set(allSubs?.filter(s => s.status === 'active' || s.status === 'trialing').map(s => s.user_id));
  const { data: profiles } = await db.from('profiles').select('id, plan, email');
  const mismatches = profiles?.filter(p => {
    const hasActiveSub = activeUserIds.has(p.id);
    // plan column is stale — just flag if someone has plan='disabled'
    return p.plan === 'disabled';
  }) || [];

  // Recent admin events (last 50)
  const { data: recentEvents } = await db.from('admin_events')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  // Stripe is the billing source of truth. Keep this check read-only so an
  // environment or webhook mismatch is visible without mutating customer data.
  let stripeHealth: {
    connected: boolean;
    checkedAt: string;
    activeSubs: number;
    canceledSubs: number;
    databaseActiveSubs: number;
    staleDatabaseSubs: number;
    orphanedStripeSubs: number;
    priceMismatches: number;
    unknownActivePrices: number;
    hasMore: boolean;
    priceConfig: {
      monthly: PriceHealth;
      weekly: PriceHealth;
      annual: PriceHealth;
    };
  } = {
    connected: false,
    checkedAt: new Date().toISOString(),
    activeSubs: 0,
    canceledSubs: 0,
    databaseActiveSubs: allSubs?.filter(s => ['active', 'trialing'].includes(s.status)).length || 0,
    staleDatabaseSubs: 0,
    orphanedStripeSubs: 0,
    priceMismatches: 0,
    unknownActivePrices: 0,
    hasMore: false,
    priceConfig: {
      monthly: inspectPrice(null, PLAN_PRICES.monthly.amount, 'month'),
      weekly: inspectPrice(null, PLAN_PRICES.weekly.amount, 'week'),
      annual: inspectPrice(null, PLAN_PRICES.annual.amount, 'year'),
    },
  };

  try {
    const [stripeResult, monthlyPrice, weeklyPrice, annualPrice] = await Promise.all([
      stripe.subscriptions.list({ status: 'all', limit: 100 }).autoPagingToArray({ limit: 10000 }),
      stripe.prices.retrieve(PRICING.monthly.priceId).catch(() => null),
      stripe.prices.retrieve(PRICING.weekly.priceId).catch(() => null),
      stripe.prices.retrieve(PRICING.annual.priceId).catch(() => null),
    ]);
    if (stripeResult.length >= 10000) throw new Error('Subscription scan limit reached');
    const stripeRows = stripeResult;
    const stripeActiveRows = stripeRows.filter(s => ['active', 'trialing'].includes(s.status));
    const stripeActiveIds = new Set(stripeActiveRows.map(s => s.id));
    const dbActiveRows = allSubs?.filter(s => ['active', 'trialing'].includes(s.status)) || [];
    const dbActiveIds = new Set(dbActiveRows.map(s => s.stripe_subscription_id).filter(Boolean));

    stripeHealth = {
      connected: true,
      checkedAt: new Date().toISOString(),
      activeSubs: stripeActiveRows.length,
      canceledSubs: stripeRows.filter(s => s.status === 'canceled').length,
      databaseActiveSubs: dbActiveRows.length,
      staleDatabaseSubs: dbActiveRows.filter(s => !s.stripe_subscription_id || !stripeActiveIds.has(s.stripe_subscription_id)).length,
      orphanedStripeSubs: stripeActiveRows.filter(s => !dbActiveIds.has(s.id)).length,
      priceMismatches: dbActiveRows.filter(dbSub => {
        const stripeSub = stripeActiveRows.find(s => s.id === dbSub.stripe_subscription_id);
        const stripePriceId = stripeSub?.items.data[0]?.price?.id;
        return Boolean(stripeSub && dbSub.price_id && stripePriceId && dbSub.price_id !== stripePriceId);
      }).length,
      unknownActivePrices: stripeActiveRows.filter(s => !planForStripePriceId(s.items.data[0]?.price?.id)).length,
      hasMore: false,
      priceConfig: {
        monthly: inspectPrice(monthlyPrice, PLAN_PRICES.monthly.amount, 'month'),
        weekly: inspectPrice(weeklyPrice, PLAN_PRICES.weekly.amount, 'week'),
        annual: inspectPrice(annualPrice, PLAN_PRICES.annual.amount, 'year'),
      },
    };
  } catch (error) {
    console.error('Stripe billing health check failed:', error);
  }

  return NextResponse.json({
    totalSubs: allSubs?.length || 0,
    activeSubs: allSubs?.filter(s => s.status === 'active' || s.status === 'trialing').length || 0,
    canceledSubs: allSubs?.filter(s => s.status === 'canceled').length || 0,
    orphaned,
    cancelingSubs: cancelingSubs || [],
    upcomingRenewals: upcomingRenewals || [],
    mismatches,
    recentEvents: recentEvents || [],
    stripeHealth,
  });
}
