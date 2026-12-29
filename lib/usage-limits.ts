// Shared by Quick Reply and Coach. Resets every 24 hours.
export const FREE_REPLY_LIMIT = 3;
// Daily reset interval — users get FREE_REPLY_LIMIT uses per rolling 24 hours.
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

export function nextFreeAt(oldestUsage: Date | null, now = Date.now()): Date | null {
  if (!oldestUsage) return null;
  const nextAt = oldestUsage.getTime() + REPLY_USAGE_WINDOW_HOURS * 60 * 60 * 1000;
  return nextAt > now ? new Date(nextAt) : null;
}
