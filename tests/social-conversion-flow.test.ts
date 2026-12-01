import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

const composer = readFileSync(resolve(process.cwd(), 'components/QuickReplyComposer.tsx'), 'utf8');

test('the social composer discloses AI processing without implying the message stays local', () => {
  assert.match(composer, /Your message is sent to OpenAI to generate replies/);
  assert.match(composer, /href="\/privacy"/);
  assert.doesNotMatch(composer, /Your message stays here/);
});

test('the primary reply action and results precede discovery content', () => {
  const replyAction = composer.indexOf('onClick={handlePasteSubmit}');
  const screenshotAction = composer.indexOf("track('screenshot_upload_clicked', { source });", replyAction);
  const results = composer.indexOf('ref={resultsRef}');
  const discovery = composer.indexOf("embedded ? 'From our videos' : 'From the videos'");
  const court = composer.indexOf('Visit Wingman Court');
  assert.ok(replyAction >= 0 && screenshotAction > replyAction, 'reply action should come before screenshot upload');
  assert.ok(results >= 0 && discovery > results, 'results should come before video suggestions');
  assert.ok(court > results, 'Court should not distract from the first reply');
});
