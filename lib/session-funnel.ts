import { isComposerAction, isLandingAction, isPageViewAction, normalizeEventName } from '@/lib/analytics-events';
import { isRecordedSuccess, type FunnelUsageRow } from '@/lib/admin-funnel';

type StageState = { landed: boolean; started: boolean; replied: boolean; copied: boolean };

/** Only compare ordered events sharing an explicit first-party session ID. */
export function matchedSessionFunnel(logs: FunnelUsageRow[]) {
  const sessions = new Map<string, StageState>();
  const ordered = [...logs].sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const log of ordered) {
    const metadata = log.metadata && typeof log.metadata === 'object' ? log.metadata : {};
    const sessionId = typeof metadata.session_id === 'string' ? metadata.session_id : '';
    if (!sessionId) continue;
    const event = normalizeEventName(log.action || metadata.event);
    const page = typeof metadata.page === 'string' ? metadata.page : '';
    const isLanding = isLandingAction(event) || (isPageViewAction(event) && ['/', '/tiktok', '/instagram', '/youtube', '/try'].includes(page));
    let session = sessions.get(sessionId);
    if (!session && isLanding) {
      session = { landed: true, started: false, replied: false, copied: false };
      sessions.set(sessionId, session);
    }
    if (!session) continue;
    if (isComposerAction(event)) session.started = true;
    if (session.started && isRecordedSuccess(log)) session.replied = true;
    if (session.replied && event === 'reply_copy') session.copied = true;
  }
  const rows = [...sessions.values()];
  return {
    landed: rows.length,
    started: rows.filter(row => row.started).length,
    replied: rows.filter(row => row.replied).length,
    copied: rows.filter(row => row.copied).length,
    missingSessionEvents: logs.filter(log => !log.metadata || typeof log.metadata.session_id !== 'string' || !log.metadata.session_id).length,
  };
}
