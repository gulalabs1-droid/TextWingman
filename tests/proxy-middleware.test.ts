import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

// Test the proxy logic in isolation
function simulateProxy(url: string, options: { hasAuthCookie?: boolean; guestPassOn?: boolean } = {}) {
  const request = new NextRequest(url, {
    method: 'GET',
    headers: new Headers(),
  });
  
  // Simulate cookie presence
  const hasAuthCookie = options.hasAuthCookie ?? false;
  const guestPassEnabled = options.guestPassOn ?? false;
  
  const pathname = new URL(url).pathname;
  const params = new URL(url).searchParams;
  
  if (pathname === '/pricing') {
    const guestPlan = params.get('plan');
    const isGuestCheckout = (guestPlan === 'pass7' || guestPlan === 'weekend') && params.get('start') === '1';
    
    // When guest checkout is enabled, let unauthenticated users through
    if (guestPassEnabled && isGuestCheckout && !hasAuthCookie) {
      return { action: 'next' };
    }
    
    // When guest checkout is off, redirect to login for pass7 auto-start
    if (params.get('plan') === 'pass7' && params.get('start') === '1'
        && !params.has('pass') && !hasAuthCookie) {
      return { action: 'redirect', destination: '/login' };
    }
    
    return { action: 'next' };
  }
  
  return { action: 'session' };
}

test('guest checkout disabled: /pricing?plan=pass7&start=1 redirects unauthenticated to login', () => {
  const result = simulateProxy('https://textwingman.app/pricing?plan=pass7&start=1', {
    hasAuthCookie: false,
    guestPassOn: false,
  });
  assert.equal(result.action, 'redirect');
  assert.equal(result.destination, '/login');
});

test('guest checkout disabled: /pricing?plan=pass7&start=1 passes through for authenticated users', () => {
  const result = simulateProxy('https://textwingman.app/pricing?plan=pass7&start=1', {
    hasAuthCookie: true,
    guestPassOn: false,
  });
  assert.equal(result.action, 'next');
});

test('guest checkout enabled: /pricing?plan=pass7&start=1 passes through for unauthenticated users', () => {
  const result = simulateProxy('https://textwingman.app/pricing?plan=pass7&start=1', {
    hasAuthCookie: false,
    guestPassOn: true,
  });
  assert.equal(result.action, 'next');
});

test('guest checkout enabled: /pricing?plan=weekend&start=1 passes through for unauthenticated users', () => {
  const result = simulateProxy('https://textwingman.app/pricing?plan=weekend&start=1', {
    hasAuthCookie: false,
    guestPassOn: true,
  });
  assert.equal(result.action, 'next');
});

test('guest checkout enabled: /pricing?plan=monthly passes through (not a guest plan)', () => {
  const result = simulateProxy('https://textwingman.app/pricing?plan=monthly&start=1', {
    hasAuthCookie: false,
    guestPassOn: true,
  });
  assert.equal(result.action, 'next');
});

test('guest checkout enabled: /pricing without start=1 passes through', () => {
  const result = simulateProxy('https://textwingman.app/pricing?plan=pass7', {
    hasAuthCookie: false,
    guestPassOn: true,
  });
  assert.equal(result.action, 'next');
});

test('guest checkout enabled: authenticated users also pass through', () => {
  const result = simulateProxy('https://textwingman.app/pricing?plan=pass7&start=1', {
    hasAuthCookie: true,
    guestPassOn: true,
  });
  assert.equal(result.action, 'next');
});
