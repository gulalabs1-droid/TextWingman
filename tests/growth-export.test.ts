import assert from 'node:assert/strict';
import test from 'node:test';
import { csvCell, creativeMetricsCsv } from '../lib/growth-export';

test('CSV leaves unknown metrics blank and prevents spreadsheet formulas', () => {
  assert.equal(csvCell(null), '');
  assert.equal(csvCell('=HYPERLINK("https://example.com")'), '"\'=HYPERLINK(""https://example.com"")"');
  assert.equal(csvCell('ordinary, value'), '"ordinary, value"');
  const csv = creativeMetricsCsv([{ videoId: 'tw-1', platform: 'x', title: null, hook: '+SUM(1,1)', cta: null, views: null, profileVisits: null, bioClicks: null, siteVisits: 0, replies: 0, signups: 0, paidConversions: null, paidPerThousandViews: null, lastMetricDate: null }]);
  assert.ok(csv.includes('"\'+SUM(1,1)"'));
  assert.ok(csv.includes('"x",,"\'+SUM(1,1)"'));
});
