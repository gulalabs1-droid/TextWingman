import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPersonResolver, getCanonicalFunnel, isInternalTraffic, sourceOf, type FunnelUsageRow } from '../lib/admin-funnel';
import { mergeAttribution } from '../lib/analytics';

const now = Date.now();
const at = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const row = (id: string, action: string, source: string, minutes: number): FunnelUsageRow => ({
  id,
  action,
  created_at: at(minutes),
  metadata: { page: '/tiktok', visitor_id: 'visitor-1', session_id: 'session-1', utm: { utm_source: source } },
});

function fakeDb(logs: FunnelUsageRow[]) {
  return {
    from(table: string) {
      let data: unknown[] = table === 'usage_logs' ? [...logs] : [];
      const query = {
        select() { return query; },
        gte(key: string, value: string) {
          data = data.filter(item => (item as Record<string, string>)[key] >= value);
          return query;
        },
        in(key: string, values: string[]) {
          data = data.filter(item => values.includes((item as Record<string, string>)[key]));
          return query;
        },
        order() { return query; },
        limit() { return query; },
        range(from: number, to: number) {
          return Promise.resolve({ data: data.slice(from, to + 1), error: null });
        },
        then(resolve: (result: { data: unknown[]; error: null }) => unknown) {
          return Promise.resolve(resolve({ data, error: null }));
        },
      };
      return query;
    },
  };
}

test('a new source does not inherit a previous creative or campaign', () => {
  const { last_seen, ...result } = mergeAttribution(
    { utm_source: 'youtube', utm_campaign: 'old', video_id: 'tw-old', utm_content: 'old', first_seen: 'first' },
    { utm_source: 'instagram', utm_campaign: 'new' },
  );
  assert.deepEqual(result, { utm_source: 'instagram', utm_campaign: 'new', first_seen: 'first' });
  assert.equal(typeof last_seen, 'string');
});

test('internal navigation without a new source retains campaign context', () => {
  const original = { utm_source: 'youtube', video_id: 'tw-123', first_seen: 'first' };
  const { last_seen, ...result } = mergeAttribution(original, {});
  assert.deepEqual(result, original);
  assert.equal(typeof last_seen, 'string');
});

test('the social landing path alone is not evidence of TikTok acquisition', () => {
  assert.equal(sourceOf({ id: 'direct', action: 'page_view', created_at: at(1), metadata: { page: '/tiktok' } }), 'direct');
  assert.equal(sourceOf({ id: 'own', action: 'page_view', created_at: at(1), metadata: { referrer: 'https://gula-agents2.vercel.app/app' } }), 'direct');
  assert.equal(sourceOf({ id: 'new-domain', action: 'page_view', created_at: at(1), metadata: { referrer: 'https://textwingman.app/app' } }), 'direct');
  assert.equal(sourceOf({ id: 'new-domain-www', action: 'page_view', created_at: at(1), metadata: { referrer: 'https://www.textwingman.app/app' } }), 'direct');
  assert.equal(sourceOf(row('ig', 'page_view', 'ig', 1)), 'instagram');
});

test('QA attribution is excluded without excluding genuine Reddit tests', () => {
  assert.equal(isInternalTraffic(row('qa', 'page_view', 'Manual Audit', 1), new Set()), true);
  assert.equal(isInternalTraffic(row('real', 'page_view', 'reddit', 1), new Set()), false);
  assert.equal(isInternalTraffic(row('qa-internal', 'page_view', 'internal_test', 1), new Set()), true);
});

test('common platform aliases reconcile into one acquisition source', () => {
  for (const source of ['youtube', 'yt', 'YT Shorts', 'youtube-shorts', 'youtu.be']) {
    assert.equal(sourceOf(row(source, 'page_view', source, 1)), 'youtube');
  }
  for (const source of ['ig', 'IG Reels', 'instagram-reels', 'instagram.com']) {
    assert.equal(sourceOf(row(source, 'page_view', source, 1)), 'instagram');
  }
  assert.equal(sourceOf(row('tiktok', 'page_view', 'tik tok', 1)), 'tiktok');
});

