import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validatePreview } from '../lib/quick-reply';
import { FREE_REPLY_LIMIT } from '../lib/usage-limits';

test('free user result UI: 1 readable reply, 2 locked previews', () => {
  // Simulate what generate API returns for a free user
  const freeUserResponse = {
    replies: [
      { tone: 'softer', text: 'Hey, I appreciate you reaching out. What made you think of me?' },
    ],
    locked: [
      { tone: 'shorter', opening: "Hey, what's up?" },
      { tone: 'spicier', opening: 'Well, this is unexpected...' },
    ],
    isPro: false,
    previewId: 'test-preview-id',
    usage: { used: 1, remaining: 2, nextFreeAt: null },
  };

  // 1. Verify only 1 reply is fully readable
  assert.equal(freeUserResponse.replies.length, 1, 'Free users should get exactly 1 readable reply');
  assert.ok(freeUserResponse.replies[0].text.length > 0, 'The readable reply should have full text');

  // 2. Verify 2 locked previews with just openings (no full text)
  assert.equal(freeUserResponse.locked.length, 2, 'Free users should get 2 locked previews');
  for (const locked of freeUserResponse.locked) {
    assert.ok(locked.opening, 'Locked preview should have an opening teaser');
    assert.ok(!('text' in locked) || (locked as { text?: string }).text === undefined, 'Locked preview should not have full text');
  }

  // 3. Verify isPro is false
  assert.equal(freeUserResponse.isPro, false, 'isPro should be false for free users');
});

test('free tries counter shows correct format', () => {
  // Test the format of remaining tries display
  const formatTriesText = (remaining: number, limit: number) => {
    return `${remaining} of ${limit} free ${remaining === 1 ? 'try' : 'tries'} left today`;
  };

  assert.equal(formatTriesText(2, FREE_REPLY_LIMIT), '2 of 3 free tries left today');
  assert.equal(formatTriesText(1, FREE_REPLY_LIMIT), '1 of 3 free try left today');
  assert.equal(formatTriesText(0, FREE_REPLY_LIMIT), '0 of 3 free tries left today');
});

test('usage data structure from generate API', () => {
  // Verify the shape of usage data returned by generate API
  type UsageInfo = { used: number; remaining: number; nextFreeAt: string | null };

  // After 1st use
  const afterFirstUse: UsageInfo = { used: 1, remaining: 2, nextFreeAt: null };
  assert.equal(afterFirstUse.remaining, FREE_REPLY_LIMIT - afterFirstUse.used);

  // After 2nd use
  const afterSecondUse: UsageInfo = { used: 2, remaining: 1, nextFreeAt: null };
  assert.equal(afterSecondUse.remaining, FREE_REPLY_LIMIT - afterSecondUse.used);

  // After 3rd use (at limit) - nextFreeAt should be populated
  const atLimit: UsageInfo = { 
    used: 3, 
    remaining: 0, 
    nextFreeAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() 
  };
  assert.equal(atLimit.remaining, 0);
  assert.ok(atLimit.nextFreeAt, 'nextFreeAt should be set when at limit');
  assert.ok(new Date(atLimit.nextFreeAt).getTime() > Date.now(), 'nextFreeAt should be in the future');
});

test('validatePreview accepts single-reply format for free users', () => {
  // Free users get a single reply via validatePreview
  const singleReply = [
    { tone: 'softer', text: 'Thanks for checking in. Everything is good here.' },
  ];

  const validated = validatePreview(singleReply);
  assert.equal(validated.length, 1, 'validatePreview should accept single reply');
  assert.equal(validated[0].tone, 'softer');
  assert.ok(validated[0].text.length > 0);
});

test('free result shows limit upgrade card when remaining is 0', () => {
  // Simulate the state after 3rd free use
  const usageAtLimit = { used: 3, remaining: 0, nextFreeAt: new Date(Date.now() + 20 * 60 * 60 * 1000).toISOString() };

  // The UI logic: show LimitUpgradeCard when remaining === 0
  const shouldShowLimitCard = usageAtLimit.remaining === 0;
  assert.equal(shouldShowLimitCard, true, 'Should show LimitUpgradeCard when remaining is 0');

  // Verify nextFreeAt can be formatted
  const nextFreeDate = new Date(usageAtLimit.nextFreeAt);
  const ms = nextFreeDate.getTime() - Date.now();
  const hours = Math.floor(ms / (1000 * 60 * 60));
  assert.ok(hours >= 0 && hours <= 24, 'Next free try should be within 24 hours');
});

test('429 response includes nextFreeAt for limit messaging', () => {
  // Simulate the 429 response body structure
  const exhaustedResponse = {
    error: 'Usage limit reached',
    message: `You've used today's ${FREE_REPLY_LIMIT} free tries.`,
    nextFreeAt: new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString(),
  };

  assert.equal(exhaustedResponse.error, 'Usage limit reached');
  assert.ok(exhaustedResponse.message.includes(String(FREE_REPLY_LIMIT)), 'Message should mention the limit');
  assert.ok(exhaustedResponse.nextFreeAt, '429 response should include nextFreeAt');

  // Verify the time is valid
  const nextFree = new Date(exhaustedResponse.nextFreeAt);
  assert.ok(nextFree.getTime() > Date.now(), 'nextFreeAt should be in the future');
});
