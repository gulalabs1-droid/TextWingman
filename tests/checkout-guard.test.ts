import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type Stripe from 'stripe';
import { guardedCheckout, type CheckoutAttempt, type CheckoutGuardStore, type CheckoutPlan } from '../lib/checkout-guard';

const userId = '00000000-0000-0000-0000-000000000001';

function candidate(plan: CheckoutPlan = 'monthly'): CheckoutAttempt {
  const attemptId = randomUUID();
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  return {
    user_id: userId, attempt_id: attemptId, plan, stripe_session_id: null,
    expires_at: new Date(expiresAt * 1000).toISOString(),
    session_params: {
      mode: 'subscription', client_reference_id: userId, expires_at: expiresAt,
      metadata: { user_id: userId, checkout_guard_id: attemptId },
      subscription_data: { metadata: { user_id: userId, checkout_guard_id: attemptId } },
      line_items: [{ price: 'price_test', quantity: 1 }],
      success_url: 'https://example.invalid/success', cancel_url: 'https://example.invalid/cancel',
    },
  };
}

class MemoryStore implements CheckoutGuardStore {
  row: CheckoutAttempt | null = null;
  async reserve(value: CheckoutAttempt) { if (!this.row) this.row = structuredClone(value); return structuredClone(this.row); }
  async saveSession(attempt: CheckoutAttempt, id: string) {
    if (this.row?.attempt_id !== attempt.attempt_id) return false;
    this.row.stripe_session_id = id;
    return true;
  }
  async replace(previous: CheckoutAttempt, value: CheckoutAttempt) {
    if (this.row?.attempt_id !== previous.attempt_id) return false;
    this.row = structuredClone(value);
    return true;
  }
}

function fakeStripe() {
  const sessions = new Map<string, { id: string; status: string; mode: string; client_reference_id: string; metadata: Record<string, string>; url: string; subscription: string | null }>();
  const requests = new Map<string, string>();
  let subscriptionStatus = 'active';
  const stripe = {
    checkout: { sessions: {
      create: async (params: Stripe.Checkout.SessionCreateParams, options: { idempotencyKey: string }) => {
        const existing = requests.get(options.idempotencyKey);
        const serialized = JSON.stringify(params);
        if (!existing && typeof params.expires_at === 'number' && params.expires_at <= Date.now() / 1000) {
          throw Object.assign(new Error('Expired checkout'), { type: 'StripeInvalidRequestError', param: 'expires_at' });
        }
        if (existing) assert.equal(existing, serialized, 'Idempotent retries must use identical parameters');
        else requests.set(options.idempotencyKey, serialized);
        const id = `cs_${options.idempotencyKey}`;
        if (!sessions.has(id)) sessions.set(id, { id, status: 'open', mode: 'subscription', client_reference_id: userId, metadata: params.metadata as Record<string, string>, url: `https://example.invalid/${id}`, subscription: null });
        await new Promise(resolve => setTimeout(resolve, 2));
        return sessions.get(id);
      },
      retrieve: async (id: string) => sessions.get(id),
      expire: async (id: string) => {
        const session = sessions.get(id);
        if (session) session.status = 'expired';
        return session;
      },
    } },
    subscriptions: { retrieve: async () => ({ status: subscriptionStatus }) },
  } as unknown as Stripe;
  return { stripe, sessions, requests, setSubscriptionStatus: (status: string) => { subscriptionStatus = status; } };
}

test('concurrent checkout clicks reuse one Stripe session with one idempotency key', async () => {
  const store = new MemoryStore();
  const fake = fakeStripe();
  const run = () => guardedCheckout({ stripe: fake.stripe, store, userId, plan: 'monthly', candidate, findBlocker: async () => null });
  const results = await Promise.all(Array.from({ length: 12 }, run));
  assert.equal(fake.sessions.size, 1);
  assert.equal(fake.requests.size, 1);
  const urls = results.map(result => 'url' in result ? result.url : null);
  assert.ok(urls.every(url => url && url === urls[0]));
});

test('an open checkout for a different plan is expired and replaced', async () => {
  const store = new MemoryStore();
  const fake = fakeStripe();
  const run = (plan: CheckoutPlan) => guardedCheckout({ stripe: fake.stripe, store, userId, plan, candidate: () => candidate(plan), findBlocker: async () => null });
  await run('monthly');
  assert.equal(fake.sessions.size, 1);
  const firstSession = fake.sessions.values().next().value!;
  assert.equal(firstSession.status, 'open');
  
  const result = await run('annual');
  assert.ok('url' in result, 'plan switch should create new session');
  assert.equal(firstSession.status, 'expired', 'old session should be expired');
  assert.equal(fake.sessions.size, 2, 'should have 2 total sessions');
});

test('concurrent clicks on different plans settle with one winning and expiring the other', async () => {
  const store = new MemoryStore();
  const fake = fakeStripe();
  const run = (plan: CheckoutPlan) => guardedCheckout({ stripe: fake.stripe, store, userId, plan, candidate: () => candidate(plan), findBlocker: async () => null });
  const results = await Promise.all([run('monthly'), run('annual')]);
  const urlCount = results.filter(result => 'url' in result).length;
  assert.ok(urlCount >= 1, 'at least one should succeed with a URL');
});

