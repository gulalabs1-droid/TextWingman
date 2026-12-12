type Cell = string | number | boolean | null | undefined;

export type CreativeExportRow = {
  videoId: string;
  platform: string;
  title: string | null;
  hook: string | null;
  cta: string | null;
  views: number | null;
  profileVisits: number | null;
  bioClicks: number | null;
  siteVisits: number;
  replies: number;
  signups: number;
  paidConversions: number | null;
  paidPerThousandViews: number | null;
  lastMetricDate: string | null;
};

export function csvCell(value: Cell): string {
  if (value == null) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function creativeMetricsCsv(rows: CreativeExportRow[]): string {
  const header = ['video_id', 'platform', 'title', 'hook', 'cta', 'views', 'profile_visits', 'bio_clicks', 'site_visitors', 'replies', 'signups', 'paid_linked', 'paid_per_1000_views', 'last_metric_date'];
  const records = rows.map(row => [row.videoId, row.platform, row.title, row.hook, row.cta, row.views, row.profileVisits, row.bioClicks, row.siteVisits, row.replies, row.signups, row.paidConversions, row.paidPerThousandViews, row.lastMetricDate]);
  return [header, ...records].map(record => record.map(csvCell).join(',')).join('\r\n');
}
