import { test } from 'node:test';
import assert from 'node:assert/strict';
import type Stripe from 'stripe';
import { passSales } from '../lib/pass-sales';
import { PASS_PRICE, SEVEN_PRICE } from '../lib/weekend-pass';

const charge = { paid: true, captured: true, amount_captured: 399, amount_refunded: 0, disputed: false };
function session(id: string, changes = {}) {
  return { id, livemode: true, mode: 'payment', status: 'complete', payment_status: 'paid',
    client_reference_id: 'one', metadata: { user_id: 'one', product: 'weekend', utm_source: 'youtube' },
    currency: 'usd', amount_total: 399, line_items: { data: [{ quantity: 1, price: { id: PASS_PRICE } }] },
    payment_intent: { status: 'succeeded', latest_charge: charge }, ...changes } as unknown as Stripe.Checkout.Session;
}

test('pass checkouts, sales and repeat buyers have distinct counts', () => {
  const result = passSales([session('a'), session('a'), session('b'), session('c', { payment_status: 'unpaid' }),
    session('d', { livemode: false }), session('e', { mode: 'subscription' }),
    session('f', { payment_intent: { latest_charge: { ...charge, amount_refunded: 399 } } }),
    session('g', { payment_intent: { latest_charge: { ...charge, disputed: true } } })], 'weekend');
  assert.deepEqual(result, { starts: 5, sales: 2, buyers: 1, cents: 798, excluded: 2,
    sources: [{ label: 'youtube', starts: 5, sales: 2 }] });
});

test('share link source survives checkout without campaign tags', () => {
  const report = passSales([session('source',{metadata:{user_id:'one',product:'weekend',src:'cooked_share'}})], 'weekend');
  assert.equal(report.sources[0].label, 'cooked_share');
});
test('missing payment details cannot look like no sales', () => {
  assert.throws(() => passSales([session('a', { payment_intent: 'pi_unexpanded' })], 'weekend'));
});

test('seven day revenue excludes legacy, duplicate, reversed and incomplete checkouts', () => {
  const seven = session('paid', {metadata:{product:'pass7', user_id:'one'}, amount_total:499,
    line_items:{data:[{quantity:1, price:{id:SEVEN_PRICE}}]},
    payment_intent:{status:'succeeded', latest_charge:{...charge,amount_captured:499}}});
  const result = passSales([seven, seven, session('legacy'), {...seven,id:'open',payment_status:'unpaid'},
    session('refund', {...seven,id:'refund',payment_intent:{status:'succeeded',latest_charge:{...charge,amount_captured:499,amount_refunded:499}}}),
    {...seven,id:'wrong',amount_total:399}], 'pass7');
  assert.deepEqual([result.starts,result.sales,result.cents,result.excluded],[4,1,499,2]);
});
