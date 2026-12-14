import test from 'node:test';
import assert from 'node:assert/strict';
import { coachMode, chooseEngine } from '../lib/coach-routing';
import { diversify, similarReply, weightedScore } from '../lib/reply-diversity';
import { summarizeLearning } from '../lib/coach-profile';

test('quality scores respect weights and reject incomplete or invalid ratings', () => {
  assert.equal(weightedScore([100, 100, 100, 0, 0, 0]), 70);
  assert.equal(weightedScore([100, 90]), null);
  assert.equal(weightedScore([100, 90, 102, 40, 50, 60]), null);
});

test('mode selection cannot grant paid analysis to a free account', () => {
  assert.equal(coachMode('deep'), 'auto');
  assert.equal(chooseEngine('thinking', false, 'long conversation', true), 'preview');
  assert.equal(chooseEngine('auto', false, 'argument', true), 'fast');
  assert.equal(chooseEngine('instant', true, 'argument', true), 'fast');
  assert.equal(chooseEngine('auto', true, 'wyd'), 'fast');
  assert.equal(chooseEngine('auto', true, 'make that shorter'), 'fast');
  assert.equal(chooseEngine('auto', true, 'I am not ready for anything serious'), 'verified');
  assert.equal(chooseEngine('thinking', true, 'ok'), 'verified');
  assert.equal(chooseEngine('auto', true, 'conversation', true), 'deep');
});

test('replaces the overlapping acknowledgment from the live audit without changing other drafts', () => {
  const shorter = 'Thanks for being upfront. I had fun too.';
  const softer = 'I enjoyed last night, and I appreciate you being honest about where you’re at.';
  const spicier = 'What does casual mean to you?';
  const reserve = 'Let me think about what I want.';
  assert.deepEqual(diversify({ shorter, spicier, softer, reserve }), { shorter, spicier, softer: reserve });
  assert.deepEqual(diversify({ shorter, spicier, reserve }, [shorter]), { shorter: reserve, spicier });
  assert.equal(similarReply('I want to meet', 'I do not want to meet'), false);
  assert.equal(similarReply('Free tonight?', 'Free tonight.'), false);
});

test('one selection counts once for style and once for outcomes', () => {
  const rows = ['copied','edited','sent_confirmed','outcome_reported','outcome_reported','outcome_reported'].map(event_type => ({
    event_type, reply_id: 'same', tone: 'warm', outcome: 'got_reply', style_signals: { word_count: 7 },
  }));
  assert.equal(summarizeLearning(rows).style, null);
  assert.equal(summarizeLearning(rows).works, null);
});
