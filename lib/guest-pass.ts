import type Stripe from 'stripe';
import { passExpiry, PASS_PRICE, SEVEN_PRICE } from './weekend-pass';

type Buyer = { id: string; email?: string; email_confirmed_at?: string };
type GuestPlan = 'weekend' | 'pass7';

const GUEST_AMOUNTS: Record<GuestPlan, number> = { weekend: 399, pass7: 499 };
const GUEST_PRICES: Record<GuestPlan, string> = { weekend: PASS_PRICE, pass7: SEVEN_PRICE };
const GUEST_DURATIONS: Record<GuestPlan, string> = { weekend: '72 hours', pass7: '7 days' };

export function guestCheckout(site: string, attribution: Record<string,string>, plan: GuestPlan = 'weekend'): Stripe.Checkout.SessionCreateParams {
  const price = GUEST_PRICES[plan];
  const duration = GUEST_DURATIONS[plan];
  return {
    mode: 'payment', payment_method_types: ['card'],
    line_items: [{price, quantity: 1}],
    metadata: {...attribution, product: plan, flow: 'guest-v1'},
    custom_text: { submit: {message: `Use an email you can open. Verify it after payment to access your pass. ${duration} from payment, no renewal.`} },
    success_url: site + '/pricing?pass=claim',
    cancel_url: site + '/pricing?plan=' + plan,
  };
}

export function expectedGuestAmount(plan: GuestPlan): number {
  return GUEST_AMOUNTS[plan];
}

// No user-supplied account ID, payment status, or email is trusted.
export function claimExpiry(session: Stripe.Checkout.Session, buyer: Buyer, now = Date.now()) {
  const product = session.metadata?.product;
  if (!buyer.email_confirmed_at || !buyer.email || !buyer.id ||
      session.customer_details?.email?.trim().toLowerCase() !== buyer.email.trim().toLowerCase() ||
      session.metadata?.flow !== 'guest-v1' || session.client_reference_id !== null ||
      (session.metadata.user_id && session.metadata.user_id !== buyer.id) ||
      (product !== 'weekend' && product !== 'pass7')) return null;
  const intent = session.payment_intent;
  if (!intent || typeof intent === 'string' ||
      (intent.metadata?.pass_owner && intent.metadata.pass_owner !== buyer.id)) return null;
  return passExpiry({...session, payment_intent: {...intent,
    metadata: {...intent.metadata, pass_owner: buyer.id}}}, buyer.id, now);
}

export async function recoverGuestPass(stripe: Stripe, buyer: Buyer, now = Date.now()) {
  if (!buyer.email || !buyer.email_confirmed_at) return null;
  // A Checkout can be open for 24 hours before the 7-day pass begins.
  const sessions = stripe.checkout.sessions.list({
    customer_details: {email: buyer.email}, status:'complete',
    created:{gte: Math.floor(now / 1000) - (24 + 7 * 24) * 3600}, limit: 50,
  });
  for await (const row of sessions) {
    if (row.metadata?.flow !== 'guest-v1') continue;
    const session = await stripe.checkout.sessions.retrieve(row.id, {
      expand: ['line_items','payment_intent.latest_charge'],
    });
    const expires = claimExpiry(session,buyer,now);
    if (!expires) continue;
    // Persist ownership in Stripe first so a failed local write can be retried.
    const intent = session.payment_intent;
    if (!intent || typeof intent === 'string') continue;
    if (!intent.metadata?.pass_owner) {
      const bound = await stripe.paymentIntents.update(intent.id, {
        metadata: {pass_owner: buyer.id},
      }, {idempotencyKey: 'claim-' + session.id});
      if (bound.metadata?.pass_owner !== buyer.id) throw new Error('Pass binding failed');
    }
    return {weekend_session:session.id, weekend_until:Date.parse(expires)};
  }
  return null;
}
