import assert from 'node:assert/strict';
import test from 'node:test';
import { matchedSessionFunnel } from '../lib/session-funnel';
import type { FunnelUsageRow } from '../lib/admin-funnel';

function event(id: string, action: string, minute: number, session?: string, outcome?: string): FunnelUsageRow {
  return { id, action, created_at: `2026-12-12T12:${String(minute).padStart(2, '0')}:00.000Z`, metadata: { page: '/tiktok', ...(session ? { session_id: session } : {}), ...(outcome ? { outcome } : {}) } };
}

test('matched funnel requires ordered events in the same explicit session', () => {
  const result = matchedSessionFunnel([
    event('1', 'page_view', 1, 's1'),
    event('2', 'composer_start', 2, 's1'),
    event('3', 'generate_reply', 3, 's1', 'success'),
    event('4', 'reply_copy', 4, 's1'),
    event('5', 'page_view', 1, 's2'),
    event('6', 'composer_start', 2, 's2'),
    event('7', 'generate_reply', 3, 's2', 'pending'),
    event('8', 'reply_copy', 4, 's2'),
    event('9', 'reply_copy', 5, 's3'),
    event('10', 'page_view', 1),
  ]);
  assert.deepEqual(result, { landed: 2, started: 2, replied: 1, copied: 1, missingSessionEvents: 1 });
});
