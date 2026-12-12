// Thin client wrapper around Vercel Analytics plus first-party funnel events.
// Tracking is deliberately fire-and-forget so it can never block the product.

import { track as vercelTrack } from '@vercel/analytics';
import { normalizeEventName, type Primitive } from '@/lib/analytics-events';
import {
  ATTRIBUTION_KEYS,
  analyticsPage,
  analyticsReferrer,
  isRecentAttribution,
  sanitizeAnalyticsProps,
  sanitizeAttribution,
  sanitizeFirstTouch,
} from '@/lib/analytics-privacy';

export type Props = Record<string, Primitive | undefined>;

const UTM_KEYS = ATTRIBUTION_KEYS;

const STORAGE_KEY = 'tw_attribution';
const FIRST_TOUCH_STORAGE_KEY = 'tw_first_touch';
const VISITOR_STORAGE_KEY = 'tw_visitor_id';
const SESSION_STORAGE_KEY = 'tw_session_id';
const VISITOR_COOKIE = 'tw_vid';
const BEACON_EVENTS = new Set([
  'page_view',
  'landing_view',
  'composer_start',
  'composer_submit',
  'reply_success',
  'reply_selected',
  'reply_copy',
  'reply_sent',
  'reply_edited',
  'reply_outcome_recorded',
  'style_signal_recorded',
  'signup_start',
  'signup_cta_click',
  'signup_complete',
  'pricing_view',
  'checkout_view',
  'checkout_start',
  'upgrade_click',
  'checkout_complete',
  'checkout_error',
  'guide_cta_click',
  'return_visit',
  'free_limit_reached',
  'screenshot_selected',
]);

let memoryVisitorId: string | null = null;
let memorySessionId: string | null = null;
let memoryAttribution: Props = {};
let memoryFirstTouch: Record<string, string> | null = null;

export function mergeAttribution(existing: Props, captured: Props): Props {
  // A new campaign must not inherit a previous video's ID or CTA attribution.
  const base = captured.utm_source || captured.src ? {} : existing;
  const now = new Date().toISOString();
  return { ...base, ...captured, first_seen: existing.first_seen || now, last_seen: now };
}

function makeId(prefix: string): string {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
      return `${prefix}_${crypto.randomUUID()}`;
    }
  } catch {
    // Fall through to a compatible ID for older browsers/private contexts.
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

function setVisitorCookie(visitorId: string) {
  try {
    document.cookie = `${VISITOR_COOKIE}=${encodeURIComponent(visitorId)}; Max-Age=31536000; Path=/; SameSite=Lax`;
  } catch {
    // Cookies can be unavailable in some privacy modes; localStorage is still useful.
  }
}

function setSessionCookie(sessionId: string) {
  try {
    // Short-lived fallback for API events that arrive without the client context.
    document.cookie = `tw_sid=${encodeURIComponent(sessionId)}; Max-Age=1800; Path=/; SameSite=Lax`;
  } catch {
    // Cookies can be unavailable in some privacy modes; sessionStorage remains useful.
  }
}

export function getClientIdentity() {
  if (typeof window === 'undefined') return { visitorId: null, sessionId: null };

  if (!memoryVisitorId) {
    try {
      memoryVisitorId = localStorage.getItem(VISITOR_STORAGE_KEY) || makeId('v');
      localStorage.setItem(VISITOR_STORAGE_KEY, memoryVisitorId);
    } catch {
      memoryVisitorId = makeId('v');
    }
  }
  setVisitorCookie(memoryVisitorId);

  if (!memorySessionId) {
    try {
      memorySessionId = sessionStorage.getItem(SESSION_STORAGE_KEY) || makeId('s');
      sessionStorage.setItem(SESSION_STORAGE_KEY, memorySessionId);
    } catch {
      memorySessionId = makeId('s');
    }
  }
  setSessionCookie(memorySessionId);

  return { visitorId: memoryVisitorId, sessionId: memorySessionId };
}

/** Capture attribution params from the current URL into localStorage. */
export function captureAttribution(): Props {
  if (typeof window === 'undefined') return {};
  try {
    const url = new URL(window.location.href);
    const params: Record<string, string> = {};
    for (const key of UTM_KEYS) {
      const value = url.searchParams.get(key);
      if (value) params[key] = value;
    }
    const captured = sanitizeAttribution(params);
    if (!readFirstTouch()) {
      memoryFirstTouch = sanitizeFirstTouch({
        ...captured,
        landing_page: url.pathname,
        referrer: document.referrer,
        observed_at: new Date().toISOString(),
      });
      try { localStorage.setItem(FIRST_TOUCH_STORAGE_KEY, JSON.stringify(memoryFirstTouch)); } catch {}
    }
    const existing = readAttribution();
    if (Object.keys(captured).length) {
      const merged = mergeAttribution(existing, captured);
      memoryAttribution = merged;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(merged)); } catch {}
      return merged;
    }
    return existing;
  } catch {
    return {};
  }
}

