import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHANGELOG, CURRENT_VERSION, LATEST_UPDATE } from '../lib/changelog';

test('the latest release notes describe the new pricing', () => {
  assert.equal(CURRENT_VERSION, '5.3.0');
  assert.equal(LATEST_UPDATE, CHANGELOG[0]);
  assert.equal(LATEST_UPDATE.date, '2026-12-28');
  assert.match(LATEST_UPDATE.highlights.join(" "), /3 free tries.*7-day pass.*\$4\.99/);
  assert.match(CHANGELOG.find(entry => entry.version === '5.2.0')!.highlights.join(" "), /Family.*iPhone.*7-day pass/);
  assert.match(CHANGELOG.find(entry => entry.version === '5.1.0')!.description, /three uses per rolling 24 hours/);
  assert.match(CHANGELOG.find(entry => entry.version === '5.0.0')!.description, /Instant, Auto or Thinking/);
  assert.match(CHANGELOG.find(entry => entry.version === '4.13.0')!.highlights.join(' '), /without using a free reply/);
  const pass = CHANGELOG.find(entry => entry.version === '4.12.0')!;
  assert.ok(pass.description.includes('$4.99'));
  assert.match(pass.highlights.join(' '), /7 days start at payment.*without another charge/i);
});

test('Coach release notes preserve privacy and permissions information', () => {
  const notes = CHANGELOG.find(entry => entry.version === '4.11.0')!.highlights.join(' ');
  assert.match(notes, /same browser/i);
  assert.match(notes, /supported browsers.*microphone permission/i);
  assert.match(notes, /AI provider.*not saved in your chats/i);
  assert.match(notes, /three uses per rolling 24 hours/i);
});
