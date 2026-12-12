import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyticsPage,
  analyticsReferrer,
  isRecentAttribution,
  safeExternalAnalyticsUrl,
  sanitizeAnalyticsProps,
  sanitizeAttribution,
  sanitizeFirstTouch,
} from '../lib/analytics-privacy';
import { buildRequestAnalytics } from '../lib/analytics-server';

test('share paths and query strings cannot expose encoded conversations to analytics', () => {
  assert.equal(analyticsPage('/share/eyJ0aGVpciI6InByaXZhdGUifQ?token=secret'), '/share/[slug]');
  assert.equal(analyticsPage('/tiktok?message=private#reply'), '/tiktok');
  assert.equal(analyticsReferrer('https://example.com/share/private?token=secret'), 'https://example.com');
  assert.equal(safeExternalAnalyticsUrl('https://textwingman.app/share/eyJ0aGVpciI6InByaXZhdGUifQ'), null);
  assert.equal(safeExternalAnalyticsUrl('https://textwingman.app/tiktok?message=private#reply'), 'https://textwingman.app/tiktok');
});

test('analytics accepts bounded campaign dimensions, not free-form messages or errors', () => {
  assert.deepEqual(sanitizeAttribution({ utm_source: 'tiktok', utm_content: 'tw-123', creator_id: 'creator-1', utm_term: 'name@example.com' }), {
    utm_source: 'tiktok', utm_content: 'tw-123', creator_id: 'creator-1',
  });
  assert.deepEqual(sanitizeAnalyticsProps({
    source: 'tiktok', length: 31, count: 3, reason: 'call me at 2025550100',
    message: 'private conversation', reply: 'private reply', screenshot: 'image-data',
    auth_token: 'secret', email: 'person@example.com', self_reported: true,
  }), { source: 'tiktok', length: 31, count: 3, self_reported: true });
});

test('browser attribution expires after 90 days and rejects future timestamps', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  assert.equal(isRecentAttribution('2026-12-01T12:00:00Z', now), true);
  assert.equal(isRecentAttribution('2026-08-01T12:00:00Z', now), false);
  assert.equal(isRecentAttribution('2026-12-13T12:00:00Z', now), false);
});

test('first touch and server event metadata retain only sanitized attribution', () => {
  const firstTouch = sanitizeFirstTouch({
    utm_source: 'youtube', utm_content: 'tw-101', landing_page: '/share/secret',
    referrer: 'https://example.com/private?phone=2025550100', observed_at: '2026-12-12T12:00:00.000Z',
    message: 'private text',
  });
  assert.deepEqual(firstTouch, {
    utm_source: 'youtube', utm_content: 'tw-101', landing_page: '/share/[slug]',
    referrer: 'https://example.com', observed_at: '2026-12-12T12:00:00.000Z',
  });
  const result = buildRequestAnalytics(new Request('https://textwingman.app/api/generate'), {
    page: '/share/secret', referrer: 'https://example.com/private?token=secret',
    attribution: { utm_source: 'youtube', utm_content: 'tw-101', message: 'private text' }, firstTouch,
  }, 'success', { mode: 'reply', reason: 'private text' });
  const serialized = JSON.stringify(result.metadata);
  assert.equal(result.metadata.page, '/share/[slug]');
  assert.equal(result.metadata.referrer, 'https://example.com');
  assert.ok(!serialized.includes('private text'));
  assert.ok(!serialized.includes('token=secret'));
});
