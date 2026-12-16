// Shared by Quick Reply and Coach. No daily refill.
export const FREE_REPLY_LIMIT = 1;
// Reporting interval for legacy daily metrics only.
export const REPLY_USAGE_WINDOW_HOURS = 24;

export function replyUsageCutoff(now = Date.now()): string {
  return new Date(now - REPLY_USAGE_WINDOW_HOURS * 60 * 60 * 1000).toISOString();
}

export function remainingFreeUses(used: number): number {
  return Math.max(0, FREE_REPLY_LIMIT - used);
}

export function freeLimitReached(used: number): boolean {
  return used >= FREE_REPLY_LIMIT;
}
