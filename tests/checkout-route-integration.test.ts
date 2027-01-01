import assert from 'node:assert/strict';
import { seal, previewCookie } from '../lib/preview-envelope';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { test } from 'node:test';

const userId = '00000000-0000-0000-0000-000000000001';
const user = { email_confirmed_at: new Date().toISOString(), id: userId, email: 'checkout-qa@example.invalid', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} };

function cookie() {
  const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const expires = Math.floor(Date.now() / 1000) + 3600;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: userId, exp: expires, role: 'authenticated' })}.mock`;
  return `sb-127-auth-token=base64-${b64({ access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: expires, refresh_token: 'mock-refresh', user })}`;
}

test('checkout is protected and chat deletion stays scoped to the signed-in user', { timeout: 60000 }, async () => {
  type Row = { user_id: string; attempt_id: string; stripe_session_id: string | null; [key: string]: unknown };
  type Session = { id: string; object: string; mode: string; status: string; url: string; client_reference_id: string; metadata: Record<string, string>; subscription: string | null };
  let guard: Row | null = null;
  let subscriptionStatus: 'active' | 'canceled' | null = null;
  let failGuard = false;
  let testingPass = false;
  let failSave = true;
  const charge = { paid:true, captured:true, amount_captured:399, amount_refunded:0, disputed:false, created:Math.floor(Date.now()/1000) };
  const intent = { id:'pi_guest', status:'succeeded', latest_charge:charge, metadata:{pass_owner:''} };
  const guest = {id:'cs_guest', url:'https://checkout.stripe.com/example', livemode:true,
    mode:'payment', status:'open', payment_status:'unpaid', amount_total:399, currency:'usd',
    client_reference_id:null, metadata:{product:'weekend', flow:'guest-v1'}, customer_details:{email:user.email},
    line_items:{has_more:false,data:[{price:{id:'price_1UlxEsHpik4qZqqS6Bzowc9Z'},quantity:1}]},payment_intent:intent};
  const guestPass7 = {id:'cs_guest_pass7', url:'https://checkout.stripe.com/pass7-guest', livemode:true,
    mode:'payment', status:'open', payment_status:'unpaid', amount_total:499, currency:'usd',
    client_reference_id:null, metadata:{product:'pass7', flow:'guest-v1'}, customer_details:{email:user.email},
    line_items:{has_more:false,data:[{price:{id:'price_1Uqv8BHpik4qZqqSCwUZwXHt'},quantity:1}]},
    payment_intent:{...intent,id:'pi_guest7',metadata:{pass_owner:''},latest_charge:{...charge,amount_captured:499}}};
  const seven = {...guest,id:'cs_seven',amount_total:499,expires_at:charge.created+3600,client_reference_id:userId,
    metadata:{product:'pass7',user_id:userId},payment_intent:{...intent,latest_charge:{...charge,amount_captured:499}},
    line_items:{has_more:false,data:[{price:{id:'price_1Uqv8BHpik4qZqqSCwUZwXHt'},quantity:1}]}};
  const sessions = new Map<string, Session>();
  const requests = new Map<string, string>();
  const threads = new Map([['mine', userId], ['theirs', '00000000-0000-0000-0000-000000000002']]);
  const send = (res: ServerResponse, status: number, body: unknown, extra: Record<string, string> = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', ...extra });
    res.end(body === null ? '' : JSON.stringify(body));
  };
  const readBody = async (req: IncomingMessage) => { let raw = ''; for await (const chunk of req) raw += chunk; return raw; };
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (testingPass) {
        if (url.pathname === '/stripe/v1/checkout/sessions/cs_seven') return send(res,200,seven);
        if (url.pathname === '/stripe/v1/checkout/sessions/cs_guest_pass7') return send(res,200,guestPass7);
        if (url.pathname === '/stripe/v1/checkout/sessions' && req.method === 'POST') {
          const fields = new URLSearchParams(await readBody(req));
          if (fields.get('metadata[product]')==='pass7' && fields.get('mode')==='payment' &&
            fields.get('client_reference_id')===userId && fields.get('metadata[user_id]')===userId &&
            fields.get('line_items[0][price]')===seven.line_items.data[0].price.id) return send(res,200,seven);
          if (fields.get('mode') !== 'payment' || fields.get('metadata[flow]') !== 'guest-v1' ||
              fields.get('payment_method_types[0]') !== 'card' ||
              !fields.get('success_url')?.endsWith('/pricing?pass=claim')) return send(res,400,{});
          // Guest pass7 checkout
          if (fields.get('metadata[product]') === 'pass7' && fields.get('line_items[0][price]') === guestPass7.line_items.data[0].price.id) return send(res,200,guestPass7);
          // Guest weekend checkout
          if (fields.get('line_items[0][price]') !== guest.line_items.data[0].price.id) return send(res,400,{});
          return send(res,200,guest);
        }
        if (url.pathname === '/stripe/v1/checkout/sessions' && url.searchParams.get('customer_details[email]') === user.email)
          return send(res,200,{object:'list',data:[guestPass7,guest].filter(s=>s.status==='complete'),has_more:false});
        if (url.pathname === '/stripe/v1/payment_intents/pi_guest7') {
          guestPass7.payment_intent.metadata.pass_owner = new URLSearchParams(await readBody(req)).get('metadata[pass_owner]') || '';
          return send(res,200,guestPass7.payment_intent);
        }
        if (url.pathname === '/stripe/v1/checkout/sessions/cs_guest') return send(res,200,guest);
        if (url.pathname === '/stripe/v1/payment_intents/pi_guest') {
          intent.metadata.pass_owner = new URLSearchParams(await readBody(req)).get('metadata[pass_owner]') || '';
          return send(res,200,intent);
        }
        if (url.pathname === '/auth/v1/admin/users/'+userId) {
          if (failSave) return send(res,400,{message:'temporary failure'});
          user.app_metadata = JSON.parse(await readBody(req)).app_metadata;
          return send(res,200,user);
        }
        if (['/rest/v1/profiles','/rest/v1/entitlements','/rest/v1/subscriptions'].includes(url.pathname)) return send(res,200,null);
      }
      if (url.pathname === '/auth/v1/user') return send(res, 200, user);
      if (url.pathname === '/rest/v1/usage_logs' && req.method === 'GET') return send(res,200,[]);
      if (url.pathname === '/rest/v1/rpc/take_security_rate_limit') return send(res, 200, [{ allowed: true, retry_after_seconds: 600 }]);
      if (url.pathname === '/rest/v1/subscriptions') return send(res, 200, []);
      if (url.pathname === '/rest/v1/saved_threads' && req.method === 'DELETE') {
        const owner = url.searchParams.get('user_id')?.replace(/^eq\./, '');
        const id = url.searchParams.get('id')?.replace(/^eq\./, '');
        for (const [threadId, threadOwner] of threads) {
          if (threadOwner === owner && (!id || id === threadId)) threads.delete(threadId);
        }
        return send(res, 204, null);
      }
      if (url.pathname === '/rest/v1/checkout_guards') {
        if (failGuard) return send(res, 500, { code: 'test_failure', message: 'Unavailable' });
        if (req.method === 'POST') {
          const value = JSON.parse(await readBody(req)) as Row;
          if (guard) return send(res, 409, { code: '23505', message: 'Duplicate key' });
          guard = value;
          return send(res, 201, null);
        }
        if (req.method === 'GET') return guard ? send(res, 200, guard) : send(res, 406, { code: 'PGRST116' });
        if (req.method === 'PATCH') {
          const value = JSON.parse(await readBody(req)) as Partial<Row>;
          const expectedAttempt = url.searchParams.get('attempt_id')?.replace(/^eq\./, '');
          if (!guard || guard.attempt_id !== expectedAttempt) return send(res, 200, []);
          guard = { ...guard, ...value };
          return send(res, 200, [{ attempt_id: guard.attempt_id }]);
        }
      }
      if (url.pathname === '/stripe/v1/subscriptions/search') {
        const data = subscriptionStatus ? [{ id: 'sub_local', object: 'subscription', status: subscriptionStatus, metadata: { user_id: userId }, items: { data: [{ price: { id: 'price_monthly' } }] } }] : [];
        return send(res, 200, { object: 'search_result', data, has_more: false, next_page: null, url: '/v1/subscriptions/search' });
      }
      if (url.pathname === '/stripe/v1/customers') return send(res, 200, { object: 'list', data: [], has_more: false, url: '/v1/customers' });
      if (url.pathname === '/stripe/v1/checkout/sessions' && req.method === 'GET') return send(res, 200, { object: 'list', data: [...sessions.values()], has_more: false, url: '/v1/checkout/sessions' });
      if (url.pathname === '/stripe/v1/checkout/sessions' && req.method === 'POST') {
        const body = await readBody(req);
        const idempotencyKey = String(req.headers['idempotency-key'] || '');
        if (!idempotencyKey.startsWith('text-wingman-checkout-')) return send(res, 400, { error: { type: 'invalid_request_error', message: 'Missing test idempotency key' } });
        const existing = requests.get(idempotencyKey);
        if (existing && existing !== body) return send(res, 400, { error: { type: 'idempotency_error', message: 'Parameters changed' } });
        requests.set(idempotencyKey, body);
        const id = `cs_test_${idempotencyKey.slice(-36)}`;
        if (!sessions.has(id)) {
          const data = new URLSearchParams(body);
          if (data.get('client_reference_id') !== userId || data.has('subscription_data[trial_period_days]')) return send(res, 400, { error: { type: 'invalid_request_error', message: 'Invalid test request' } });
          sessions.set(id, { id, object: 'checkout.session', mode: 'subscription', status: 'open', url: `https://checkout.stripe.com/c/pay/${id}`, client_reference_id: userId, metadata: { user_id: userId, checkout_guard_id: data.get('metadata[checkout_guard_id]') || '' }, subscription: null });
        }
        return send(res, 200, sessions.get(id), { 'request-id': 'req_local_checkout' });
      }
      if (url.pathname.startsWith('/stripe/v1/checkout/sessions/') && req.method === 'GET') {
        const session = sessions.get(url.pathname.split('/').pop() || '');
        return session ? send(res, 200, session, { 'request-id': 'req_local_session' }) : send(res, 404, { error: { type: 'invalid_request_error', message: 'Missing session' } });
      }
      if (url.pathname === '/stripe/v1/subscriptions/sub_local') return send(res, 200, { id: 'sub_local', object: 'subscription', status: subscriptionStatus, metadata: { user_id: userId }, items: { data: [{ price: { id: 'price_monthly' } }] } });
      return send(res, 404, { error: 'Unexpected local test request' });
    } catch {
      return send(res, 500, { error: 'Local test server failed' });
    }
  });

  let app: ChildProcess | undefined;
  let output = '';
  try {
    await new Promise<void>(resolveListen => server.listen(0, '127.0.0.1', resolveListen));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('No local test port');
    const probe = createServer();
    await new Promise<void>(resolveListen => probe.listen(0, '127.0.0.1', resolveListen));
    const appAddress = probe.address();
    if (!appAddress || typeof appAddress === 'string') throw new Error('No local app port');
    const appPort = appAddress.port;
    await new Promise<void>((resolveClose, reject) => probe.close(error => error ? reject(error) : resolveClose()));
    app = spawn('./node_modules/.bin/next', ['dev', '--hostname', '127.0.0.1', '--port', String(appPort)], {
      cwd: process.cwd(),
      env: { ...process.env, NODE_OPTIONS: `--require ${JSON.stringify(resolve('tests/fixtures/stripe-local-only.cjs'))}`, CHECKOUT_TEST_PORT: String(address.port), NODE_ENV: 'development', VERCEL_ENV:'production', NEXT_PUBLIC_GUEST_PASS:'on', NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${address.port}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'test-anon', SUPABASE_SERVICE_ROLE_KEY: 'test-service', STRIPE_SECRET_KEY: 'sk_test_local_only', STRIPE_PRICE_ID_MONTHLY: 'price_monthly', STRIPE_PRICE_ID_ANNUAL: 'price_annual', NEXT_PUBLIC_APP_URL: 'https://example.invalid', OPENAI_API_KEY: 'test-openai' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    app.stdout?.on('data', chunk => { output = (output + chunk.toString()).slice(-8000); });
    app.stderr?.on('data', chunk => { output = (output + chunk.toString()).slice(-8000); });
    for (let i = 0; i < 100 && !/Ready in/.test(output); i++) {
      if (app.exitCode !== null) throw new Error('Local app exited before it was ready');
      await new Promise(resolveWait => setTimeout(resolveWait, 300));
    }
    if (!/Ready in/.test(output)) throw new Error('Local app did not start');
    const checkout = (body: object, signedIn = true) => fetch(`http://127.0.0.1:${appPort}/api/checkout`, { method: 'POST', headers: { 'content-type': 'application/json', ...(signedIn ? { cookie: cookie() } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    assert.equal((await checkout({ plan: 'monthly' }, false)).status, 401);
    assert.equal((await checkout({ plan: 'monthly', trial: true })).status, 409);
    const deleteThreads = (query: string, signedIn = true) => fetch(`http://127.0.0.1:${appPort}/api/threads${query}`, { method: 'DELETE', headers: signedIn ? { cookie: cookie() } : {}, signal: AbortSignal.timeout(15000) });
    assert.equal((await deleteThreads('?all=1', false)).status, 401);
    assert.equal((await deleteThreads('?id=theirs')).status, 200);
    assert.equal(threads.has('theirs'), true);
    assert.equal((await deleteThreads('?all=1')).status, 200);
    assert.equal(threads.has('mine'), false);
    assert.equal(threads.has('theirs'), true);
    const concurrent = await Promise.all(Array.from({ length: 8 }, () => checkout({ plan: 'monthly' })));
    assert.ok(concurrent.every(response => response.status === 200), `Concurrent checkout responses: ${concurrent.map(response => response.status).join(', ')}`);
    const urls = await Promise.all(concurrent.map(async response => (await response.json()).url));
    assert.ok(urls.every(url => url === urls[0]));
    assert.equal(sessions.size, 1);
    assert.equal((await checkout({ plan: 'annual' })).status, 409);

    const firstSession = sessions.values().next().value!;
    firstSession.status = 'complete';
    firstSession.subscription = 'sub_local';
    subscriptionStatus = 'active';
    assert.equal((await checkout({ plan: 'monthly' })).status, 409);
    subscriptionStatus = 'canceled';
    assert.equal((await checkout({ plan: 'annual' })).status, 200);
    assert.equal(sessions.size, 2);
    testingPass = true;
    const drafts = (['softer','shorter','spicier'] as const).map(tone=>({tone,text: 'original '+tone}));
    const sealed = seal({drafts,owner:null,id:'test',count:1,until:Date.now()+60000},'test-service');
    const unlock = (alternate=false) => fetch('http://127.0.0.1:'+appPort+'/api/pass/replies',{
      method:'POST',headers:{cookie:cookie()+'; '+previewCookie+'='+sealed,...(alternate?{'x-preview-alternative':'test'}:{})}});
    assert.equal((await unlock()).status,403);
    assert.deepEqual(await (await unlock(true)).json(),{alternative:drafts[1]});
    const attempt = {plan:'weekend',attempt:'51cd203f-3359-4006-a52b-dce57c70dd39'};
    const claim = () => fetch('http://127.0.0.1:'+appPort+'/api/pass/claim',{method:'POST',headers:{cookie:cookie()}});
    const usage = async () => (await fetch('http://127.0.0.1:'+appPort+'/api/usage',{headers:{cookie:cookie()}})).json();
    // Guest pass7 checkout (the new flow) works without authentication
    const guestPass7Attempt = {plan:'pass7',attempt:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'};
    const guestPass7Result = await checkout(guestPass7Attempt, false);
    assert.equal(guestPass7Result.status, 200, 'Guest pass7 checkout should work');
    assert.equal((await guestPass7Result.json()).url, guestPass7.url, 'Guest pass7 should return Stripe checkout URL');
    guestPass7.status='complete';
    assert.equal((await claim()).status,404);
    guestPass7.payment_status='paid';
    guestPass7.customer_details.email='wrong@example.invalid';
    assert.equal((await claim()).status,404);
    assert.equal(guestPass7.payment_intent.metadata.pass_owner,'');
    guestPass7.customer_details.email=user.email;
    assert.equal((await claim()).status,503);
    assert.equal(guestPass7.payment_intent.metadata.pass_owner,userId);
    failSave=false;
    assert.equal((await claim()).status,200);
    assert.equal((await usage()).isPro,true);
    assert.equal((await usage()).passExpires,new Date((charge.created+604800)*1000).toISOString());
    assert.deepEqual(await (await unlock()).json(),{replies:drafts});
    guestPass7.payment_intent.latest_charge.amount_refunded=499;
    assert.equal((await unlock()).status,403);
    assert.equal((await claim()).status,404);
    user.app_metadata={};
    failSave=true;
    // Guest weekend checkout still works
    assert.equal((await (await checkout(attempt,false)).json()).url,guest.url);
    assert.equal((await claim()).status,404);
    guest.status='complete';
    guest.payment_status='paid';
    assert.equal((await (await checkout(attempt,false)).json()).url,'/pricing?pass=claim');
    guest.customer_details.email='other@example.invalid';
    assert.equal((await claim()).status,404);
    guest.customer_details.email=user.email;
    assert.equal((await claim()).status,503);
    assert.equal(intent.metadata.pass_owner,userId);
    failSave=false;
    assert.equal((await claim()).status,200);
    assert.equal((await claim()).status,200);
    const access = await usage();
    assert.equal(access.isPro,true);
    assert.deepEqual(await (await unlock()).json(),{replies:drafts});
    assert.equal(access.passExpires,new Date((charge.created+259200)*1000).toISOString());
    charge.amount_refunded=399;
    assert.equal((await unlock()).status,403);
    assert.equal((await claim()).status,404);
    user.app_metadata={};
    for (const session of sessions.values()) session.status='expired';
    const purchase=await checkout({plan:'pass7'});
    assert.equal(purchase.status,200,await purchase.clone().text());
    assert.equal((await purchase.json()).url,seven.url);
    assert.equal((await usage()).isPro,false);
    assert.equal((await unlock()).status,403);
    seven.status='complete';
    assert.equal((await unlock()).status,403);
    seven.payment_status='paid';
    seven.metadata.user_id='someone-else';
    assert.equal((await unlock()).status,403);
    seven.metadata.user_id=userId;
    seven.livemode=false;
    assert.equal((await unlock()).status,403);
    seven.livemode=true;
    seven.amount_total=399;
    assert.equal((await unlock()).status,403);
    seven.amount_total=499;
    assert.equal((await usage()).isPro,true);
    const end=new Date((charge.created+604800)*1000).toISOString();
    assert.equal((await usage()).passExpires,end);
    assert.equal((await usage()).passExpires,end);
    assert.deepEqual(await (await unlock()).json(),{replies:drafts});
    assert.equal((await checkout({plan:'pass7'})).status,409);
    seven.payment_intent.latest_charge.disputed=true;
    assert.equal((await unlock()).status,403);
    seven.payment_intent.latest_charge.disputed=false;
    seven.payment_intent.latest_charge.created-=604801;
    assert.equal((await usage()).isPro,false);
    seven.payment_intent.latest_charge.created+=604801;
    seven.payment_intent.latest_charge.amount_refunded=499;
    assert.equal((await unlock()).status,403);
    user.app_metadata={};
    testingPass=false;
    failGuard = true;
    assert.equal((await checkout({ plan: 'monthly' })).status, 500);
    assert.equal(sessions.size, 2);
  } catch (error) {
    throw new Error(`${error instanceof Error ? error.message : 'Integration test failed'}\n${output.replace(/(?:sk|rk)_(?:test|live)_[A-Za-z0-9_]+/g, '[redacted]')}`);
  } finally {
    if (app) app.kill('SIGTERM');
    await new Promise<void>(resolveClose => { server.close(() => resolveClose()); server.closeAllConnections(); });
  }
});
