export function verifiedMetric(value: number, available: boolean): number | null {
  return available ? value : null;
}

export function perThousand(value: number | null, views: number | null): number | null {
  if (value == null || views == null || views <= 0) return null;
  return Math.round((value / views) * 100_000) / 100;
}

export function growthSincePrevious(current: number, previous: number): number | null {
  return previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;
}

/** Use utm_content as a creative ID only when it is registered or uses the TW convention. */
export function creativeFromContent(value: unknown, known: Set<string>): string | null {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  return known.has(id) || /^tw-[a-z0-9][a-z0-9_-]{0,95}$/i.test(id) ? id : null;
}
