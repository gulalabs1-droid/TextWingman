import type { Primitive } from '@/lib/analytics-events';

export const ATTRIBUTION_KEYS = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
  'video_id', 'creator_id', 'src', 'via', 'culture_origin',
] as const;

export const ATTRIBUTION_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

export function isRecentAttribution(value: unknown, now = Date.now()): boolean {
  if (typeof value !== 'string') return false;
  const observed = Date.parse(value);
  return Number.isFinite(observed) && observed <= now + 60_000 && now - observed <= ATTRIBUTION_RETENTION_MS;
}

const TOKEN_PROPS = new Set([
  ...ATTRIBUTION_KEYS, 'source', 'platform', 'channel', 'from', 'via', 'mode',
  'context', 'tone', 'method', 'plan', 'stage', 'trigger', 'how', 'tweak',
  'outcome', 'case_id', 'choice', 'example_id', 'generation_id', 'reply_id',
  'guide_slug', 'handoff', 'engine', 'start', 'referrerplatform', 'reason',
]);
const NUMBER_PROPS = new Set(['length', 'count', 'size', 'textlength', 'reply_count', 'hours_since_copy']);
const BOOLEAN_PROPS = new Set(['static', 'trial', 'confirmed', 'signed_in', 'has_reset_time', 'self_reported']);
const SAFE_REASONS = new Set([
  'too_large', 'network_or_reader_error', 'network_error', 'missing_url',
  'not_allowed', 'no_speech', 'audio_capture', 'service_not_allowed',
]);

/** Campaign dimensions are identifiers, never arbitrary user-supplied prose. */
export function analyticsToken(value: unknown, max = 128): string | null {
  if (typeof value !== 'string') return null;
  const token = value.trim();
  if (!token || token.length > max || !/^[a-z0-9_.:~-]+$/i.test(token)) return null;
  if (/^\d{9,15}$/.test(token)) return null;
  return token;
}

export function sanitizeAttribution(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const output: Record<string, string> = {};
  for (const key of ATTRIBUTION_KEYS) {
    const token = analyticsToken((value as Record<string, unknown>)[key]);
    if (token && (key !== 'culture_origin' || /^(court(?:_case-\d{2})?|dont_send_[a-z0-9-]+|after_dark_[a-z0-9-]+)$/.test(token))) output[key] = token;
  }
  return output;
}

/** Share slugs encode conversations, so never retain them in analytics. */
export function analyticsPage(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';
  const path = value.split(/[?#]/, 1)[0];
  if (/^\/share(?:\/|$)/i.test(path)) return '/share/[slug]';
  if (/^\/admin\/users\//i.test(path)) return '/admin/users/[id]';
  if (/^\/creator\//i.test(path)) return '/creator/[slug]';
  if (path.length > 160 || !/^\/[a-z0-9/_-]*$/i.test(path)) return '/other';
  return path || '/';
}

/** Referrers only need an origin for attribution; paths and queries may contain text. */
export function analyticsReferrer(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function sanitizeFirstTouch(value: unknown): Record<string, string> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  const observedAt = typeof input.observed_at === 'string' && Number.isFinite(Date.parse(input.observed_at))
    ? new Date(input.observed_at).toISOString()
    : null;
  if (!observedAt) return null;
  const referrer = analyticsReferrer(input.referrer);
  return {
    ...sanitizeAttribution(input),
    landing_page: analyticsPage(input.landing_page),
    observed_at: observedAt,
    ...(referrer ? { referrer } : {}),
  };
}

export function sanitizeAnalyticsProps(value: unknown): Record<string, Primitive> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const output: Record<string, Primitive> = {};
  for (const [rawKey, raw] of Object.entries(value as Record<string, unknown>).slice(0, 60)) {
    const key = rawKey.toLowerCase();
    if (TOKEN_PROPS.has(key)) {
      const token = analyticsToken(raw);
      if (token && (key !== 'reason' || SAFE_REASONS.has(token))) output[key] = token;
    } else if (NUMBER_PROPS.has(key) && typeof raw === 'number' && Number.isFinite(raw)) {
      output[key] = Math.max(0, Math.min(raw, 100_000_000));
    } else if (BOOLEAN_PROPS.has(key) && typeof raw === 'boolean') {
      output[key] = raw;
    }
  }
  return output;
}

/** Drop sensitive share-page URLs before third-party performance or analytics SDKs send them. */
export function safeExternalAnalyticsUrl(value: string): string | null {
  try {
    const url = new URL(value, 'https://textwingman.app');
    if (!['http:', 'https:'].includes(url.protocol) || /^\/share(?:\/|$)/i.test(url.pathname)) return null;
    url.pathname = analyticsPage(url.pathname);
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
}