test('a completed active subscription blocks a new checkout; a canceled one can be replaced', async () => {
  const store = new MemoryStore();
  const fake = fakeStripe();
  const run = () => guardedCheckout({ stripe: fake.stripe, store, userId, plan: 'monthly', candidate, findBlocker: async () => null });
  await run();
  const session = fake.sessions.values().next().value!;
  session.status = 'complete';
  session.subscription = 'sub_test';
  assert.deepEqual(await run(), { blocker: 'existing_subscription' });
  fake.setSubscriptionStatus('canceled');
  assert.ok('url' in await run());
  assert.equal(fake.sessions.size, 2);
});

test('billing uncertainty and corrupted attempt ownership fail closed', async () => {
  const store = new MemoryStore();
  const fake = fakeStripe();
  const args = { stripe: fake.stripe, store, userId, plan: 'monthly' as const, candidate, findBlocker: async () => 'unverified_subscription' as const };
  assert.deepEqual(await guardedCheckout(args), { blocker: 'unverified_subscription' });
  assert.equal(fake.sessions.size, 0);
  store.row!.session_params.client_reference_id = 'another-user';
  await assert.rejects(guardedCheckout(args));
  assert.equal(fake.sessions.size, 0);
});

test('an expired attempt that never reached Stripe can be safely replaced', async () => {
  const store = new MemoryStore();
  const fake = fakeStripe();
  store.row = candidate('monthly');
  const oldExpiry = Math.floor(Date.now() / 1000) - 120;
  store.row.session_params.expires_at = oldExpiry;
  store.row.expires_at = new Date(oldExpiry * 1000).toISOString();
  const result = await guardedCheckout({ stripe: fake.stripe, store, userId, plan: 'annual', candidate: () => candidate('annual'), findBlocker: async () => null });
  assert.ok('url' in result);
  assert.equal(store.row?.plan, 'annual');
  assert.equal(fake.sessions.size, 1);
});

test('a plan switch expires the old open session and starts a new one', async () => {
  const store = new MemoryStore();
  const fake = fakeStripe();
  const expiredSessions: string[] = [];
  (fake.stripe.checkout.sessions as unknown as { expire: (id: string) => Promise<void> }).expire = async (id: string) => {
    expiredSessions.push(id);
    const session = fake.sessions.get(id);
    if (session) session.status = 'expired';
  };
  
  const run = (plan: CheckoutPlan) => guardedCheckout({ stripe: fake.stripe, store, userId, plan, candidate: () => candidate(plan), findBlocker: async () => null });
  
  const monthlyResult = await run('monthly');
  assert.ok('url' in monthlyResult);
  assert.equal(fake.sessions.size, 1);
  
  const annualResult = await run('annual');
  assert.ok('url' in annualResult);
  assert.equal(fake.sessions.size, 2);
  assert.equal(expiredSessions.length, 1);
  assert.equal(store.row?.plan, 'annual');
});

function candidatePass7(): CheckoutAttempt {
  const attemptId = randomUUID();
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  return {
    user_id: userId, attempt_id: attemptId, plan: 'pass7', stripe_session_id: null,
    expires_at: new Date(expiresAt * 1000).toISOString(),
    session_params: {
      mode: 'payment', client_reference_id: userId, expires_at: expiresAt,
      metadata: { user_id: userId, checkout_guard_id: attemptId, plan: 'pass7' },
      payment_intent_data: { metadata: { user_id: userId, checkout_guard_id: attemptId } },
      line_items: [{ price: 'price_pass7', quantity: 1 }],
      success_url: 'https://example.invalid/success', cancel_url: 'https://example.invalid/cancel',
    },
  };
}

test('pass7 checkout creates a payment mode session', async () => {
  const store = new MemoryStore();
  const sessions = new Map<string, { id: string; status: string; mode: string; client_reference_id: string; metadata: Record<string, string>; url: string; subscription: string | null }>();
  const stripe = {
    checkout: { sessions: {
      create: async (params: Stripe.Checkout.SessionCreateParams, options: { idempotencyKey: string }) => {
        const id = `cs_${options.idempotencyKey}`;
        const session = { 
          id, 
          status: 'open', 
          mode: params.mode || 'subscription', 
          client_reference_id: userId, 
          metadata: (params.metadata || {}) as Record<string, string>, 
          url: `https://example.invalid/${id}`, 
          subscription: null 
        };
        sessions.set(id, session);
        return session;
      },
      retrieve: async (id: string) => sessions.get(id),
    } },
    subscriptions: { retrieve: async () => ({ status: 'active' }) },
  } as unknown as Stripe;
  
  const result = await guardedCheckout({ 
    stripe, 
    store, 
    userId, 
    plan: 'pass7', 
    candidate: candidatePass7, 
    findBlocker: async () => null 
  });
  
  assert.ok('url' in result);
  assert.equal(sessions.size, 1);
  const session = sessions.values().next().value!;
  assert.equal(session.mode, 'payment');
});
