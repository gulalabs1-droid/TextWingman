import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { isAllowedEventName, normalizeClientEventName } from '@/lib/analytics-events';
import { getRequestIdentity } from '@/lib/request-identity';
import { enforceSecurityRateLimit } from '@/lib/security-rate-limit';
import { analyticsPage, analyticsReferrer, analyticsToken, sanitizeAnalyticsProps, sanitizeAttribution, sanitizeFirstTouch } from '@/lib/analytics-privacy';

export const dynamic = 'force-dynamic';

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}
const clamp = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const input = body as Record<string, unknown>;
    const rawEvent = clamp(input.event, 64);
    if (rawEvent && !isAllowedEventName(rawEvent)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    const limited = await enforceSecurityRateLimit(request, 'analytics', 300, 60);
    if (limited) return limited;
    const event = rawEvent ? normalizeClientEventName(rawEvent) : 'page_view';
    const safePage = analyticsPage(input.page);
    const safeReferrer = analyticsReferrer(input.referrer);
    const screen = clamp(input.screen, 32);
    const safeScreen = screen && /^\d{2,5}x\d{2,5}$/.test(screen) ? screen : null;
    const visitorId = analyticsToken(input.visitorId);
    const sessionId = analyticsToken(input.sessionId);
    const creativeId = analyticsToken(input.creativeId);
    const safeUtm = sanitizeAttribution(input.utm);
    const firstTouch = sanitizeFirstTouch(input.firstTouch);

    const db = getSupabaseAdmin();
    if (!db) return NextResponse.json({ ok: false }, { status: 503 });

    const serverSupabase = await createServerClient();
    const { data: { user } } = await serverSupabase.auth.getUser();
    // Client visitor IDs are attribution hints, not trusted identity inputs.
    const identity = getRequestIdentity(request);

    const country = request.headers.get('x-vercel-ip-country') || null;
    const city = request.headers.get('x-vercel-ip-city') || null;
    const region = request.headers.get('x-vercel-ip-region') || null;
    const isMobile = /iPhone|iPad|iPod|Android|webOS|BlackBerry|Opera Mini|IEMobile/i.test(identity.userAgent);
    const isTablet = /iPad|Android(?!.*Mobile)/i.test(identity.userAgent);
    const device = isTablet ? 'tablet' : isMobile ? 'mobile' : 'desktop';

    let browser = 'other';
    if (/Chrome\//.test(identity.userAgent) && !/Edg\//.test(identity.userAgent)) browser = 'chrome';
    else if (/Safari\//.test(identity.userAgent) && !/Chrome\//.test(identity.userAgent)) browser = 'safari';
    else if (/Firefox\//.test(identity.userAgent)) browser = 'firefox';
    else if (/Edg\//.test(identity.userAgent)) browser = 'edge';

    let os = 'other';
    if (/iPhone|iPad|iPod/.test(identity.userAgent)) os = 'ios';
    else if (/Mac OS/.test(identity.userAgent)) os = 'macos';
    else if (/Android/.test(identity.userAgent)) os = 'android';
    else if (/Windows/.test(identity.userAgent)) os = 'windows';
    else if (/Linux/.test(identity.userAgent)) os = 'linux';

    const metadata = {
      page: safePage,
      referrer: safeReferrer,
      screen: safeScreen,
      device,
      browser,
      os,
      country,
      city,
      region,
      lang: identity.language.split(',')[0] || null,
      event,
      ...(rawEvent && rawEvent !== event ? { original_event: rawEvent } : {}),
      ...(visitorId || analyticsToken(identity.visitorId) ? { visitor_id: visitorId || analyticsToken(identity.visitorId) } : {}),
      ...(sessionId || analyticsToken(identity.sessionId) ? { session_id: sessionId || analyticsToken(identity.sessionId) } : {}),
      ...(creativeId ? { creative_id: creativeId } : {}),
      ...(Object.keys(safeUtm).length ? { utm: safeUtm } : {}),
      ...(firstTouch ? { first_touch: firstTouch } : {}),
      props: sanitizeAnalyticsProps(input.props),
    };

    const { error: insertError } = await db.from('usage_logs').insert({
      ip_address: identity.ip,
      user_id: user?.id || null,
      user_agent: identity.userAgent,
      action: event,
      fingerprint: identity.fingerprint,
      metadata,
    });

    if (insertError) {
      console.error('Track insert error:', insertError.message);
      return NextResponse.json({ ok: false }, { status: 503 });
    }

    return NextResponse.json({ ok: true, event });
  } catch (error) {
    console.error('Track error:', error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
