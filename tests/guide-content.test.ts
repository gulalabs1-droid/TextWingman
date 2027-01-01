import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEO_GUIDES, getGuideBySlug, getRelatedGuides } from '../lib/seo-guides';
import { isAllowedEventName } from '../lib/analytics-events';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('each published guide remains discoverable with complete article content', () => {
  assert.deepEqual(SEO_GUIDES.map(guide => guide.slug).sort(), [
    'ask-someone-out-over-text',
    'cancelled-plans-last-minute',
    'double-texting',
    'dry-texter',
    'ex-texted-back',
    'first-message-dating-app',
    'goodnight-text',
    'he-hasnt-texted-back',
    'how-to-flirt-over-text',
    'how-to-respond-to-k',
    'how-to-respond-to-ok',
    'left-on-read',
    'lol-response',
    'maybe-text',
    'one-word-replies',
    'reply-to-can-we-talk',
    'reply-to-good-morning-beautiful',
    'reply-to-good-morning-text',
    'reply-to-goodnight',
    'reply-to-hey-stranger',
    'reply-to-im-fine',
    'reply-to-nm',
    'reply-to-what-are-you-doing',
    'reply-to-wyd-tonight',
    'reply-to-youre-cute',
    'reply-when-she-says-thank-you',
    'respond-to-gn',
    'respond-to-hbu',
    'respond-to-hey',
    'respond-to-how-are-you-text',
    'respond-to-how-was-your-day',
    'respond-to-i-had-a-great-time',
    'respond-to-i-like-you',
    'respond-to-i-miss-you',
    'respond-to-im-bored',
    'respond-to-nice-to-meet-you',
    'respond-to-nothing-much',
    'respond-to-sorry-i-fell-asleep',
    'respond-to-sup',
    'respond-to-sweet-dreams',
    'respond-to-what-are-you-up-to',
    'respond-to-what-do-you-do-for-fun',
    'respond-to-whats-up',
    'respond-to-youre-funny',
    'respond-when-she-says-youre-sweet',
    'revive-dead-conversation',
    'sent-too-long-a-text',
    'she-said-shes-busy',
    'she-says-she-needs-space',
    'we-need-to-talk-text',
    'what-does-hahaha-yeah-mean',
    'what-to-say-after-first-date',
    'what-to-say-if-she-says-haha',
    'what-to-say-when-she-says-tell-me-more-about-you',
    'what-to-say-when-she-says-we-should-hang-out-sometime',
    'wyd-text',
  ]);
  assert.equal(new Set(SEO_GUIDES.map(guide => guide.slug)).size, SEO_GUIDES.length);
  for (const guide of SEO_GUIDES) {
    assert.equal(getGuideBySlug(guide.slug), guide);
    assert.ok(guide.title && guide.metaTitle && guide.metaDescription && guide.theirMessage);
    assert.ok(guide.goodReplies.length >= 3, guide.slug);
    for (const reply of guide.goodReplies) {
      assert.ok(reply.text.trim() && reply.tone.trim() && reply.why.trim(), guide.slug);
    }
    assert.ok(guide.tips.length > 0);
  }
  assert.equal(getGuideBySlug('not-a-guide'), undefined);
});

test('getRelatedGuides returns related guides preferring explicit relatedSlugs', () => {
  const related = getRelatedGuides('how-to-respond-to-ok', 4);
  assert.equal(related.length, 4);
  assert.ok(related.every(g => g.slug !== 'how-to-respond-to-ok'));
  const okGuide = getGuideBySlug('how-to-respond-to-ok');
  if (okGuide?.relatedSlugs) {
    for (const slug of okGuide.relatedSlugs.slice(0, 4)) {
      assert.ok(related.some(g => g.slug === slug), `related should include ${slug}`);
    }
  }
});

test('the sitemap lists the guides index and every published guide', async () => {
  const { default: sitemap } = await import('../app/sitemap');
  const urls = sitemap().map(entry => entry.url);
  assert.ok(urls.some(url => url.endsWith('/guides')));
  for (const guide of SEO_GUIDES) assert.ok(urls.some(url => url.endsWith(`/guides/${guide.slug}`)), guide.slug);
});

test('guide links use src param for attribution and record the guide click', () => {
  const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
  for (const path of ['app/guides/page.tsx', 'app/guides/[slug]/page.tsx', 'components/GuideCta.tsx']) {
    assert.doesNotMatch(source(path), /utm_source=seo/, path);
  }
  assert.match(source('components/GuideCta.tsx'), /href=\{\`\/\?src=guide-\$\{guide\}\`\}/);
  assert.match(source('components/GuideCta.tsx'), /track\('guide_cta_click', \{ guide_slug: guide \}\)/);
  assert.equal(isAllowedEventName('guide_cta_click'), true);
});
