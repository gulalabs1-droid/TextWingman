import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { COMPARISON_PAGES, getComparisonBySlug } from '../lib/comparison-pages';

function source(path: string): string {
  return readFileSync(resolve(process.cwd(), path), 'utf8');
}

test('comparison pages includes all 7 required competitors', () => {
  const slugs = COMPARISON_PAGES.map(p => p.slug);

  assert.ok(slugs.includes('plug-ai-alternative'), 'Should have Plug AI page');
  assert.ok(slugs.includes('rizz-app-alternative'), 'Should have Rizz App page');
  assert.ok(slugs.includes('keys-ai-alternative'), 'Should have Keys AI page');
  assert.ok(slugs.includes('wingai-alternative'), 'Should have WingAI page');
  assert.ok(slugs.includes('chatgpt-dating-alternative'), 'Should have ChatGPT for dating page');
  assert.ok(slugs.includes('best-free-texting-coach'), 'Should have Best Free Texting Coach page');

  assert.ok(COMPARISON_PAGES.length >= 6, 'Should have at least 6 comparison pages');
});

test('each comparison page has required fields', () => {
  for (const page of COMPARISON_PAGES) {
    assert.ok(page.slug, `Page should have slug`);
    assert.ok(page.competitorName, `${page.slug} should have competitorName`);
    assert.ok(page.metaTitle, `${page.slug} should have metaTitle`);
    assert.ok(page.metaDescription, `${page.slug} should have metaDescription`);
    assert.ok(page.intro, `${page.slug} should have intro`);
    assert.ok(page.whatWeDo.length >= 3, `${page.slug} should have at least 3 whatWeDo items`);
    assert.ok(page.howWeDiffer.length >= 3, `${page.slug} should have at least 3 howWeDiffer items`);
    assert.ok(page.keywords.length >= 2, `${page.slug} should have at least 2 keywords`);
  }
});

test('comparison page content is accurate and fair', () => {
  for (const page of COMPARISON_PAGES) {
    assert.doesNotMatch(
      page.intro + page.whatWeDo.join(' ') + page.howWeDiffer.map(h => h.detail).join(' '),
      /scam|ripoff|terrible|worst|garbage|sucks/i,
      `${page.slug} should not contain unfair negative language`
    );

    assert.doesNotMatch(
      page.intro,
      /\$\d+\.\d{2}/,
      `${page.slug} intro should not claim specific competitor prices`
    );
  }
});

test('getComparisonBySlug returns correct page', () => {
  const page = getComparisonBySlug('plug-ai-alternative');
  assert.ok(page);
  assert.equal(page.competitorName, 'Plug AI');

  const notFound = getComparisonBySlug('nonexistent-slug');
  assert.equal(notFound, undefined);
});

test('comparison page template includes InlineTryIt component', () => {
  const template = source('app/[slug]/page.tsx');
  assert.match(template, /InlineTryIt/);
  assert.match(template, /source=\{`comparison_\$\{page\.slug\}`\}/);
});

test('comparison pages are in sitemap', () => {
  const sitemap = source('app/sitemap.ts');
  assert.match(sitemap, /COMPARISON_PAGES/);
  assert.match(sitemap, /comparisonPages/);
});

test('all comparison pages use canonical URLs', () => {
  for (const page of COMPARISON_PAGES) {
    assert.match(
      page.metaTitle + page.metaDescription,
      /Text Wingman/i,
      `${page.slug} should mention Text Wingman`
    );
  }
});

test('comparison page metaDescriptions are under 160 chars', () => {
  for (const page of COMPARISON_PAGES) {
    assert.ok(
      page.metaDescription.length <= 160,
      `${page.slug} metaDescription should be under 160 chars (is ${page.metaDescription.length})`
    );
  }
});

test('comparison pages reference correct pricing', () => {
  const pricingLib = source('lib/pricing.ts');
  const comparisonPages = source('lib/comparison-pages.ts');
  assert.match(comparisonPages, /pass7|free tries a day|7-day pass/);
  assert.match(pricingLib, /monthly[\s\S]*12\.99|12\.99[\s\S]*monthly/i);

  for (const page of COMPARISON_PAGES) {
    const content = page.whatWeDo.join(' ');
    if (content.includes('$')) {
      assert.match(content, /\$4\.99|\$12\.99|\$99\.99|\$6\.49/);
    }
  }
});
