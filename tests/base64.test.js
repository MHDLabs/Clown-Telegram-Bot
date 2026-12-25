import test from 'node:test';
import assert from 'node:assert/strict';
import { base64ToBytes, bytesToBase64 } from '../tgcloud/lib/base64.js';

test('encodes and decodes empty and boundary-sized byte arrays', () => {
  for (const source of [
    new Uint8Array([]),
    new Uint8Array([0]),
    new Uint8Array([0, 1]),
    new Uint8Array([0, 1, 2]),
    new Uint8Array([0, 1, 2, 3]),
    Uint8Array.from({ length: 256 }, (_, index) => index),
  ]) {
    assert.deepEqual(base64ToBytes(bytesToBase64(source)), source);
  }
});

test('encodes and decodes data across multiple encoder blocks', () => {
  const source = Uint8Array.from({ length: 100_003 }, (_, index) => (index * 37) & 255);
  assert.deepEqual(base64ToBytes(bytesToBase64(source)), source);
});

test('rejects malformed or non-canonical Base64 input', () => {
  for (const value of ['A', 'AA=A', 'AA==AAAA', 'AB==', 'AAB=', '!!!!']) {
    assert.throws(() => base64ToBytes(value), /Base64/);
  }
});

test('requires Uint8Array input for encoding', () => {
  assert.throws(() => bytesToBase64([1, 2, 3]), /Uint8Array/);
});
