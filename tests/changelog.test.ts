import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHANGELOG, CURRENT_VERSION, LATEST_UPDATE } from '../lib/changelog';

test('the latest release notes describe the Weekend Pass', () => {
  assert.equal(CURRENT_VERSION, '4.12.0');
  assert.equal(LATEST_UPDATE, CHANGELOG[0]);
  assert.equal(LATEST_UPDATE.date, '2026-12-12');
  assert.ok(LATEST_UPDATE.description.includes('$3.99'));
  assert.match(LATEST_UPDATE.highlights.join(' '), /72 hours start at payment.*without another charge/i);
});

test('Coach release notes preserve privacy and permissions information', () => {
  const notes = CHANGELOG.find(entry => entry.version === '4.11.0')!.highlights.join(' ');
  assert.match(notes, /same browser/i);
  assert.match(notes, /supported browsers.*microphone permission/i);
  assert.match(notes, /AI provider.*not saved in your chats/i);
  assert.match(notes, /three uses per rolling 24 hours/i);
});
