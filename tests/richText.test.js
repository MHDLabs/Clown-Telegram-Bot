import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRichHtml } from '../tgcloud/lib/richText.js';

test('converts source newlines to explicit Rich HTML line breaks', () => {
  assert.equal(normalizeRichHtml('first\nsecond'), 'first<br>second');
  assert.equal(normalizeRichHtml('first\n\nsecond'), 'first<br><br>second');
});

test('normalizes Windows and legacy carriage-return line endings', () => {
  assert.equal(normalizeRichHtml('first\r\nsecond\rthird'), 'first<br>second<br>third');
});

test('preserves existing Rich HTML markup and handles empty values', () => {
  assert.equal(normalizeRichHtml('<b>bold</b>\n<i>italic</i>'), '<b>bold</b><br><i>italic</i>');
  assert.equal(normalizeRichHtml(null), '');
  assert.equal(normalizeRichHtml(undefined), '');
});
