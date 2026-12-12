import assert from 'node:assert/strict';
import test from 'node:test';
import { creativeFromContent, growthSincePrevious, perThousand, verifiedMetric } from '../lib/growth-metrics';

test('unavailable billing is unknown rather than zero', () => {
  assert.equal(verifiedMetric(0, false), null);
  assert.equal(verifiedMetric(0, true), 0);
  assert.equal(perThousand(null, 1000), null);
  assert.equal(perThousand(2, 1000), 2);
  assert.equal(perThousand(2, 0), null);
});

test('growth from a zero baseline is not a fabricated percentage', () => {
  assert.equal(growthSincePrevious(3, 0), null);
  assert.equal(growthSincePrevious(3, 2), 50);
});

test('campaign content is attributed to a creative only when identifiable', () => {
  const known = new Set(['product01']);
  assert.equal(creativeFromContent('product01', known), 'product01');
  assert.equal(creativeFromContent('tw-123', known), 'tw-123');
  assert.equal(creativeFromContent('morning', known), null);
});