export function readAttribution(): Props {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const stored = raw ? JSON.parse(raw) : memoryAttribution;
    if (!isRecentAttribution(stored?.last_seen || stored?.first_seen)) {
      localStorage.removeItem(STORAGE_KEY);
      memoryAttribution = {};
      return {};
    }
    const firstSeen = typeof stored?.first_seen === 'string' && Number.isFinite(Date.parse(stored.first_seen))
      ? stored.first_seen : undefined;
    const lastSeen = typeof stored?.last_seen === 'string' ? stored.last_seen : firstSeen;
    return { ...sanitizeAttribution(stored), ...(firstSeen ? { first_seen: firstSeen } : {}), ...(lastSeen ? { last_seen: lastSeen } : {}) };
  } catch {
    return memoryAttribution;
  }
}

/** First touch is first observed after this feature ships, not reconstructed history. */
export function readFirstTouch(): Record<string, string> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(FIRST_TOUCH_STORAGE_KEY);
    const firstTouch = raw ? sanitizeFirstTouch(JSON.parse(raw)) : memoryFirstTouch;
    if (!firstTouch || !isRecentAttribution(firstTouch.observed_at)) {
      localStorage.removeItem(FIRST_TOUCH_STORAGE_KEY);
      memoryFirstTouch = null;
      return null;
    }
    return firstTouch;
  } catch {
    return memoryFirstTouch;
  }
}

/** A returning browser is observed once per new tab session, when storage is available. */
export function trackReturnVisit(): void {
  if (typeof window === 'undefined') return;
  try {
    if (sessionStorage.getItem('tw_return_checked')) return;
    sessionStorage.setItem('tw_return_checked', '1');
    if (localStorage.getItem(VISITOR_STORAGE_KEY)) track('return_visit', { from: 'new_browser_session' });
  } catch {
    // Do not guess when storage is unavailable.
  }
}

export type AnalyticsContext = {
  visitorId: string | null;
  sessionId: string | null;
  page: string;
  referrer: string | null;
  attribution: Props;
  firstTouch?: Record<string, string> | null;
};

/** Include first-party identity and attribution in server-side product calls. */
export function getAnalyticsContext(): AnalyticsContext {
  if (typeof window === 'undefined') {
    return { visitorId: null, sessionId: null, page: '/', referrer: null, attribution: {} };
  }
  const identity = getClientIdentity();
  return {
    visitorId: identity.visitorId,
    sessionId: identity.sessionId,
    page: analyticsPage(window.location.pathname),
    referrer: analyticsReferrer(document.referrer),
    attribution: captureAttribution(),
    firstTouch: readFirstTouch(),
  };
}

/** Persist a canonical event to the first-party analytics endpoint. */
export function persistAnalyticsEvent(event: string, props: Props = {}) {
  if (typeof window === 'undefined') return;
  try {
    const attribution = captureAttribution();
    const identity = getClientIdentity();
    const payload = sanitizeAnalyticsProps({ ...attribution, ...props });
    const body = JSON.stringify({
      event,
      originalEvent: event,
      page: analyticsPage(window.location.pathname),
      referrer: analyticsReferrer(document.referrer),
      screen: `${window.screen.width}x${window.screen.height}`,
      firstTouch: readFirstTouch(),
      utm: Object.fromEntries(
        UTM_KEYS.filter((key) => typeof attribution[key] === 'string').map((key) => [key, attribution[key]]),
      ),
      props: payload,
      visitorId: identity.visitorId,
      sessionId: identity.sessionId,
    });

    const canonicalEvent = normalizeEventName(event);
    const beaconBody = new Blob([body], { type: 'application/json' });
    if (BEACON_EVENTS.has(canonicalEvent) && typeof navigator.sendBeacon === 'function') {
      try {
        if (navigator.sendBeacon('/api/track', beaconBody)) return;
      } catch {
        // Fall through to fetch when the browser refuses the beacon payload.
      }
    }

    void fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Tracking must never break UX.
  }
}

/** Track a named event in both Vercel Analytics and the first-party funnel. */
export function track(event: string, props: Props = {}) {
  const canonicalEvent = normalizeEventName(event);
  try {
    const attribution = readAttribution();
    const clean = sanitizeAnalyticsProps({ ...attribution, ...props });
    vercelTrack(canonicalEvent, clean);
  } catch {
    // Vercel tracking must never break UX or prevent first-party tracking.
  }
  persistAnalyticsEvent(event, props);
}
