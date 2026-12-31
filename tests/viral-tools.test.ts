import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  getVerdict,
  COOKED_VERDICTS,
  DRY_TEXT_VERDICTS,
  threadSchema,
  sampleThreads,
  sampleDryThreads,
} from '../lib/viral-tools';

function source(path: string): string {
  return readFileSync(resolve(process.cwd(), path), 'utf8');
}

test('getVerdict returns correct verdict for cooked scores', () => {
  assert.equal(getVerdict(100, COOKED_VERDICTS).label, 'Surprisingly Safe');
  assert.equal(getVerdict(80, COOKED_VERDICTS).label, 'Surprisingly Safe');
  assert.equal(getVerdict(79, COOKED_VERDICTS).label, 'Lightly Toasted');
  assert.equal(getVerdict(65, COOKED_VERDICTS).label, 'Lightly Toasted');
  assert.equal(getVerdict(45, COOKED_VERDICTS).label, 'Mildly Simmering');
  assert.equal(getVerdict(25, COOKED_VERDICTS).label, 'Getting Roasted');
  assert.equal(getVerdict(0, COOKED_VERDICTS).label, 'Fully Charred');
});

test('getVerdict returns correct verdict for dry text scores', () => {
  assert.equal(getVerdict(100, DRY_TEXT_VERDICTS).label, 'High Interest');
  assert.equal(getVerdict(80, DRY_TEXT_VERDICTS).label, 'High Interest');
  assert.equal(getVerdict(60, DRY_TEXT_VERDICTS).label, 'Cautiously Warm');
  assert.equal(getVerdict(40, DRY_TEXT_VERDICTS).label, 'Mixed Signals');
  assert.equal(getVerdict(20, DRY_TEXT_VERDICTS).label, 'Low Effort');
  assert.equal(getVerdict(0, DRY_TEXT_VERDICTS).label, 'Sahara Dry');
});

test('threadSchema validates correctly', () => {
  const valid = {
    messages: [
      { role: 'them', text: 'hey' },
      { role: 'you', text: 'hi' },
    ],
  };
  assert.ok(threadSchema.safeParse(valid).success);

  const tooFewMessages = {
    messages: [{ role: 'them', text: 'hey' }],
  };
  assert.ok(!threadSchema.safeParse(tooFewMessages).success);

  const tooManyMessages = {
    messages: Array(7).fill({ role: 'them', text: 'hey' }),
  };
  assert.ok(!threadSchema.safeParse(tooManyMessages).success);

  const emptyText = {
    messages: [
      { role: 'them', text: '' },
      { role: 'you', text: 'hi' },
    ],
  };
  assert.ok(!threadSchema.safeParse(emptyText).success);
});

test('sample threads are all valid', () => {
  for (const sample of sampleThreads) {
    const result = threadSchema.safeParse({ messages: sample.messages });
    assert.ok(result.success, `Sample "${sample.label}" should be valid`);
  }

  for (const sample of sampleDryThreads) {
    const result = threadSchema.safeParse({ messages: sample.messages });
    assert.ok(result.success, `Dry sample "${sample.label}" should be valid`);
  }
});

test('cooked page has proper SEO metadata', () => {
  const page = source('app/cooked/page.tsx');
  assert.match(page, /Am I Cooked\?/);
  assert.match(page, /title:/);
  assert.match(page, /description:/);
  assert.match(page, /SITE_URL.*\/cooked|\/cooked/);
  assert.match(page, /Gula Labs/);
});

test('dry-text-score page has proper SEO metadata', () => {
  const page = source('app/dry-text-score/page.tsx');
  assert.match(page, /Dry Text.*Red Flag Analyzer/i);
  assert.match(page, /title:/);
  assert.match(page, /description:/);
  assert.match(page, /SITE_URL.*\/dry-text-score|\/dry-text-score/);
  assert.match(page, /Gula Labs/);
});

test('viral tools are in sitemap', () => {
  const sitemap = source('app/sitemap.ts');
  assert.match(sitemap, /\/cooked/);
  assert.match(sitemap, /\/dry-text-score/);
});

test('viral tools are linked in footer', () => {
  const shell = source('components/MarketingShell.tsx');
  assert.match(shell, /href="\/cooked"/);
  assert.match(shell, /href="\/dry-text-score"/);
});

test('cooked API route exists and handles POST', () => {
  const route = source('app/api/cooked/route.ts');
  assert.match(route, /export async function POST/);
  assert.match(route, /threadSchema/);
  assert.match(route, /gpt-4o-mini|openai/);
});

test('dry-text-score API route exists and handles POST', () => {
  const route = source('app/api/dry-text-score/route.ts');
  assert.match(route, /export async function POST/);
  assert.match(route, /threadSchema/);
  assert.match(route, /gpt-4o-mini|openai/);
});

// Behavior tests for ScoreCard share functionality

