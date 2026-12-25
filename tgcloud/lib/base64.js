const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeCharacter(code) {
  if (code >= 65 && code <= 90) return code - 65;
  if (code >= 97 && code <= 122) return code - 71;
  if (code >= 48 && code <= 57) return code + 4;
  if (code === 43) return 62;
  if (code === 47) return 63;
  return -1;
}

export function bytesToBase64(bytes) {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('Base64 input must be a Uint8Array.');
  }

  const pieces = [];
  const blockSize = 3 * 8192;
  for (let offset = 0; offset < bytes.length; offset += blockSize) {
    const end = Math.min(offset + blockSize, bytes.length);
    let part = '';
    for (let index = offset; index < end; index += 3) {
      const first = bytes[index];
      const hasSecond = index + 1 < end;
      const hasThird = index + 2 < end;
      const second = hasSecond ? bytes[index + 1] : 0;
      const third = hasThird ? bytes[index + 2] : 0;

      part += ALPHABET[first >> 2];
      part += ALPHABET[((first & 3) << 4) | (second >> 4)];
      part += hasSecond ? ALPHABET[((second & 15) << 2) | (third >> 6)] : '=';
      part += hasThird ? ALPHABET[third & 63] : '=';
    }
    pieces.push(part);
  }
  return pieces.join('');
}

export function base64ToBytes(value) {
  if (typeof value !== 'string' || value.length % 4 !== 0) {
    throw new TypeError('Base64 value has an invalid length.');
  }
  if (value.length === 0) return new Uint8Array(0);

  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  const contentLength = value.length - padding;
  if (
    (padding === 1 && contentLength % 4 !== 3) ||
    (padding === 2 && contentLength % 4 !== 2) ||
    (padding === 0 && contentLength % 4 !== 0)
  ) {
    throw new TypeError('Base64 padding is invalid.');
  }

  for (let index = 0; index < contentLength; index += 1) {
    if (decodeCharacter(value.charCodeAt(index)) < 0) {
      throw new TypeError('Base64 contains an invalid character.');
    }
  }
  for (let index = contentLength; index < value.length; index += 1) {
    if (value.charCodeAt(index) !== 61) {
      throw new TypeError('Base64 padding is invalid.');
    }
  }

  const outputLength = (value.length / 4) * 3 - padding;
  const output = new Uint8Array(outputLength);
  let outputOffset = 0;

  for (let index = 0; index < value.length; index += 4) {
    const first = decodeCharacter(value.charCodeAt(index));
    const second = decodeCharacter(value.charCodeAt(index + 1));
    const thirdCode = value.charCodeAt(index + 2);
    const fourthCode = value.charCodeAt(index + 3);
    const third = thirdCode === 61 ? 0 : decodeCharacter(thirdCode);
    const fourth = fourthCode === 61 ? 0 : decodeCharacter(fourthCode);

    if (first < 0 || second < 0 || third < 0 || fourth < 0) {
      throw new TypeError('Base64 contains an invalid character.');
    }
    if (
      (index + 4 === value.length && padding === 2 && (second & 15) !== 0) ||
      (index + 4 === value.length && padding === 1 && (third & 3) !== 0)
    ) {
      throw new TypeError('Base64 has non-zero padding bits.');
    }

    const combined = (first << 18) | (second << 12) | (third << 6) | fourth;
    if (outputOffset < outputLength) output[outputOffset++] = (combined >> 16) & 255;
    if (outputOffset < outputLength) output[outputOffset++] = (combined >> 8) & 255;
    if (outputOffset < outputLength) output[outputOffset++] = combined & 255;
  }

  return output;
}
