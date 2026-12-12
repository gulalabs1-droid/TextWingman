import { test } from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import { passSales } from '../lib/pass-sales';
import { PASS_PRICE } from '../lib/weekend-pass';

const charge = { paid: true, captured: true, amount_captured: 399, amount_refunded: 0, disputed: false };
function session(id: string, changes = {}) {
  return { id, livemode: true, mode: 'payment', status: 'complete', payment_status: 'paid',
    client_reference_id: 'one', metadata: { user_id: 'one', product: 'weekend', utm_source: 'youtube' },
    currency: 'usd', amount_total: 399, line_items: { data: [{ price: { id: PASS_PRICE } }] },
    payment_intent: { latest_charge: charge }, ...changes } as unknown as Stripe.Checkout.Session;
}

test('pass checkouts, sales and repeat buyers have distinct counts', () => {
  const result = passSales([session('a'), session('a'), session('b'), session('c', { payment_status: 'unpaid' }),
    session('d', { livemode: false }), session('e', { mode: 'subscription' }),
    session('f', { payment_intent: { latest_charge: { ...charge, amount_refunded: 399 } } }),
    session('g', { payment_intent: { latest_charge: { ...charge, disputed: true } } })]);
  assert.deepEqual(result, { starts: 5, sales: 2, buyers: 1, cents: 798, excluded: 2,
    sources: [{ label: 'youtube', starts: 5, sales: 2 }] });
});

test('missing payment details cannot look like no sales', () => {
  assert.throws(() => passSales([session('a', { payment_intent: 'pi_unexpanded' })]));
});