test('share analytics events are properly registered', () => {
  const { isAllowedEventName } = require('../lib/analytics-events');
  
  // Download and share events must be separate
  assert.ok(isAllowedEventName('cooked_card_downloaded'), 'cooked download event must be registered');
  assert.ok(isAllowedEventName('cooked_card_shared'), 'cooked share event must be registered');
  assert.ok(isAllowedEventName('cooked_link_copied'), 'cooked link copy event must be registered');
  assert.ok(isAllowedEventName('dry_text_card_downloaded'), 'dry_text download event must be registered');
  assert.ok(isAllowedEventName('dry_text_card_shared'), 'dry_text share event must be registered');
  assert.ok(isAllowedEventName('dry_text_link_copied'), 'dry_text link copy event must be registered');
});

test('share URL uses src=share_card for attribution', () => {
  const { SITE_URL } = require('../lib/site');
  const component = source('components/ScoreCard.tsx');
  
  // Check that share URLs use the unified src=share_card parameter
  assert.match(component, /src=share_card/, 'share URL must use src=share_card for attribution');
  
  // Verify SITE_URL is used for consistent branding
  assert.match(component, /SITE_URL/, 'share URL must use SITE_URL constant');
});

test('share fallback does not count copy-link as a share event', () => {
  const component = source('components/ScoreCard.tsx');
  
  // The final fallback (clipboard copy) should track link_copied, not card_shared
  // Find the fallback section and verify it tracks differently
  const fallbackSection = component.slice(
    component.indexOf('// Final fallback'),
    component.indexOf('const copyLink')
  );
  
  assert.match(fallbackSection, /link_copied/, 'fallback must track as link_copied');
  // Check the actual track() call doesn't use card_shared event
  assert.doesNotMatch(fallbackSection, /track\([^)]*card_shared/, 'fallback track() must not use card_shared');
});

test('share cancellation (AbortError) is not tracked', () => {
  const component = source('components/ScoreCard.tsx');
  
  // AbortError should return early without tracking
  const shareSection = component.slice(
    component.indexOf('const shareCard'),
    component.indexOf('const copyLink')
  );
  
  // Count AbortError handlers - should have 2 (one for image share, one for link share)
  const abortHandlers = (shareSection.match(/AbortError/g) || []).length;
  assert.ok(abortHandlers >= 2, 'must handle AbortError for both image and link share');
  
  // Each AbortError handler should return without tracking
  assert.match(shareSection, /AbortError[\s\S]*?return;[\s\S]*?AbortError[\s\S]*?return;/,
    'AbortError handlers must return early without tracking');
});

test('share text and URL are not duplicated in payload', () => {
  const component = source('components/ScoreCard.tsx');
  
  // When using native share with both text and url fields, the URL should not be in the text
  // Look for shareTextOnly being used (without URL appended)
  assert.match(component, /shareTextOnly/, 'must use separate text and url fields');
  
  // The share data should use text and url as separate fields
  assert.match(component, /text:\s*shareTextOnly,?\s*\n\s*url:\s*shareUrl/,
    'share payload must have separate text and url fields');
});

test('card canvas dimensions are 1080x1920 (9:16 story format)', () => {
  const component = source('components/ScoreCard.tsx');
  
  assert.match(component, /width\s*=\s*1080/, 'canvas width must be 1080');
  assert.match(component, /height\s*=\s*1920/, 'canvas height must be 1920');
});

test('card export never includes user messages or AI commentary', () => {
  const component = source('components/ScoreCard.tsx');
  
  // The generateCardBlob function should have a privacy comment
  assert.match(component, /Privacy.*only export.*score|never.*messages/i,
    'export function must have privacy comment');
  
  // The canvas drawing should not reference thread content or AI commentary
  const exportSection = component.slice(
    component.indexOf('const generateCardBlob'),
    component.indexOf('const downloadCard')
  );
  
  assert.doesNotMatch(exportSection, /result\.whatWorks/,
    'export must not include whatWorks AI commentary');
  assert.doesNotMatch(exportSection, /result\.biggestRisk/,
    'export must not include biggestRisk AI commentary');
  assert.doesNotMatch(exportSection, /result\.flags/,
    'export must not include flags');
  assert.doesNotMatch(exportSection, /thread\[/,
    'export must not iterate over thread messages');
});

test('scale explainer text matches between cooked and dry-text', () => {
  const component = source('components/ScoreCard.tsx');
  
  // Both tools should have scale explainers showing direction
  assert.match(component, /0 = fully cooked.*100 = totally safe/,
    'cooked scale must explain low=bad, high=good');
  assert.match(component, /0 = bone dry.*100 = high interest/,
    'dry-text scale must explain low=bad, high=good');
});

test('cooked and dry-text pages link to main reply generator', () => {
  const cookedClient = source('app/cooked/cooked-client.tsx');
  const dryTextClient = source('app/dry-text-score/dry-text-client.tsx');

  assert.match(cookedClient, /Fix this thread/);
  assert.doesNotMatch(cookedClient, /prefill=/);
  assert.match(cookedClient, /onNavigate=\{transfer\}/);
  assert.match(dryTextClient, /Fix this thread/);
  assert.doesNotMatch(dryTextClient, /prefill=/);
  assert.match(dryTextClient, /onNavigate=\{transfer\}/);
});
