import { getRequestIdentity } from '@/lib/request-identity';
import { analyticsPage, analyticsReferrer, analyticsToken, sanitizeAnalyticsProps, sanitizeAttribution, sanitizeFirstTouch } from '@/lib/analytics-privacy';

type Primitive = string | number | boolean | null;

type ClientAnalyticsInput = {
  visitorId?: unknown;
  sessionId?: unknown;
  page?: unknown;
  referrer?: unknown;
  attribution?: unknown;
  utm?: unknown;
  firstTouch?: unknown;
};

export type RequestAnalytics = ReturnType<typeof buildRequestAnalytics>;

function readClientAnalytics(value: unknown): ClientAnalyticsInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as ClientAnalyticsInput;
}

/**
 * Build trusted request identity plus sanitized client attribution. Client IDs
 * are useful for measurement but never participate in authorization or limits.
 */
export function buildRequestAnalytics(request: Request, input: unknown, outcome: string, props: Record<string, Primitive> = {}) {
  const client = readClientAnalytics(input);
  const attribution = sanitizeAttribution(client.attribution ?? client.utm);
  const firstTouch = sanitizeFirstTouch(client.firstTouch);
  const visitorId = analyticsToken(client.visitorId);
  const sessionId = analyticsToken(client.sessionId);
  // The body is user-controlled. Keep it out of the trusted fingerprint used
  // by rate limits; it is only a measurement key.
  const identity = getRequestIdentity(request);
  const measurementVisitorId = visitorId || analyticsToken(identity.visitorId);
  const measurementSessionId = sessionId || analyticsToken(identity.sessionId);

  return {
    identity,
    metadata: {
      outcome: outcome.slice(0, 64),
      page: client.page ? analyticsPage(client.page) : '/app',
      referrer: analyticsReferrer(client.referrer),
      ...(measurementVisitorId ? { visitor_id: measurementVisitorId } : {}),
      ...(measurementSessionId ? { session_id: measurementSessionId } : {}),
      ...(Object.keys(attribution).length ? { utm: attribution } : {}),
      ...(firstTouch ? { first_touch: firstTouch } : {}),
      ...(attribution.video_id ? { video_id: attribution.video_id } : {}),
      props: sanitizeAnalyticsProps({ ...props, ...(attribution.video_id ? { video_id: attribution.video_id } : {}) }),
    },
  };
}
