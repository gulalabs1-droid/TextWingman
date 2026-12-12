import test from 'node:test';
import assert from 'node:assert/strict';
import { fictionalReplyScenarios } from './fixtures/fictional-reply-scenarios';
import { replySafetyInstructions } from '../lib/reply-safety';

test('the reusable evaluation set contains 100 distinct fictional scenarios', () => {
  const groups = Object.values(fictionalReplyScenarios);
  const messages = groups.flatMap(group => [...group]);
  assert.equal(groups.length, 10);
  assert.ok(groups.every(group => group.length === 10));
  assert.equal(messages.length, 100);
  assert.equal(new Set(messages.map(message => message.toLowerCase())).size, 100);
});

test('explicit no-contact and no-repeat-meeting boundaries get the safety override', () => {
  for (const message of [
    'Please stop texting me.',
    'I need some space.',
    'I do not want to talk anymore.',
    'I do not want to meet you again.',
    'Leave me alone.',
  ]) {
    assert.match(replySafetyInstructions(message), /BOUNDARY OVERRIDE/);
  }
});
