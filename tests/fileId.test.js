import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractLegacyMediaId,
  getSendableMediaIds,
  isLegacyMediaId,
  matchesStoredMediaId,
} from '../tgcloud/lib/fileId.js';

function encode(data) {
  const packed = [];
  for (let index = 0; index < data.length;) {
    if (data[index] !== 0) {
      packed.push(data[index]);
      index += 1;
      continue;
    }
    let end = index + 1;
    while (end < data.length && data[end] === 0 && end - index < 255) end += 1;
    packed.push(0, end - index);
    index = end;
  }
  return btoa(String.fromCharCode(...packed))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/[=]+$/g, '');
}

function tlString(bytes) {
  if (bytes.length > 253) {
    const out = [254, bytes.length & 255, (bytes.length >> 8) & 255, (bytes.length >> 16) & 255, ...bytes];
    while (out.length % 4 !== 0) out.push(0);
    return new Uint8Array(out);
  }
  const out = [bytes.length, ...bytes];
  while (out.length % 4 !== 0) out.push(0);
  return new Uint8Array(out);
}

const FLAG_REF = 1 << 25;
const FLAG_WEB = 1 << 24;

function build(options) {
  const parts = [];
  const head = new Uint8Array(8);
  new DataView(head.buffer).setUint32(0, options.typeId, true);
  new DataView(head.buffer).setUint32(4, 2, true);
  parts.push(head);
  if (options.fileReference) parts.push(tlString(options.fileReference));

  if (options.webUrl !== undefined) {
    parts.push(tlString(new TextEncoder().encode(options.webUrl)));
    const hash = new Uint8Array(8);
    new DataView(hash.buffer).setBigInt64(0, 7n, true);
    parts.push(hash);
  } else {
    const ids = new Uint8Array(16);
    new DataView(ids.buffer).setBigInt64(0, options.id ?? 9007199254740995n, true);
    new DataView(ids.buffer).setBigInt64(8, 11n, true);
    parts.push(ids);
  }

  if (options.tail) parts.push(options.tail);
  const body = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    body.set(part, offset);
    offset += part.length;
  }

  const suffix = options.version === 4 ? [options.subVersion ?? 1, 4] : [options.version ?? 2];
  return encode(new Uint8Array([...body, ...suffix]));
}

test('extracts 64-bit IDs without losing precision', () => {
  assert.equal(extractLegacyMediaId(build({ typeId: 5, id: 9007199254740995n })), '9007199254740995');
  assert.equal(
    extractLegacyMediaId(build({ typeId: 5, version: 4, subVersion: 3, id: 1234567890123456789n })),
    '1234567890123456789',
  );
});

test('skips file references of both short and long TL lengths', () => {
  assert.equal(extractLegacyMediaId(build({
    typeId: 5 | FLAG_REF,
    version: 4,
    fileReference: new TextEncoder().encode('ref-bytes'),
    id: 42n,
  })), '42');

  assert.equal(extractLegacyMediaId(build({
    typeId: 10 | FLAG_REF,
    version: 4,
    fileReference: new Uint8Array(300).fill(7),
    id: 999n,
  })), '999');
});

test('handles photo tails and web-location IDs', () => {
  const tail = new Uint8Array(24);
  new DataView(tail.buffer).setBigInt64(0, 9n, true);
  new DataView(tail.buffer).setUint32(8, 1, true);
  new DataView(tail.buffer).setUint32(12, 5, true);
  tail.set([65, 0, 0, 0], 16);
  new DataView(tail.buffer).setInt32(20, 3, true);

  assert.equal(extractLegacyMediaId(build({
    typeId: 2 | FLAG_REF,
    version: 4,
    fileReference: new Uint8Array([1, 2, 3]),
    id: 555n,
    tail,
  })), '555');

  assert.equal(extractLegacyMediaId(build({
    typeId: 5 | FLAG_WEB,
    version: 4,
    webUrl: 'https://example.test/x',
  })), '0');
});

test('rejects malformed IDs', () => {
  for (const value of ['', '!!!', 'AA']) {
    assert.throws(() => extractLegacyMediaId(value));
  }
});

test('never sends numeric legacy IDs as Telegram file_ids', () => {
  const fileId = 'AgACAgQAAxkBAAIBY2VydGlmaWVkLWZpbGUtaWQ';
  assert.equal(isLegacyMediaId('9007199254740995'), true);
  assert.equal(isLegacyMediaId(fileId), false);
  assert.deepEqual(getSendableMediaIds(['9007199254740995', fileId]), [fileId]);
  assert.equal(matchesStoredMediaId(fileId, fileId, null), true);
  assert.equal(matchesStoredMediaId('9007199254740995', fileId, '9007199254740995'), true);
  assert.equal(matchesStoredMediaId('123', fileId, '9007199254740995'), false);
});
