import { NextRequest, NextResponse } from 'next/server';
import { stripe, PRICING, isPass7Available } from '@/lib/stripe';
import { createClient } from '@/lib/supabase/server';
import { SITE_URL } from '@/lib/site';
import { getAdminSupabase } from '@/lib/admin';
import { findCheckoutBlocker } from '@/lib/checkout-eligibility';
import { guardedCheckout, type CheckoutAttempt, type CheckoutPlan } from '@/lib/checkout-guard';
import { checkoutGuardStore } from '@/lib/checkout-store';
import { enforceSecurityRateLimit } from '@/lib/security-rate-limit';
import { guestCheckout } from '@/lib/guest-pass';
import { randomUUID } from 'node:crypto';
import { sanitizeAttribution, sanitizeFirstTouch, analyticsToken } from '@/lib/analytics-privacy';
import { PASS_PRICE, PASS_DURATION, readPass } from '@/lib/weekend-pass';
import { getUserTier, hasPro } from '@/lib/entitlements';
import { FIRST_MONTH_PROMO_CODE } from '@/lib/pricing';

const PROMO_CODE_PATTERN = /^[A-Z0-9]{3,20}$/;

export async function POST(request: NextRequest) {
  // Preview currently shares production services, including checkout locks.
  if (process.env.VERCEL_ENV === 'preview') {
    return NextResponse.json({ error: 'Checkout is disabled in preview.' }, { status: 503 });
  }
  try {
    const { plan, trial, analytics, promo, attempt } = await request.json();

    const validPlans = ['monthly', 'weekly', 'annual', 'weekend', 'pass7'];
    if (!plan || !validPlans.includes(plan)) {
      return NextResponse.json(
        { error: 'Invalid plan' },
        { status: 400 }
      );
    }
    
    if (plan === 'pass7' && !isPass7Available()) {
      return NextResponse.json(
        { error: '7-day pass is not currently available.' },
        { status: 400 }
      );
    }
    
    const promoCode = typeof promo === 'string' && PROMO_CODE_PATTERN.test(promo) ? promo : null;

    if (trial !== undefined && typeof trial !== 'boolean') {
      return NextResponse.json(
        { error: 'Invalid trial selection.' },
        { status: 400 }
      );
    }

    if (trial) {
      return NextResponse.json(
        { error: 'New Pro trials are temporarily unavailable. You can use the free plan or review a paid plan.' },
        { status: 409 }
      );
    }

    // Server-side auth — get real user, don't trust client-supplied userId
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user && plan === 'weekend' && process.env.VERCEL_ENV === 'production' &&
        process.env.NEXT_PUBLIC_GUEST_PASS === 'on' && (!authError || authError.name === 'AuthSessionMissingError')) {
      const limit = await enforceSecurityRateLimit(request, 'guest-pass', 8, 600);
      if (limit) return limit;
      if (typeof attempt !== 'string' || !/^[a-f0-9-]{36}$/.test(attempt))
        return NextResponse.json({error: 'Reload pricing to restart checkout.'}, {status:400});
      const attrs = sanitizeAttribution(analytics?.attribution);
      const firstTouch = sanitizeFirstTouch(analytics?.firstTouch);
      const safe: Record<string,string> = {};
      if (attrs && typeof attrs === 'object' && !Array.isArray(attrs)) {
        for (const key of ['utm_source','utm_campaign','utm_medium','utm_content','video_id','src']) {
          const value = attrs[key];
          if (typeof value === 'string') safe[key] = value.slice(0,128);
        }
      }
      // Add first-touch and last-touch src for attribution
      if (firstTouch?.src) safe.src_first = firstTouch.src.slice(0, 128);
      if (attrs?.src) safe.src_last = attrs.src.slice(0, 128);
      // Partner code is extracted from src=partner_<handle>
      const partnerMatch = (firstTouch?.src || attrs?.src || '').match(/^partner_([a-z0-9_-]+)$/i);
      if (partnerMatch) safe.partner = partnerMatch[1].slice(0, 64);
      const session = await stripe.checkout.sessions.create(guestCheckout(SITE_URL, safe),
        {idempotencyKey: 'guest-pass-' + attempt});
      if (!session.livemode || session.amount_total !== 399 || session.currency !== 'usd' || !session.url)
        throw new Error('Unexpected pass checkout');
      // An idempotent create may replay an old snapshot after payment.
      const current = await stripe.checkout.sessions.retrieve(session.id);
      if (current.status === 'complete') return NextResponse.json({url:'/pricing?pass=claim'});
      if (current.status !== 'open' || !current.url)
        return NextResponse.json({error:'Checkout expired. Refresh to restart.', expired:true},{status:409});
      return NextResponse.json({url:current.url});
    }

    if (!user) {
      return NextResponse.json(
        { error: 'Authentication required. Please log in first.' },
        { status: 401 }
      );
    }

    const limited = await enforceSecurityRateLimit(request, 'checkout', 20, 600);
    if (limited) return limited;

    const userId = user.id;
    const userEmail = user.email || '';

    const trackingMetadata: Record<string, string> = {};
    const attribution = sanitizeAttribution(analytics?.attribution);
    if (attribution && typeof attribution === 'object' && !Array.isArray(attribution)) {
      for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'video_id', 'src', 'culture_origin']) {
        const value = attribution[key];
        if (typeof value === 'string' && value.trim()) trackingMetadata[key] = value.trim().slice(0, 128);
      }
    }
    // Add first-touch and last-touch src for attribution
    const firstTouch = sanitizeFirstTouch(analytics?.firstTouch);
    if (firstTouch?.src) trackingMetadata.src_first = firstTouch.src.slice(0, 128);
    if (attribution?.src) trackingMetadata.src_last = attribution.src.slice(0, 128);
    // Partner code is extracted from src=partner_<handle> or stored promo
    const partnerMatch = (firstTouch?.src || attribution?.src || '').match(/^partner_([a-z0-9_-]+)$/i);
    if (partnerMatch) trackingMetadata.partner = partnerMatch[1].slice(0, 64);
    const successParams = new URLSearchParams({ success: 'true', plan });
    const cancelParams = new URLSearchParams({ canceled: 'true', plan });

    const db = getAdminSupabase();
    const { data: records, error: billingError } = await db.from('subscriptions')
      .select('status,stripe_subscription_id,stripe_customer_id').eq('user_id', userId);
    if (billingError) throw billingError;

    const previous = user.app_metadata?.weekend_session;
    const conflict = (error: string) => NextResponse.json({ error }, { status: 409 });
    if (previous && Number(user.app_metadata.weekend_until) > Date.now()) {
      const { session, expires } = await readPass(previous, userId);
      if (expires) return conflict('Your Weekend Pass is already active.');
      if (session.status === 'open' && plan === 'weekend' && session.url) {
        return NextResponse.json({ url: session.url });
      }
      if (session.status === 'open' && plan !== 'weekend') {
        // Stripe rejects expiry if payment completed concurrently. Never proceed in that case.
        await stripe.checkout.sessions.expire(session.id);
      } else if (session.status !== 'expired' && session.status !== 'complete')
        return conflict('Your Weekend Pass checkout is still open.');
      if (session.status === 'complete' && session.payment_status !== 'paid')
        return conflict('Your payment is processing. Please do not pay again.');
    }

    if (plan === 'weekend') {
      if (process.env.VERCEL_ENV !== 'production') return conflict('Pass checkout is only available on the live site.');
      const access = await getUserTier(userId, userEmail);
      if (hasPro(access.tier) || access.isAdmin) return conflict('You already have Pro access.');
      const blocker = await findCheckoutBlocker({
        stripe, userId, email: userEmail, records: records || [],
        knownPriceIds: new Set(Object.values(PRICING).map(value => value.priceId).filter(Boolean)),
      });
      if (blocker) return conflict('Check your existing billing or open checkout before buying a pass.');
      const session = await stripe.checkout.sessions.create({
        mode: 'payment', payment_method_types: ['card'],
        line_items: [{ price: PASS_PRICE, quantity: 1 }],
        client_reference_id: userId, customer_email: userEmail,
        metadata: { ...trackingMetadata, user_id: userId, product: 'weekend' },
        success_url: SITE_URL + '/pricing?pass=return',
        cancel_url: SITE_URL + '/pricing?plan=weekend',
      }, { idempotencyKey: 'weekend-' + userId + '-' + (previous || 'first') });
      if (!session.livemode || session.amount_total !== 399 || session.currency !== 'usd' || !session.url)
        throw new Error('Unexpected Weekend Pass checkout');
      const { data, error } = await db.auth.admin.updateUserById(userId, {
        app_metadata: { weekend_session: session.id, weekend_until: session.expires_at * 1000 + PASS_DURATION },
      });
      if (error || data.user?.app_metadata.weekend_session !== session.id)
        throw new Error('Could not attach Weekend Pass checkout');
      return NextResponse.json({ url: session.url });
    }
    
    if (plan === 'pass7') {
      const access = await getUserTier(userId, userEmail);
      if (hasPro(access.tier) || access.isAdmin) return conflict('You already have Pro access.');
      const blocker = await findCheckoutBlocker({
        stripe, userId, email: userEmail, records: records || [],
        knownPriceIds: new Set(Object.values(PRICING).map(value => value.priceId).filter(Boolean)),
      });
      if (blocker === 'existing_subscription') return conflict('You already have Pro. The 7-day pass is for new users.');
      
      const checkoutPlan = 'pass7' as CheckoutPlan;
      const planConfig = PRICING.pass7;
      
      const candidate = (): CheckoutAttempt => {
        const attemptId = randomUUID();
        const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60;
        const metadata = { user_id: userId, email: userEmail, checkout_guard_id: attemptId, plan: 'pass7', ...trackingMetadata, ...(promoCode ? { promo: promoCode } : {}) };
        return {
          user_id: userId,
          attempt_id: attemptId,
          plan: checkoutPlan,
          stripe_session_id: null,
          expires_at: new Date(expiresAt * 1000).toISOString(),
          session_params: {
            line_items: [{ price: planConfig.priceId, quantity: 1 }],
            mode: 'payment',
            expires_at: expiresAt,
            success_url: `${SITE_URL}/app?${successParams.toString()}`,
            cancel_url: `${SITE_URL}/pricing?plan=pass7`,
            customer_email: userEmail || undefined,
            client_reference_id: userId,
            metadata,
            payment_intent_data: { metadata },
          },
        };
      };
      
      const result = await guardedCheckout({
        stripe,
        store: checkoutGuardStore(db),
        userId,
        plan: checkoutPlan,
        candidate,
        findBlocker: async () => null,
      });
      if ('url' in result) return NextResponse.json({ url: result.url });
      return NextResponse.json({ error: 'Checkout is being prepared. Please try again shortly.' }, { status: 503 });
    }
    
    const checkoutPlan = plan as CheckoutPlan;
    const planConfig = PRICING[checkoutPlan];

    // Handle FIRSTMONTH promo: auto-apply for monthly plan, or use allow_promotion_codes
    // Stripe doesn't allow both discounts and allow_promotion_codes in the same session
    let discountConfig: { discounts?: Array<{ promotion_code: string }>; allow_promotion_codes?: boolean } = { allow_promotion_codes: true };
    const shouldAutoApplyFirstMonth = plan === 'monthly' && (!promoCode || promoCode === FIRST_MONTH_PROMO_CODE);
    
    if (shouldAutoApplyFirstMonth) {
      // Auto-apply FIRSTMONTH for monthly plan by default
      try {
        const promoCodes = await stripe.promotionCodes.list({ code: FIRST_MONTH_PROMO_CODE, active: true, limit: 1 });
        if (promoCodes.data.length > 0) {
          discountConfig = { discounts: [{ promotion_code: promoCodes.data[0].id }] };
        }
      } catch {}
    } else if (promoCode) {
      // User provided a different promo code
      try {
        const promoCodes = await stripe.promotionCodes.list({ code: promoCode, active: true, limit: 1 });
        if (promoCodes.data.length > 0) {
          discountConfig = { discounts: [{ promotion_code: promoCodes.data[0].id }] };
        }
      } catch {}
    }

    const candidate = (): CheckoutAttempt => {
      const attemptId = randomUUID();
      const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60;
      const appliedPromo = shouldAutoApplyFirstMonth ? FIRST_MONTH_PROMO_CODE : promoCode;
      const metadata = { user_id: userId, email: userEmail, checkout_guard_id: attemptId, ...trackingMetadata, ...(appliedPromo ? { promo: appliedPromo } : {}) };
      return {
        user_id: userId,
        attempt_id: attemptId,
        plan: checkoutPlan,
        stripe_session_id: null,
        expires_at: new Date(expiresAt * 1000).toISOString(),
        session_params: {
          line_items: [{ price: planConfig.priceId, quantity: 1 }],
          mode: 'subscription',
          expires_at: expiresAt,
          success_url: `${SITE_URL}/app?${successParams.toString()}`,
          cancel_url: `${SITE_URL}/app?${cancelParams.toString()}`,
          ...discountConfig,
          customer_email: userEmail || undefined,
          client_reference_id: userId,
          metadata,
          subscription_data: { metadata },
        },
      };
    };
    const result = await guardedCheckout({
      stripe,
      store: checkoutGuardStore(db),
      userId,
      plan: checkoutPlan,
      candidate,
      findBlocker: attemptId => findCheckoutBlocker({
        stripe, userId, email: userEmail, records: records || [],
        knownPriceIds: new Set(Object.values(PRICING).map(value => value.priceId)),
        ignoreAttemptId: attemptId,
      }),
    });
    if ('url' in result) return NextResponse.json({ url: result.url });
    const messages = {
      existing_subscription: 'You already have a subscription or trial. Please manage your billing or contact support before starting another.',
      existing_checkout: 'A checkout is already open. Return to it or wait for it to expire before starting another.',
      unverified_subscription: 'We could not verify your billing status. Please contact support before starting checkout.',
      different_plan: 'A checkout for another plan is already open. Return to it or wait for it to expire.',
      processing: 'A previous checkout is still being processed. Please check your billing before trying again.',
      retry: 'Checkout is being prepared. Please try again shortly.',
    };
    return NextResponse.json({ error: messages[result.blocker] }, { status: result.blocker === 'retry' ? 503 : 409 });
  } catch (error) {
    console.error('Error creating checkout session:', error);
    return NextResponse.json(
      { error: 'Failed to create checkout session' },
      { status: 500 }
    );
  }
}
