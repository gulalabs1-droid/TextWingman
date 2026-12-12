import test from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import { PASS_PRICE, passExpiry } from '../lib/weekend-pass';

const charge = { created: 1700000000, paid: true, captured: true, amount_captured: 399, amount_refunded: 0, disputed: false };
const intent = { status: 'succeeded', latest_charge: charge };
const paid = {
  livemode: true, mode: 'payment', status: 'complete', payment_status: 'paid',
  client_reference_id: 'owner', metadata: { user_id: 'owner', product: 'weekend' },
  amount_total: 399, currency: 'usd', payment_intent: intent,
  line_items: { has_more: false, data: [{ quantity: 1, price: { id: PASS_PRICE } }] },
};
const end = (charge.created + 259200) * 1000;
test('Weekend Pass expires exactly 72 hours after charge, not first use', () => {
  const session = paid as unknown as Stripe.Checkout.Session;
  assert.equal(passExpiry(session, 'owner', end - 1), new Date(end).toISOString());
  assert.equal(passExpiry(session, 'owner', end), null);
  assert.equal(passExpiry(session, 'other', end - 1), null);
});
test('Weekend Pass rejects incorrect, incomplete and reversed payments', () => {
  for (const change of [{ livemode: false }, { mode: 'subscription' }, { payment_status: 'unpaid' },
    { currency: 'eur' }, { amount_total: 398 }, { line_items: { data: [{ price: { id: 'wrong' }, quantity: 1 }] } },
    ...[{ amount_refunded: 399 }, { disputed: true }, { captured: false }].map(update =>
      ({ payment_intent: { ...intent, latest_charge: { ...charge, ...update } } }))]) {
    assert.equal(passExpiry({ ...paid, ...change } as unknown as Stripe.Checkout.Session, 'owner', end - 1), null);
  }
});
