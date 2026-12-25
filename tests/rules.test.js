import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDigits,
  normalizeTriggerText,
  triggerAction,
  parsePage,
  parseCooldown,
  rankDecoration,
  commandFromText,
  localeForUser,
  escapeHtml,
} from '../tgcloud/lib/text.js';

test('normalizes Persian and Arabic numerals', () => {
  assert.equal(normalizeDigits('۱۲۳٤۵'), '12345');
});

test('matches text triggers without punctuation or direction marks', () => {
  assert.equal(triggerAction('‏🤡!'), 'clown');
  assert.equal(triggerAction('آدم عاقل؟'), 'unclown');
  assert.equal(triggerAction('hello'), null);
  assert.equal(normalizeTriggerText(' CLown. '), 'clown');
});

test('validates pagination at boundaries', () => {
  assert.equal(parsePage('0'), 0);
  assert.equal(parsePage('۱۲'), 12);
  assert.equal(parsePage('-1'), null);
  assert.equal(parsePage('100001'), null);
  assert.equal(parsePage('1.5'), null);
});

test('validates cooldown minutes', () => {
  assert.equal(parseCooldown('۰'), 0);
  assert.equal(parseCooldown('60'), 60);
  assert.equal(parseCooldown('61'), null);
  assert.equal(parseCooldown('-1'), null);
  assert.equal(parseCooldown('one'), null);
});

test('decorates the first three ranks', () => {
  assert.equal(rankDecoration(1), '👑 🥇');
  assert.equal(rankDecoration(2), '🥈');
  assert.equal(rankDecoration(3), '🥉');
  assert.equal(rankDecoration(4), '#4');
});

test('parses commands and ignores commands for another bot', () => {
  assert.deepEqual(commandFromText('/clown@MyBot extra', 'MyBot'), { name: 'clown', args: 'extra' });
  assert.equal(commandFromText('/clown@OtherBot', 'MyBot'), null);
  assert.equal(commandFromText('hello', 'MyBot'), null);
});

test('uses saved language before Telegram language', () => {
  assert.equal(localeForUser('fa', 'en'), 'fa');
  assert.equal(localeForUser(null, 'en-US'), 'en');
  assert.equal(localeForUser(null, 'de'), 'fa');
});

test('escapes user-controlled Rich Message text', () => {
  assert.equal(escapeHtml("<x a=\"b\">&'"), '&lt;x a=&quot;b&quot;&gt;&amp;&#39;');
});
