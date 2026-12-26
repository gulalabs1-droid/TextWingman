import type Stripe from 'stripe';

export const PASS_PRICE = 'price_1UlxEsHpik4qZqqS6Bzowc9Z';
export const PASS_DURATION = 72 * 3600 * 1000;

function ownsPass(session: Stripe.Checkout.Session, uid: string) {
  if (!uid || session.metadata?.product !== 'weekend') return false;
  const intent = session.payment_intent;
  return (session.client_reference_id === uid && session.metadata.user_id === uid) ||
    (session.client_reference_id === null && session.metadata.flow === 'guest-v1' &&
      typeof intent === 'object' && intent?.metadata?.pass_owner === uid);
}

export function passExpiry(session: Stripe.Checkout.Session, uid: string, now = Date.now()) {
  const intent = session.payment_intent;
  const charge = typeof intent === 'object' && intent?.latest_charge;
  const items = session.line_items;
  if (!session.livemode || session.mode !== 'payment' || session.status !== 'complete' ||
      session.payment_status !== 'paid' || !ownsPass(session, uid) ||
      session.amount_total !== 399 || session.currency !== 'usd' ||
      !items || items.has_more || items.data.length !== 1 ||
      items.data[0].price?.id !== PASS_PRICE || items.data[0].quantity !== 1 ||
      !intent || typeof intent === 'string' || intent.status !== 'succeeded' ||
      !charge || typeof charge === 'string' || !charge.paid || !charge.captured ||
      charge.amount_captured !== 399 || charge.amount_refunded !== 0 || charge.disputed) return null;
  const end = charge.created * 1000 + PASS_DURATION;
  return end > now ? new Date(end).toISOString() : null;
}

export async function readPass(id: string, uid: string) {
  const { stripe } = await import('./stripe');
  const session = await stripe.checkout.sessions.retrieve(id, {
    expand: ['line_items', 'payment_intent.latest_charge'],
  });
  if (!ownsPass(session, uid) ||
          !session.livemode) throw new Error('Invalid pass reference');
  return { session, expires: passExpiry(session, uid) };
}
