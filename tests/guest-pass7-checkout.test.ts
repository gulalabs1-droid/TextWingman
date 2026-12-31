import test from 'node:test';
import assert from 'node:assert/strict';
import { guestCheckout, expectedGuestAmount, claimExpiry } from '../lib/guest-pass';
import { PASS_PRICE, SEVEN_PRICE, passExpiry } from '../lib/weekend-pass';
import type Stripe from 'stripe';

const baseCharge = { created: 1700000000, paid: true, captured: true, amount_captured: 499, amount_refunded: 0, disputed: false };
const baseIntent = { status: 'succeeded', latest_charge: baseCharge, metadata: { pass_owner: 'buyer-id' } };
const buyer = { id: 'buyer-id', email: 'test@example.com', email_confirmed_at: new Date().toISOString() };

test('guestCheckout generates correct params for pass7', () => {
  const params = guestCheckout('https://example.com', { utm_source: 'tiktok' }, 'pass7');
  assert.equal(params.mode, 'payment');
  assert.deepEqual(params.payment_method_types, ['card']);
  assert.deepEqual(params.line_items, [{ price: SEVEN_PRICE, quantity: 1 }]);
  assert.equal(params.metadata?.product, 'pass7');
  assert.equal(params.metadata?.flow, 'guest-v1');
  assert.equal(params.metadata?.utm_source, 'tiktok');
  const submitText = params.custom_text?.submit;
  assert.ok(typeof submitText === 'object' && submitText?.message?.includes('7 days'));
  assert.equal(params.success_url, 'https://example.com/pricing?pass=claim');
  assert.equal(params.cancel_url, 'https://example.com/pricing?plan=pass7');
});

test('guestCheckout generates correct params for weekend (legacy)', () => {
  const params = guestCheckout('https://example.com', {}, 'weekend');
  assert.deepEqual(params.line_items, [{ price: PASS_PRICE, quantity: 1 }]);
  assert.equal(params.metadata?.product, 'weekend');
  const submitText = params.custom_text?.submit;
  assert.ok(typeof submitText === 'object' && submitText?.message?.includes('72 hours'));
  assert.equal(params.cancel_url, 'https://example.com/pricing?plan=weekend');
});

test('guestCheckout defaults to weekend if no plan specified', () => {
  const params = guestCheckout('https://example.com', {});
  assert.equal(params.metadata?.product, 'weekend');
  assert.deepEqual(params.line_items, [{ price: PASS_PRICE, quantity: 1 }]);
});

test('expectedGuestAmount returns correct amounts', () => {
  assert.equal(expectedGuestAmount('weekend'), 399);
  assert.equal(expectedGuestAmount('pass7'), 499);
});

test('claimExpiry accepts guest pass7 sessions', () => {
  const session = {
    livemode: true, mode: 'payment', status: 'complete', payment_status: 'paid',
    client_reference_id: null,
    metadata: { product: 'pass7', flow: 'guest-v1' },
    customer_details: { email: 'test@example.com' },
    amount_total: 499, currency: 'usd',
    payment_intent: baseIntent,
    line_items: { has_more: false, data: [{ quantity: 1, price: { id: SEVEN_PRICE } }] },
  } as unknown as Stripe.Checkout.Session;
  
  const now = baseCharge.created * 1000 + 1000;
  const expiry = claimExpiry(session, buyer, now);
  assert.ok(expiry !== null, 'claimExpiry should return an expiry for pass7');
  
  const expiryDate = new Date(expiry!);
  const expectedEnd = baseCharge.created * 1000 + 7 * 24 * 60 * 60 * 1000;
  assert.equal(expiryDate.getTime(), expectedEnd, 'Pass7 should expire 7 days after charge');
});