test('anonymous activity links to one observed account but not an ambiguous shared browser', () => {
  const anonymous = row('anon', 'page_view', 'youtube', 10);
  const account = { ...row('signed-in', 'page_view', 'youtube', 3), user_id: 'user-1' };
  const resolve = createPersonResolver([anonymous, account]);
  assert.equal(resolve(anonymous), 'user:user-1');
  const other = { ...row('other', 'page_view', 'youtube', 2), user_id: 'user-2' };
  const ambiguous = createPersonResolver([anonymous, account, other]);
  assert.equal(ambiguous(anonymous), 'visitor:visitor-1');
  assert.equal(ambiguous(account), 'user:user-1');
});

test('funnel counts an anonymous visitor and their single signed-in account once', async () => {
  const anonymous = row('anon', 'page_view', 'youtube', 10);
  const account = { ...row('signed-in', 'page_view', 'youtube', 3), user_id: 'user-1' };
  const success = { ...row('reply', 'generate_reply', 'youtube', 2), user_id: 'user-1' };
  success.metadata = { ...success.metadata, outcome: 'success' };
  const funnel = await getCanonicalFunnel(fakeDb([anonymous, account, success]), { rangeDays: 7, verifiedPaidIds: new Set() });
  assert.equal(funnel.period.visitors, 1);
  assert.equal(funnel.period.uniqueReplyPeople, 1);
  assert.equal(funnel.bySource[0]?.visitors, 1);
});

test('internal test generations never become external activation', async () => {
  const success = row('test-success', 'generate_reply', 'internal_test', 1);
  success.metadata = { ...success.metadata, outcome: 'success' };
  const logs = [row('test-view', 'page_view', 'internal_test', 3), row('test-start', 'composer_submit', 'internal_test', 2), success];
  const funnel = await getCanonicalFunnel(fakeDb(logs), { rangeDays: 30, verifiedPaidIds: new Set() });
  assert.equal(funnel.period.visitors, 0);
  assert.equal(funnel.period.composerStarts, 0);
  assert.equal(funnel.period.uniqueReplyPeople, 0);
  assert.equal(funnel.dataQuality.internalExcluded, 3);
});

test('source totals reconcile when a visitor changes campaigns and duplicate success events exist', async () => {
  const success = row('server', 'generate_reply', 'instagram', 3);
  success.metadata = { ...success.metadata, outcome: 'success' };
  const client = { ...row('client', 'reply_success', 'instagram', 3), created_at: new Date(new Date(success.created_at).getTime() + 1000).toISOString() };
  const logs = [
    row('first', 'page_view', 'youtube', 10),
    row('second', 'page_view', 'instagram', 5),
    row('start', 'composer_submit', 'instagram', 4),
    success,
    client,
    { ...row('qa', 'page_view', 'codex_qa', 2), metadata: { visitor_id: 'qa', utm: { utm_source: 'codex_qa' } } },
  ];
  const funnel = await getCanonicalFunnel(fakeDb(logs), { rangeDays: 7, verifiedPaidIds: new Set() });
  assert.equal(funnel.period.visitors, 1);
  assert.equal(funnel.period.uniqueReplyPeople, 1);
  assert.equal(funnel.period.replySuccesses, 1);
  assert.equal(funnel.bySource.reduce((total, item) => total + item.visitors, 0), funnel.period.visitors);
  assert.equal(funnel.bySource.reduce((total, item) => total + item.replySuccesses, 0), funnel.period.uniqueReplyPeople);
  assert.deepEqual(funnel.bySource.map(item => item.source), ['youtube']);
  assert.equal(funnel.dataQuality.internalExcluded, 1);
});

test('funnel includes older activity beyond the first database response', async () => {
  const success = row('older-success', 'generate_reply', 'reddit', 90);
  success.metadata = { ...success.metadata, outcome: 'success' };
  const filler = Array.from({ length: 1200 }, (_, index) =>
    row(`filler-${index}`, 'page_view', 'youtube', 1),
  );
  const funnel = await getCanonicalFunnel(fakeDb([...filler, success]), { rangeDays: 30, verifiedPaidIds: new Set() });
  assert.equal(funnel.dataQuality.queriedEvents, 1201);
  assert.equal(funnel.period.uniqueReplyPeople, 1);
  assert.equal(funnel.windows.d30.uniqueReplyPeople, 1);
  assert.equal(funnel.dataQuality.queryTruncated, false);
});
