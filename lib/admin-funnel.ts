import { isAdminEmail } from '@/lib/isAdmin';
import { readBatches } from '@/lib/read-batches';
import {
  isComposerAction,
  isLandingAction,
  isPageViewAction,
  isProductRequestAction,
  isProductSuccessAction,
  normalizeEventName,
} from '@/lib/analytics-events';

export type FunnelUsageRow = {
  id?: string | null;
  user_id?: string | null;
  ip_address?: string | null;
  fingerprint?: string | null;
  user_agent?: string | null;
  action?: string | null;
  created_at: string;
  metadata?: Record<string, unknown> | null;
};

type ProfileRow = { id: string; email?: string | null; created_at: string };
type SubscriptionRow = { user_id: string | null; status?: string | null };
type Metadata = {
  page?: string;
  referrer?: string;
  visitor_id?: string;
  session_id?: string;
  event?: string;
  internal?: boolean;
  utm?: Record<string, unknown>;
  props?: Record<string, unknown>;
};

const SUCCESS_ACTIONS = [
  'reply_success',
  'reply_generated',
  'reply_succeeded',
  'generate_reply',
  'decode',
  'generate_opener',
  'generate_revive',
  'strategy_chat',
];
const INTERNAL_ATTRIBUTION_SOURCES = new Set([
  'audit',
  'manual_audit',
  'ceo_test',
  'codex',
  'codex_qa',
  'internal',
  'internal_test',
  'qa',
  'test',
]);

