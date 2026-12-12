import assert from 'node:assert/strict';
import test from 'node:test';
import { redirectToReplyStudio, replyLandingUrl } from '../lib/social-landing';

test('social entry routes preserve campaign parameters without inventing a source', () => {
  const destination = replyLandingUrl('https://textwingman.app/instagram?utm_source=instagram&utm_content=tw-42');
  assert.equal(destination.toString(), 'https://textwingman.app/tiktok?utm_source=instagram&utm_content=tw-42');
  assert.equal(replyLandingUrl('https://textwingman.app/youtube').toString(), 'https://textwingman.app/tiktok');
  const response = redirectToReplyStudio(new Request('https://textwingman.app/try?utm_source=x'));
  assert.equal(response.status, 307);
  assert.equal(response.headers.get('location'), 'https://textwingman.app/tiktok?utm_source=x');
});
