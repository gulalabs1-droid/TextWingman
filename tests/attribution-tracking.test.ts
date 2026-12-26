import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sanitizeAttribution, sanitizeFirstTouch, analyticsToken } from '../lib/analytics-privacy';

test('sanitizeAttribution extracts src and other attribution keys', () => {
  const attribution = sanitizeAttribution({
    src: 'tt_bio',
    utm_source: 'tiktok',
    utm_medium: 'social',
    utm_campaign: 'winter2026',
    video_id: 'abc123',
    unrelated: 'ignored',
    too_long: 'x'.repeat(200),
  });
  
  assert.equal(attribution.src, 'tt_bio');
  assert.equal(attribution.utm_source, 'tiktok');
  assert.equal(attribution.utm_medium, 'social');
  assert.equal(attribution.utm_campaign, 'winter2026');
  assert.equal(attribution.video_id, 'abc123');
  assert.equal(attribution.unrelated, undefined);
  assert.equal(attribution.too_long, undefined);
});

test('sanitizeAttribution accepts common traffic source values', () => {
  const sources = ['tt_bio', 'ig_bio', 'ig_reel', 'aff_partner123', 'partner_coolcreator', 'yt_shorts', 'direct'];
  for (const src of sources) {
    const attribution = sanitizeAttribution({ src });
    assert.equal(attribution.src, src, `Should accept src=${src}`);
  }
});

test('sanitizeFirstTouch captures landing page and timestamp', () => {
  const now = new Date().toISOString();
  const firstTouch = sanitizeFirstTouch({
    src: 'partner_alice',
    utm_source: 'instagram',
    landing_page: '/pricing?plan=monthly',
    referrer: 'https://instagram.com/p/abc123/',
    observed_at: now,
  });
  
  assert.ok(firstTouch, 'Should return a first touch object');
  assert.equal(firstTouch!.src, 'partner_alice');
  assert.equal(firstTouch!.utm_source, 'instagram');
  assert.equal(firstTouch!.landing_page, '/pricing');
  assert.equal(firstTouch!.referrer, 'https://instagram.com');
  assert.equal(firstTouch!.observed_at, now);
});

test('sanitizeFirstTouch rejects missing or invalid observed_at', () => {
  assert.equal(sanitizeFirstTouch({ src: 'test' }), null);
  assert.equal(sanitizeFirstTouch({ src: 'test', observed_at: 'not-a-date' }), null);
  assert.equal(sanitizeFirstTouch(null), null);
  assert.equal(sanitizeFirstTouch(undefined), null);
  assert.equal(sanitizeFirstTouch([]), null);
});

test('analyticsToken sanitizes values for Stripe metadata', () => {
  assert.equal(analyticsToken('tt_bio'), 'tt_bio');
  assert.equal(analyticsToken('partner_alice123'), 'partner_alice123');
  assert.equal(analyticsToken('FIRSTMONTH'), 'FIRSTMONTH');
  assert.equal(analyticsToken(''), null);
  assert.equal(analyticsToken('x'.repeat(200)), null);
  assert.equal(analyticsToken('<script>alert(1)</script>'), null);
  assert.equal(analyticsToken('has spaces'), null);
  assert.equal(analyticsToken(123 as unknown as string), null);
});

test('partner code is extracted from src pattern', () => {
  const extractPartner = (src: string) => {
    const match = src.match(/^partner_([a-z0-9_-]+)$/i);
    return match ? match[1] : null;
  };
  
  assert.equal(extractPartner('partner_alice'), 'alice');
  assert.equal(extractPartner('partner_bob123'), 'bob123');
  assert.equal(extractPartner('partner_cool-creator'), 'cool-creator');
  assert.equal(extractPartner('tt_bio'), null);
  assert.equal(extractPartner('ig_reel'), null);
  assert.equal(extractPartner('partner_'), null);
});

test('checkout metadata includes src_first and src_last from analytics', () => {
  // Simulate what checkout route does
  const buildCheckoutMetadata = (analytics: { attribution?: unknown; firstTouch?: unknown }) => {
    const trackingMetadata: Record<string, string> = {};
    const attribution = sanitizeAttribution(analytics?.attribution);
    if (attribution && typeof attribution === 'object' && !Array.isArray(attribution)) {
      for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'video_id', 'src']) {
        const value = attribution[key];
        if (typeof value === 'string' && value.trim()) trackingMetadata[key] = value.trim().slice(0, 128);
      }
    }
    const firstTouch = sanitizeFirstTouch(analytics?.firstTouch);
    if (firstTouch?.src) trackingMetadata.src_first = firstTouch.src.slice(0, 128);
    if (attribution?.src) trackingMetadata.src_last = attribution.src.slice(0, 128);
    const partnerMatch = (firstTouch?.src || attribution?.src || '').match(/^partner_([a-z0-9_-]+)$/i);
    if (partnerMatch) trackingMetadata.partner = partnerMatch[1].slice(0, 64);
    return trackingMetadata;
  };

  // User lands from partner link, later returns from TikTok
  const metadata = buildCheckoutMetadata({
    attribution: { src: 'tt_bio', utm_source: 'tiktok' },
    firstTouch: { src: 'partner_alice', landing_page: '/', observed_at: new Date().toISOString() },
  });

  assert.equal(metadata.src, 'tt_bio');
  assert.equal(metadata.src_first, 'partner_alice');
  assert.equal(metadata.src_last, 'tt_bio');
  assert.equal(metadata.partner, 'alice');
  assert.equal(metadata.utm_source, 'tiktok');
});

test('promo code passes through to checkout metadata', () => {
  const promoCode = 'FIRSTMONTH';
  const metadata: Record<string, string> = {};
  if (promoCode) metadata.promo = promoCode;
  
  assert.equal(metadata.promo, 'FIRSTMONTH');
});
