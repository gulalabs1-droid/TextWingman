import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'
import { NextResponse } from 'next/server'

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === '/pricing') {
    const params = request.nextUrl.searchParams
    // Cookie presence only skips the shortcut; checkout still validates the user.
    const guestPass = process.env.VERCEL_ENV === 'production' && process.env.NEXT_PUBLIC_GUEST_PASS === 'on'
    if (!guestPass && request.method === 'GET' && params.get('plan') === 'pass7' && params.get('start') === '1'
        && !params.has('pass') && !request.cookies.getAll().some(c => /^sb-.+-auth-token(\.\d+)?$/.test(c.name))) {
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
