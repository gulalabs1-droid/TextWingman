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

test('ScoreCard component supports both tool types', () => {
  const component = source('components/ScoreCard.tsx');
  assert.match(component, /type: 'cooked' \| 'dry-text'/);
  assert.match(component, /textwingman\.app/);
  
  const exporter = component.slice(component.indexOf('const generateCardBlob'), component.indexOf('const downloadCard'));
  assert.match(exporter, /width = 1080/);
  assert.match(exporter, /height = 1920/);
  assert.doesNotMatch(exporter, /msg\.text|thread\./);
});

test('ScoreCard displays scale explainer and share CTA', () => {
  const component = source('components/ScoreCard.tsx');
  assert.match(component, /0 = fully cooked.*100 = totally safe/);
  assert.match(component, /0 = bone dry.*100 = high interest/);
  assert.match(component, /Score your own thread at/);
  assert.match(component, /textwingman\.app/);
  assert.match(component, /\/cooked.*\/dry-text-score/);
});

test('ScoreCard has Share button and tracks shares/downloads separately', () => {
  const component = source('components/ScoreCard.tsx');
  assert.match(component, /<Share2/);
  assert.match(component, /<Download/);
  assert.match(component, /_card_downloaded/);
  assert.match(component, /_card_shared/);
});

test('ScoreCard share uses src parameter for attribution', () => {
  const component = source('components/ScoreCard.tsx');
  assert.match(component, /src=cooked_share/);
  assert.match(component, /src=dry_text_share/);
});

test('ScoreCard handles share cancellation gracefully', () => {
  const component = source('components/ScoreCard.tsx');
  assert.match(component, /AbortError/);
});

test('ScoreCard share fallback copies link when native share unavailable', () => {
  const component = source('components/ScoreCard.tsx');
  assert.match(component, /navigator\.clipboard\.writeText/);
  assert.match(component, /copy_link/);
});

test('ScoreCard never includes user messages in export', () => {
  const component = source('components/ScoreCard.tsx');
  const exportFn = component.slice(component.indexOf('const generateCardBlob'), component.indexOf('const downloadCard'));
  assert.doesNotMatch(exportFn, /result\.whatWorks|result\.biggestRisk|result\.flags|thread\[/);
  assert.match(component, /only export the numeric score|never.*messages/i);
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
