import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { NextResponse } from 'next/server'

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === '/pricing') {
    const params = request.nextUrl.searchParams
    const guestPlan = params.get('plan')
    const isGuestCheckout = (guestPlan === 'pass7' || guestPlan === 'weekend') && params.get('start') === '1'
    const hasAuthCookie = request.cookies.getAll().some(c => /^sb-.+-auth-token(\.\d+)?$/.test(c.name))
    // When guest checkout is enabled, let unauthenticated users through to the pricing page
    // so the checkout API can create a guest Stripe session.
    if (process.env.NEXT_PUBLIC_GUEST_PASS === 'on' && isGuestCheckout && !hasAuthCookie) {
      return NextResponse.next()
    }
    // When guest checkout is off (or user is signed in), redirect to login for pass7 auto-start
    if (request.method === 'GET' && params.get('plan') === 'pass7' && params.get('start') === '1'
        && !params.has('pass') && !hasAuthCookie) {
      const login = new URL('/login', request.url)
      const back = new URLSearchParams({ plan: 'pass7', start: '1' })
      for (const key of ['promo','utm_source','utm_medium','utm_campaign','utm_content','utm_term','video_id','src']) {
        const value = params.get(key)
        if (value && value.length <= 128) back.set(key, value)
      }
      login.search = new URLSearchParams({ mode: 'signup', plan: 'pass7', redirect: '/pricing?' + back }).toString()
      return NextResponse.redirect(login, { headers: { 'Cache-Control': 'private, no-store' } })
    }
    return NextResponse.next()
  }
  return await updateSession(request)
}

export const config = {
  matcher: ['/pricing', '/dashboard/:path*', '/login', '/onboarding', '/admin/:path*', '/admin2/:path*', '/api/admin2/:path*', '/api/track', '/app/:path*'],
}
