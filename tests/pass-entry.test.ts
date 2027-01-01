import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { proxy } from '../proxy'

test('a guest can reach pass checkout when enabled; otherwise preserve plan and attribution', async () => {
  const original = process.env
  try {
    process.env = {...original, VERCEL_ENV: 'production', NEXT_PUBLIC_GUEST_PASS: 'on'}
    const req = new NextRequest('https://textwingman.app/pricing?plan=pass7&start=1&utm_source=youtube')
    assert.equal((await proxy(req)).headers.get('x-middleware-next'), '1')
    process.env.NEXT_PUBLIC_GUEST_PASS = 'off'
    const login = new URL((await proxy(req)).headers.get('location')!)
    assert.equal(login.pathname, '/login')
    assert.equal(login.searchParams.get('redirect'), '/pricing?plan=pass7&start=1&utm_source=youtube')
  } finally { process.env = original }
})
