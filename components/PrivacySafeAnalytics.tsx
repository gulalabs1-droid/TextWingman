'use client';

import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { safeExternalAnalyticsUrl } from '@/lib/analytics-privacy';

function filterEvent<T extends { url: string }>(event: T): T | null {
  if (typeof document !== 'undefined' && document.referrer && !safeExternalAnalyticsUrl(document.referrer)) return null;
  const url = safeExternalAnalyticsUrl(event.url);
  return url ? { ...event, url } : null;
}

export default function PrivacySafeAnalytics() {
  return <><Analytics beforeSend={filterEvent} /><SpeedInsights beforeSend={filterEvent} /></>;
}