function metadataOf(log: FunnelUsageRow): Metadata {
  return log.metadata && typeof log.metadata === 'object' ? (log.metadata as Metadata) : {};
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function pageOf(log: FunnelUsageRow): string {
  return text(metadataOf(log).page) || '/';
}

function sessionKey(log: FunnelUsageRow, resolvePerson: (log: FunnelUsageRow) => string = personKey): string {
  const metadata = metadataOf(log);
  return text(metadata.session_id) || resolvePerson(log);
}

/** Exclude owner/admin inspection, admin routes, and automated crawlers. */
export function isInternalTraffic(log: FunnelUsageRow, adminUserIds: Set<string>): boolean {
  if (log.user_id && adminUserIds.has(log.user_id)) return true;
  const metadata = metadataOf(log);
  if (metadata.internal === true) return true;
  const utm = metadata.utm || {};
  const props = metadata.props || {};
  const source = (text(utm.utm_source) || text(utm.src) || text(props.source) || text(props.platform) || '')
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  const campaign = text(utm.utm_campaign) || text(utm.campaign) || text(props.utm_campaign);
  const videoId = text(utm.video_id) || text(props.video_id);
  // Keep internal QA sessions and verification probes out of acquisition reporting.
  if (INTERNAL_ATTRIBUTION_SOURCES.has(source)) return true;
  if (campaign === 'next_move_test' || videoId?.startsWith('probe-')) return true;
  const page = pageOf(log);
  const referrer = text(metadata.referrer) || '';
  if (page.startsWith('/admin') || /\/admin(?:\/|$)/i.test(referrer)) return true;
  const agent = (log.user_agent || '').toLowerCase();
  return /bot|crawler|spider|headless|lighthouse|pagespeed|facebookexternalhit|slurp/i.test(agent);
}

/** Prefer registered IDs, then the durable first-party visitor ID. */
export function personKey(log: FunnelUsageRow): string {
  if (log.user_id) return `user:${log.user_id}`;
  const visitorId = text(metadataOf(log).visitor_id);
  if (visitorId) return `visitor:${visitorId}`;
  if (log.fingerprint) return `fingerprint:${log.fingerprint}`;
  if (log.ip_address) return `ip:${log.ip_address}`;
  return `event:${log.id || log.created_at}`;
}

/** Link anonymous activity only when the same browser ID maps to one account. */
export function createPersonResolver(logs: FunnelUsageRow[]): (log: FunnelUsageRow) => string {
  const accountsByVisitor = new Map<string, Set<string>>();
  for (const log of logs) {
    const visitor = text(metadataOf(log).visitor_id);
    if (!visitor || !log.user_id) continue;
    const accounts = accountsByVisitor.get(visitor) || new Set<string>();
    accounts.add(log.user_id);
    accountsByVisitor.set(visitor, accounts);
  }
  return log => {
    if (log.user_id) return `user:${log.user_id}`;
    const visitor = text(metadataOf(log).visitor_id);
    const accounts = visitor ? accountsByVisitor.get(visitor) : undefined;
    return accounts?.size === 1 ? `user:${accounts.values().next().value}` : personKey(log);
  };
}

export function sourceOf(log: FunnelUsageRow): string {
  const metadata = metadataOf(log);
  const utm = metadata.utm || {};
  const props = metadata.props || {};
  const explicit = text(utm.utm_source) || text(utm.src) || text(props.source) || text(props.platform);
  if (explicit) {
    const source = explicit.toLowerCase().replace(/[\s-]+/g, '_');
    if (['web', 'shorts', 'social', 'organic', 'gula_agents2.vercel.app'].includes(source)) return 'direct';
    if (['yt', 'yt_shorts', 'youtube_shorts', 'youtube.com', 'youtu.be'].includes(source)) return 'youtube';
    if (['ig', 'ig_reels', 'instagram_reels', 'instagram.com'].includes(source)) return 'instagram';
    if (['tik_tok', 'tiktok.com'].includes(source)) return 'tiktok';
    return source;
  }

  const referrer = text(metadata.referrer);
  if (referrer) {
    try {
      const host = new URL(referrer).hostname.replace(/^www\./, '').toLowerCase();
      if (host.includes('tiktok')) return 'tiktok';
      if (host.includes('youtube') || host.includes('youtu.be')) return 'youtube';
      if (host.includes('instagram')) return 'instagram';
      if (host.includes('facebook')) return 'facebook';
      if (host.includes('google')) return 'google';
      if (host.includes('reddit')) return 'reddit';
      if (host === 'gula-agents2.vercel.app' || host === 'textwingman.app' || host === 'localhost') return 'direct';
      if (host) return host;
    } catch {
      // Keep the fallback below for malformed referrers.
    }
  }

  return 'direct';
}

function eventOf(log: FunnelUsageRow): string {
  return normalizeEventName(log.action || metadataOf(log).event);
}

/** Count only completed product outcomes; free-tier requests remain requests. */
export function isRecordedSuccess(log: FunnelUsageRow): boolean {
  const event = eventOf(log);
  if (event === 'generate_reply') {
    return (metadataOf(log) as Record<string, unknown>).outcome === 'success';
  }
  return isProductSuccessAction(event);
}

/**
 * Older clients recorded the same generation in the browser and on the
 * server. Collapse only near-simultaneous success rows for the same session
 * or person so two genuinely separate generations remain separate.
 */
export function dedupeSuccessLogs(logs: FunnelUsageRow[], resolvePerson: (log: FunnelUsageRow) => string = personKey): FunnelUsageRow[] {
  const ordered = [...logs].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const kept: FunnelUsageRow[] = [];
  const serverEvents = new Set(['generate_reply', 'decode', 'generate_opener', 'generate_revive', 'strategy_chat']);

  for (const log of ordered) {
    const event = eventOf(log);
    const time = new Date(log.created_at).getTime();
    const duplicateIndex = kept.findIndex(existing => {
      const existingEvent = eventOf(existing);
      const existingTime = new Date(existing.created_at).getTime();
      const samePerson = sessionKey(existing, resolvePerson) === sessionKey(log, resolvePerson);
      const nearInTime = Number.isFinite(time) && Number.isFinite(existingTime) && Math.abs(time - existingTime) <= 3_000;
      const browserServerPair =
        (event === 'reply_success' && serverEvents.has(existingEvent)) ||
        (existingEvent === 'reply_success' && serverEvents.has(event));
      const duplicateClientSuccess = event === 'reply_success' && existingEvent === 'reply_success';
      return samePerson && nearInTime && (browserServerPair || duplicateClientSuccess);
    });

    if (duplicateIndex < 0) {
      kept.push(log);
    } else if (event !== 'reply_success' && event !== eventOf(kept[duplicateIndex])) {
      // Prefer the server event because it is the durable source of truth.
      kept[duplicateIndex] = log;
    }
  }

  return kept;
}

function isLandingLog(log: FunnelUsageRow): boolean {
  const event = eventOf(log);
  return isLandingAction(event) || (isPageViewAction(event) && ['/', '/tiktok'].includes(pageOf(log)));
}

function isSignupLog(log: FunnelUsageRow): boolean {
  return eventOf(log) === 'signup_complete';
}

function percent(numerator: number, denominator: number): number | null {
  if (!denominator) return null;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function dateIsWithin(value: string, since: string, until?: string): boolean {
  return value >= since && (!until || value < until);
}

function countByDay(rows: FunnelUsageRow[] | ProfileRow[]): Record<string, number> {
  const result: Record<string, number> = {};
  for (const row of rows) {
    const day = row.created_at.slice(0, 10);
    result[day] = (result[day] || 0) + 1;
  }
  return result;
}

function cohortIds(
  profiles: ProfileRow[],
  successLogs: FunnelUsageRow[],
  since: string,
  until?: string,
): Set<string> {
  const result = new Set<string>();
  for (const profile of profiles) {
    if (!dateIsWithin(profile.created_at, since, until)) continue;
    const activated = successLogs.some(log =>
      log.user_id === profile.id && log.created_at >= profile.created_at && isRecordedSuccess(log),
    );
    if (activated) result.add(profile.id);
  }
  return result;
}

function windowSummary(
  profiles: ProfileRow[],
  logs: FunnelUsageRow[],
  successLogs: FunnelUsageRow[],
  paidIds: Set<string>,
  since: string,
  until?: string,
  resolvePerson: (log: FunnelUsageRow) => string = personKey,
) {
  const windowLogs = logs.filter(log => dateIsWithin(log.created_at, since, until));
  const windowSuccesses = successLogs.filter(log => dateIsWithin(log.created_at, since, until));
  const profileRows = profiles.filter(profile => dateIsWithin(profile.created_at, since, until));
  const pageViews = windowLogs.filter(log => isPageViewAction(eventOf(log)));
  const landingLogs = windowLogs.filter(isLandingLog);
  const composerLogs = windowLogs.filter(log => isComposerAction(eventOf(log)));
  const anonymousLogs = windowLogs.filter(log => !log.user_id);
  const activatedPeople = new Set(windowSuccesses.map(resolvePerson));
  const activatedSignups = cohortIds(profiles, successLogs, since, until);
  const signupIds = new Set(profileRows.map(profile => profile.id));
  const paidSignups = [...signupIds].filter(id => paidIds.has(id)).length;

  return {
    visitors: new Set(pageViews.map(resolvePerson)).size,
    landingSessions: new Set(landingLogs.map(log => sessionKey(log, resolvePerson))).size,
    composerStarts: new Set(composerLogs.map(log => sessionKey(log, resolvePerson))).size,
    replyRequests: windowLogs.filter(log => isProductRequestAction(eventOf(log))).length,
    replySuccesses: windowSuccesses.length,
    uniqueReplyPeople: activatedPeople.size,
    copies: windowLogs.filter(log => eventOf(log) === 'reply_copy').length,
    replySends: windowLogs.filter(log => eventOf(log) === 'reply_sent').length,
    signups: profileRows.length,
    activatedSignups: activatedSignups.size,
    paidSignups,
    anonymousVisitors: new Set(pageViews.filter(log => !log.user_id).map(resolvePerson)).size,
    anonymousActivated: new Set(windowSuccesses.filter(log => !log.user_id).map(resolvePerson)).size,
    anonymousEvents: anonymousLogs.length,
  };
}

type SourceBucket = {
  source: string;
  visitors: Set<string>;
  landingSessions: Set<string>;
  composerStarts: Set<string>;
  replyPeople: Set<string>;
  signups: Set<string>;
  paid: Set<string>;
};

function sourceBreakdown(
  profiles: ProfileRow[],
  logs: FunnelUsageRow[],
  successLogs: FunnelUsageRow[],
  paidIds: Set<string>,
  since: string,
  until?: string,
  resolvePerson: (log: FunnelUsageRow) => string = personKey,
) {
  const buckets = new Map<string, SourceBucket>();
  const getBucket = (source: string) => {
    const existing = buckets.get(source);
    if (existing) return existing;
    const created: SourceBucket = {
      source,
      visitors: new Set(),
      landingSessions: new Set(),
      composerStarts: new Set(),
      replyPeople: new Set(),
      signups: new Set(),
      paid: new Set(),
    };
    buckets.set(source, created);
    return created;
  };

  const windowLogs = logs.filter(log => dateIsWithin(log.created_at, since, until));
  const acquisitionByPerson = new Map<string, string>();
  const orderedLogs = [...windowLogs].sort((a, b) => a.created_at.localeCompare(b.created_at));
  // Assign each person to one acquisition source so source totals reconcile
  // with the unique-person header, even when their later events change UTMs.
  for (const log of orderedLogs.filter(log => isPageViewAction(eventOf(log)) || isLandingLog(log))) {
    const key = resolvePerson(log);
    if (!acquisitionByPerson.has(key)) acquisitionByPerson.set(key, sourceOf(log));
  }
  for (const log of orderedLogs) {
    const key = resolvePerson(log);
    if (!acquisitionByPerson.has(key)) acquisitionByPerson.set(key, sourceOf(log));
  }
  const sourceByUser = new Map<string, string>();
  for (const log of windowLogs) {
    const source = acquisitionByPerson.get(resolvePerson(log)) || sourceOf(log);
    const bucket = getBucket(source);
    const event = eventOf(log);
    if (isPageViewAction(event)) bucket.visitors.add(resolvePerson(log));
    if (isLandingLog(log)) bucket.landingSessions.add(sessionKey(log, resolvePerson));
    if (isComposerAction(event)) bucket.composerStarts.add(sessionKey(log, resolvePerson));
    if (log.user_id && !sourceByUser.has(log.user_id)) sourceByUser.set(log.user_id, source);
  }
  for (const log of successLogs.filter(item => dateIsWithin(item.created_at, since, until))) {
    const source = acquisitionByPerson.get(resolvePerson(log)) || sourceOf(log);
    getBucket(source).replyPeople.add(resolvePerson(log));
    if (log.user_id && !sourceByUser.has(log.user_id)) sourceByUser.set(log.user_id, source);
  }
  for (const profile of profiles.filter(item => dateIsWithin(item.created_at, since, until))) {
    const bucket = getBucket(sourceByUser.get(profile.id) || 'unknown');
    bucket.signups.add(profile.id);
    if (paidIds.has(profile.id)) bucket.paid.add(profile.id);
  }

  return [...buckets.values()]
    .map(bucket => ({
      source: bucket.source,
      visitors: bucket.visitors.size,
      landingSessions: bucket.landingSessions.size,
      composerStarts: bucket.composerStarts.size,
      replySuccesses: bucket.replyPeople.size,
      signups: bucket.signups.size,
      paid: bucket.paid.size,
    }))
    .sort((a, b) => (b.visitors + b.signups) - (a.visitors + a.signups));
}

export async function getCanonicalFunnel(
  db: any,
  options: {
    rangeDays?: number;
    currentAdminId?: string | null;
    verifiedPaidIds?: Set<string>;
    verifiedPaidSubscriptionIds?: Set<string>;
  } = {},
) {
  const days = Math.max(1, Math.min(Math.round(options.rangeDays || 30), 90));
  const now = Date.now();
  const rangeSince = new Date(now - days * 86400_000).toISOString();
  const queryDays = Math.max(days, 30);
  const querySince = new Date(now - queryDays * 86400_000).toISOString();
  const h24 = new Date(now - 86400_000).toISOString();
  const d7 = new Date(now - 7 * 86400_000).toISOString();
  const d14 = new Date(now - 14 * 86400_000).toISOString();
  const d30 = new Date(now - 30 * 86400_000).toISOString();

  const [profilesResult, periodLogsResult, successLogsResult, subscriptionsResult] = await Promise.all([
    db.from('profiles').select('id, email, created_at').limit(50000),
    readBatches<FunnelUsageRow>(() => db.from('usage_logs')
      .select('id, user_id, ip_address, fingerprint, user_agent, action, created_at, metadata')
      .gte('created_at', querySince)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false }), 50000),
    readBatches<FunnelUsageRow>(() => db.from('usage_logs')
      .select('id, user_id, ip_address, fingerprint, user_agent, action, created_at, metadata')
      .in('action', SUCCESS_ACTIONS)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false }), 50000),
    db.from('subscriptions').select('user_id, status, stripe_subscription_id').in('status', ['active', 'trialing']).limit(50000),
  ]);

  if (profilesResult.error) throw new Error(`profiles: ${profilesResult.error.message}`);
  if (periodLogsResult.error) throw new Error(`usage_logs: ${periodLogsResult.error.message}`);
  if (successLogsResult.error) throw new Error(`success_logs: ${successLogsResult.error.message}`);

  const profiles = (profilesResult.data || []) as ProfileRow[];
  const adminIds = new Set<string>();
  if (options.currentAdminId) adminIds.add(options.currentAdminId);
  for (const profile of profiles) if (isAdminEmail(profile.email)) adminIds.add(profile.id);

  const rawLogs = (periodLogsResult.data || []) as FunnelUsageRow[];
  const rawSuccessLogs = ((successLogsResult.data || []) as FunnelUsageRow[]).filter(isRecordedSuccess);
  const logs = rawLogs.filter(log => !isInternalTraffic(log, adminIds));
  const externalSuccessLogs = rawSuccessLogs.filter(log => !isInternalTraffic(log, adminIds));
  const resolvePerson = createPersonResolver(logs);
  const successLogs = dedupeSuccessLogs(externalSuccessLogs, resolvePerson);
  const externalProfiles = profiles.filter(profile => !adminIds.has(profile.id));
  const externalProfileIds = new Set(externalProfiles.map(profile => profile.id));
  const hasVerifiedBilling = Boolean(options.verifiedPaidIds || options.verifiedPaidSubscriptionIds);
  const paidIds = hasVerifiedBilling
    ? new Set(
        [
          ...(options.verifiedPaidIds || []),
          ...((subscriptionsResult.data || []) as (SubscriptionRow & { stripe_subscription_id?: string | null })[])
            .filter(subscription => Boolean(
              subscription.user_id &&
              subscription.stripe_subscription_id &&
              options.verifiedPaidSubscriptionIds?.has(subscription.stripe_subscription_id),
            ))
            .map(subscription => subscription.user_id as string),
        ].filter(id => !adminIds.has(id) && externalProfileIds.has(id)),
      )
    : new Set(
        ((subscriptionsResult.data || []) as SubscriptionRow[])
          .map(subscription => subscription.user_id)
          .filter((id): id is string => typeof id === 'string' && !adminIds.has(id) && externalProfileIds.has(id)),
      );

  const period = windowSummary(externalProfiles, logs, successLogs, paidIds, rangeSince, undefined, resolvePerson);
  const accountActivatedIds = new Set(
    successLogs
      .map(log => log.user_id)
      .filter((id): id is string => Boolean(id) && externalProfiles.some(profile => profile.id === id)),
  );
  for (const id of paidIds) accountActivatedIds.add(id);

  const account = {
    registered: externalProfiles.length,
    activated: accountActivatedIds.size,
    paid: paidIds.size,
    free: Math.max(externalProfiles.length - paidIds.size, 0),
    activationRate: percent(accountActivatedIds.size, externalProfiles.length),
    paidRate: percent(paidIds.size, externalProfiles.length),
    freeToPaidRate: percent(paidIds.size, Math.max(externalProfiles.length - paidIds.size, 0)),
  };

  const windows = {
    h24: windowSummary(externalProfiles, logs, successLogs, paidIds, h24, undefined, resolvePerson),
    d7: windowSummary(externalProfiles, logs, successLogs, paidIds, d7, undefined, resolvePerson),
    d30: windowSummary(externalProfiles, logs, successLogs, paidIds, d30, undefined, resolvePerson),
    previous7: windowSummary(externalProfiles, logs, successLogs, paidIds, d14, d7, resolvePerson),
  };

  const { matchedSessionFunnel } = await import('./session-funnel');
  const externalPeriodLogs = logs.filter(log => log.created_at >= rangeSince);
  const periodSuccessLogs = successLogs.filter(log => log.created_at >= rangeSince);
  const periodProfiles = externalProfiles.filter(profile => profile.created_at >= rangeSince);
  const periodActivatedIds = cohortIds(externalProfiles, successLogs, rangeSince);
  const periodPaidIds = new Set(periodProfiles.map(profile => profile.id).filter(id => paidIds.has(id)));
  const visitorLogs = externalPeriodLogs.filter(log => isPageViewAction(eventOf(log)));
  const landingLogs = externalPeriodLogs.filter(isLandingLog);
  const composerLogs = externalPeriodLogs.filter(log => isComposerAction(eventOf(log)));

  const dataQuality = {
    queriedEvents: rawLogs.length,
    externalEvents: logs.length,
    internalExcluded: rawLogs.length - logs.length,
    queriedSuccessEvents: rawSuccessLogs.length,
    anonymousEventsWithVisitorId: logs.filter(log => !log.user_id && Boolean(metadataOf(log).visitor_id)).length,
    anonymousEventsWithoutVisitorId: logs.filter(log => !log.user_id && !metadataOf(log).visitor_id).length,
    legacyEvents: logs.filter(log => !metadataOf(log).event).length,
    queryTruncated: periodLogsResult.truncated || successLogsResult.truncated,
  };

  const recentActivity = externalPeriodLogs
    .filter(log => isProductRequestAction(eventOf(log)) || isRecordedSuccess(log))
    .slice(0, 50)
    .map(log => ({
      action: eventOf(log),
      user_id: log.user_id || null,
      email: log.user_id ? externalProfiles.find(profile => profile.id === log.user_id)?.email || null : null,
      created_at: log.created_at,
    }));

  return {
    matched: matchedSessionFunnel(externalPeriodLogs),
    range: { days, since: rangeSince, generatedAt: new Date().toISOString() },
    period: {
      ...period,
      uniqueReplyPeople: new Set(periodSuccessLogs.map(resolvePerson)).size,
      visitors: new Set(visitorLogs.map(resolvePerson)).size,
      landingSessions: new Set(landingLogs.map(log => sessionKey(log, resolvePerson))).size,
      composerStarts: new Set(composerLogs.map(log => sessionKey(log, resolvePerson))).size,
      activatedSignups: periodActivatedIds.size,
      paidSignups: periodPaidIds.size,
    },
    account,
    windows,
    outputs: {
      allTime: successLogs.length,
      period: periodSuccessLogs.length,
      byDay: countByDay(periodSuccessLogs),
    },
    signupsByDay: countByDay(periodProfiles),
    bySource: sourceBreakdown(externalProfiles, externalPeriodLogs, periodSuccessLogs, paidIds, rangeSince, undefined, resolvePerson),
    recentActivity,
    dataQuality,
    definitions: {
      visitor: 'Account or first-party visitor ID, with conservative single-account browser linking; fingerprint/IP is a legacy fallback.',
      source: 'Each person is assigned to their first acquisition source in the selected window; totals are not multi-touch',
      landing: 'Unique session that viewed / or /tiktok, or emitted landing_view',
      composer: 'Unique session that started the composer, pasted text, submitted the composer, selected an example, or began screenshot input',
      replyRequest: 'generate_reply or reply_request event',
      replySuccess: 'reply_success, completed generate_reply, decode, generate_opener, generate_revive, or strategy_chat event',
      signup: 'Non-admin profile created in the selected period',
      paid: hasVerifiedBilling ? 'Non-admin active Stripe subscription with a positive paid invoice' : 'Non-admin app subscription (not payment-verified)',
    },
  };
}
