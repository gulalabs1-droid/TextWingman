import type Stripe from 'stripe';
import { PASS_PRICE, SEVEN_PRICE } from './weekend-pass';

export function passSales(sessions: Stripe.Checkout.Session[], product: 'pass7' | 'weekend') {
  const amount = product === 'pass7' ? 499 : 399;
  const price = product === 'pass7' ? SEVEN_PRICE : PASS_PRICE;
  const buyers = new Set<string>();
  const seen = new Set<string>();
  const groups = new Map<string, { label: string; starts: number; sales: number }>();
  let sales = 0, excluded = 0, cents = 0;
  for (const s of sessions) {
    const guest = product === 'weekend' && s.metadata?.flow === 'guest-v1' && s.client_reference_id === null;
    const intent = typeof s.payment_intent === 'object' ? s.payment_intent : null;
    const uid = guest ? (intent?.metadata?.pass_owner || s.customer_details?.email?.toLowerCase() || s.id) : s.client_reference_id;
    if (!s.livemode || s.mode !== 'payment' || s.metadata?.product !== product ||
        !uid || (!guest && uid !== s.metadata.user_id) || seen.has(s.id)) continue;
    seen.add(s.id);
    const source = s.metadata.utm_source || s.metadata.src || s.metadata.src_last || s.metadata.src_first || 'unattributed';
    const label = [source, s.metadata.video_id || s.metadata.utm_content].filter(Boolean).join(' / ');
    const row = groups.get(label) || { label, starts: 0, sales: 0 };
    groups.set(label, row);
    row.starts++;
    if (s.payment_status !== 'paid') continue;
    const pi = s.payment_intent;
    const charge = pi && typeof pi !== 'string' && pi.latest_charge;
    // Historical purchases count after access expires. Do not count reversed sales.
    if (!charge || typeof charge === 'string' || !s.line_items) throw new Error('Missing Stripe payment details');
    if (s.status !== 'complete' || s.amount_total !== amount || s.currency !== 'usd' ||
        s.line_items.has_more || s.line_items.data.length !== 1 || s.line_items.data[0].price?.id !== price ||
        s.line_items.data[0].quantity !== 1 || !intent || intent.status !== 'succeeded' ||
        !charge.paid || !charge.captured || charge.amount_captured !== amount ||
        charge.amount_refunded !== 0 || charge.disputed) {
      excluded++;
      continue;
    }
    buyers.add(uid);
    cents += charge.amount_captured;
    sales++;
    row.sales++;
  }
  return { starts: seen.size, sales, buyers: buyers.size, cents, excluded,
    sources: Array.from(groups.values()).sort((a,b) => b.sales - a.sales || b.starts - a.starts) };
}
