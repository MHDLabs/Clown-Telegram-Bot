const TYPE_ID_FILE_REFERENCE_FLAG = 1 << 25;
const TYPE_ID_WEB_LOCATION_FLAG = 1 << 24;

function base64urlDecode(input) {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

function rleDecode(binary) {
  const output = [];
  let last = null;
  for (const current of binary) {
    if (last === 0) {
      for (let index = 0; index < current; index += 1) output.push(0);
      last = null;
    } else {
      if (last !== null) output.push(last);
      last = current;
    }
  }
  if (last !== null) output.push(last);
  return Uint8Array.from(output);
}

class Reader {
  constructor(buffer) {
    this.buffer = buffer;
    this.position = 0;
  }
  take(length) {
    if (!Number.isSafeInteger(length) || length < 0 || this.position + length > this.buffer.length) {
      throw new RangeError('Unexpected end of Telegram file_id');
    }
    const start = this.position;
    this.position += length;
    return start;
  }
  view() {
    return new DataView(this.buffer.buffer, this.buffer.byteOffset, this.buffer.byteLength);
  }
  readUInt32LE() {
    return this.view().getUint32(this.take(4), true);
  }
  readBigInt64LE() {
    return this.view().getBigInt64(this.take(8), true);
  }
  skip(length) {
    this.take(length);
  }
  readBytes(length) {
    return this.buffer.subarray(this.take(length), this.position);
  }
  skipTlString() {
    const length = this.readBytes(1)[0];
    if (length === undefined || length > 254) throw new Error('Invalid Telegram file reference');
    let size;
    let padding;
    if (length === 254) {
      const bytes = this.readBytes(3);
      size = bytes[0] + bytes[1] * 256 + bytes[2] * 65536;
      padding = ((-size % 4) + 4) % 4;
    } else {
      size = length;
      padding = ((-(length + 1) % 4) + 4) % 4;
    }
    this.skip(size + padding);
  }
}

export function extractLegacyMediaId(fileId) {
  const decoded = rleDecode(base64urlDecode(fileId));
  if (decoded.length === 0) throw new RangeError('Empty Telegram file_id');
  const version = decoded.at(-1);
  let data = decoded.subarray(0, decoded.length - 1);
  if (version === 4) data = data.subarray(0, data.length - 1);
  const reader = new Reader(data);
  const typeId = reader.readUInt32LE();
  const hasReference = (typeId & TYPE_ID_FILE_REFERENCE_FLAG) !== 0;
  const hasWebLocation = (typeId & TYPE_ID_WEB_LOCATION_FLAG) !== 0;
  reader.readUInt32LE();
  if (hasReference) reader.skipTlString();
  if (hasWebLocation) {
    reader.skipTlString();
    reader.readBigInt64LE();
    return '0';
  }
  return reader.readBigInt64LE().toString();
}

export function isLegacyMediaId(value) {
  return typeof value === 'string' && /^\d+$/.test(value);
}

export function getSendableMediaIds(values) {
  return (Array.isArray(values) ? values : []).filter((value) => typeof value === 'string' && value.length > 0 && !isLegacyMediaId(value));
}

export function getLegacyMediaId(fileId) {
  try {
    return extractLegacyMediaId(fileId);
  } catch {
    return null;
  }
}

export function matchesStoredMediaId(storedId, fileId, legacyId = null) {
  if (storedId === fileId) return true;
  const extracted = legacyId ?? getLegacyMediaId(fileId);
  return extracted !== null && isLegacyMediaId(storedId) && storedId === extracted;
}
