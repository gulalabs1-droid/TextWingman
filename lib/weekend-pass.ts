import type Stripe from 'stripe';

export const PASS_PRICE = 'price_1UlxEsHpik4qZqqS6Bzowc9Z';
export const PASS_DURATION = 72 * 3600 * 1000;

export const SEVEN_PRICE = 'price_1Uqv8BHpik4qZqqSCwUZwXHt';
export const SEVEN_DURATION = 7 * 24 * 3600 * 1000;

function ownsPass(session: Stripe.Checkout.Session, uid: string) {
  const metadata = session.metadata;
  const product = metadata?.product;
  if (!uid || !metadata || (product !== 'pass7' && product !== 'weekend')) return false;
  const intent = session.payment_intent;
  // Signed-in purchase: client_reference_id and user_id both match
  if (session.client_reference_id === uid && metadata.user_id === uid) return true;
  // Guest purchase: client_reference_id is null, flow is guest-v1, intent has pass_owner
  return session.client_reference_id === null && metadata.flow === 'guest-v1' &&
    typeof intent === 'object' && intent?.metadata?.pass_owner === uid;
}

export function passExpiry(session: Stripe.Checkout.Session, uid: string, now = Date.now()) {
  const intent = session.payment_intent;
  const charge = typeof intent === 'object' && intent?.latest_charge;
  const items = session.line_items;
  const seven = session.metadata?.product === 'pass7';
  const amount = seven ? 499 : 399;
  if (!session.livemode || session.mode !== 'payment' || session.status !== 'complete' ||
      session.payment_status !== 'paid' || !ownsPass(session, uid) ||
      session.amount_total !== amount || session.currency !== 'usd' ||
      !items || items.has_more || items.data.length !== 1 ||
      items.data[0].price?.id !== (seven ? SEVEN_PRICE : PASS_PRICE) || items.data[0].quantity !== 1 ||
      !intent || typeof intent === 'string' || intent.status !== 'succeeded' ||
      !charge || typeof charge === 'string' || !charge.paid || !charge.captured ||
      charge.amount_captured !== amount || charge.amount_refunded !== 0 || charge.disputed) return null;
  const end = charge.created * 1000 + (seven ? SEVEN_DURATION : PASS_DURATION);
  return end > now ? new Date(end).toISOString() : null;
}

export class InvalidPassReference extends Error {}

export async function readPass(id: string, uid: string) {
  const { stripe } = await import('./stripe');
  const session = await stripe.checkout.sessions.retrieve(id, {
    expand: ['line_items', 'payment_intent.latest_charge'],
  });
  if (!ownsPass(session, uid) ||
          !session.livemode) throw new InvalidPassReference('Invalid pass reference');
  return { session, expires: passExpiry(session, uid) };
}