test('claimExpiry accepts guest weekend sessions', () => {
  const session = {
    livemode: true, mode: 'payment', status: 'complete', payment_status: 'paid',
    client_reference_id: null,
    metadata: { product: 'weekend', flow: 'guest-v1' },
    customer_details: { email: 'test@example.com' },
    amount_total: 399, currency: 'usd',
    payment_intent: { ...baseIntent, latest_charge: { ...baseCharge, amount_captured: 399 } },
    line_items: { has_more: false, data: [{ quantity: 1, price: { id: PASS_PRICE } }] },
  } as unknown as Stripe.Checkout.Session;
  
  const now = baseCharge.created * 1000 + 1000;
  const expiry = claimExpiry(session, buyer, now);
  assert.ok(expiry !== null, 'claimExpiry should return an expiry for weekend');
  
  const expiryDate = new Date(expiry!);
  const expectedEnd = baseCharge.created * 1000 + 72 * 60 * 60 * 1000;
  assert.equal(expiryDate.getTime(), expectedEnd, 'Weekend pass should expire 72 hours after charge');
});

test('claimExpiry rejects sessions without guest flow', () => {
  const session = {
    livemode: true, mode: 'payment', status: 'complete', payment_status: 'paid',
    client_reference_id: 'buyer-id',
    metadata: { product: 'pass7', user_id: 'buyer-id' },
    customer_details: { email: 'test@example.com' },
    amount_total: 499, currency: 'usd',
    payment_intent: baseIntent,
    line_items: { has_more: false, data: [{ quantity: 1, price: { id: SEVEN_PRICE } }] },
  } as unknown as Stripe.Checkout.Session;
  
  const now = baseCharge.created * 1000 + 1000;
  assert.equal(claimExpiry(session, buyer, now), null, 'Non-guest sessions should not be claimable');
});

test('claimExpiry requires email confirmation', () => {
  const session = {
    livemode: true, mode: 'payment', status: 'complete', payment_status: 'paid',
    client_reference_id: null,
    metadata: { product: 'pass7', flow: 'guest-v1' },
    customer_details: { email: 'test@example.com' },
    amount_total: 499, currency: 'usd',
    payment_intent: baseIntent,
    line_items: { has_more: false, data: [{ quantity: 1, price: { id: SEVEN_PRICE } }] },
  } as unknown as Stripe.Checkout.Session;
  
  const unconfirmedBuyer = { id: 'buyer-id', email: 'test@example.com' };
  const now = baseCharge.created * 1000 + 1000;
  assert.equal(claimExpiry(session, unconfirmedBuyer, now), null, 'Unconfirmed email should not claim');
});

test('claimExpiry requires matching email', () => {
  const session = {
    livemode: true, mode: 'payment', status: 'complete', payment_status: 'paid',
    client_reference_id: null,
    metadata: { product: 'pass7', flow: 'guest-v1' },
    customer_details: { email: 'other@example.com' },
    amount_total: 499, currency: 'usd',
    payment_intent: baseIntent,
    line_items: { has_more: false, data: [{ quantity: 1, price: { id: SEVEN_PRICE } }] },
  } as unknown as Stripe.Checkout.Session;
  
  const now = baseCharge.created * 1000 + 1000;
  assert.equal(claimExpiry(session, buyer, now), null, 'Mismatched email should not claim');
});

test('pass7 expires exactly 7 days after charge, not first use', () => {
  const session = {
    livemode: true, mode: 'payment', status: 'complete', payment_status: 'paid',
    client_reference_id: 'owner', metadata: { user_id: 'owner', product: 'pass7' },
    amount_total: 499, currency: 'usd', payment_intent: baseIntent,
    line_items: { has_more: false, data: [{ quantity: 1, price: { id: SEVEN_PRICE } }] },
  } as unknown as Stripe.Checkout.Session;
  
  const sevenDays = 7 * 24 * 3600 * 1000;
  const end = baseCharge.created * 1000 + sevenDays;
  
  assert.ok(passExpiry(session, 'owner', end - 1) !== null, 'Pass should be active before expiry');
  assert.equal(passExpiry(session, 'owner', end), null, 'Pass should expire at exactly 7 days');
  assert.equal(passExpiry(session, 'other', end - 1), null, 'Pass should not be accessible by others');
});
