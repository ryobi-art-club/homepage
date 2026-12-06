// 画像を再圧縮せず、撮影情報やコメントを公開用の画像から外す。
// 画像の向きだけを取り出し、元の EXIF の値や参照先をコピーしない。
function imageOrientationTiff_(bytes) {
  if (imageBytesStartWith_(bytes, 0, 'Exif\0\0')) bytes = bytes.subarray(6);
  if (bytes.length < 8) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const littleEndian = view.getUint16(0) === 0x4949;
  if (!littleEndian && view.getUint16(0) !== 0x4d4d) return null;
  if (view.getUint16(2, littleEndian) !== 42) return null;
  const directory = view.getUint32(4, littleEndian);
  if (directory < 8 || directory + 2 > bytes.length) return null;
  const count = view.getUint16(directory, littleEndian);
  if (directory + 2 + count * 12 > bytes.length) return null;
  for (let offset = directory + 2, end = offset + count * 12; offset < end; offset += 12) {
    if (view.getUint16(offset, littleEndian) !== 0x0112
      || view.getUint16(offset + 2, littleEndian) !== 3
      || view.getUint32(offset + 4, littleEndian) !== 1) continue;
    const orientation = view.getUint16(offset + 8, littleEndian);
    if (orientation < 2 || orientation > 8) return null;
    // ビッグエンディアンの TIFF。タグ1件で、次の表はない。
    return Uint8Array.of(77, 77, 0, 42, 0, 0, 0, 8, 0, 1,
      1, 18, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0);
  }
  return null;
}

function imageBytesStartWith_(bytes, offset, text) {
  for (let i = 0; i < text.length; i += 1) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function joinImageBytes_(parts) {
  const bytes = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
}

function stripUploadImageMetadata_(input, mimeType) {
  const bytes = Uint8Array.from(input);
  let clean;
  switch (mimeType) {
    case 'image/jpeg': clean = stripJpegMetadata_(bytes); break;
    case 'image/png': clean = stripPngMetadata_(bytes); break;
    case 'image/webp': clean = stripWebpMetadata_(bytes); break;
    case 'image/gif': clean = stripGifMetadata_(bytes); break;
    default: return null;
  }
  if (clean.length === bytes.length && clean.every((byte, index) => byte === bytes[index])) return input;
  // Apps Script の Blob に渡すバイト列は負の値も使う。
  return Array.from(new Int8Array(clean.buffer, clean.byteOffset, clean.length));
}

function requireImageBytes_(condition) {
  if (!condition) throw new Error('画像ファイルの形式を確認できません。');
}

function stripJpegMetadata_(bytes) {
  requireImageBytes_(bytes[0] === 0xff && bytes[1] === 0xd8);
  const parts = [bytes.subarray(0, 2)];
  let offset = 2;
  let hasScan = false;
  while (offset < bytes.length) {
    const start = offset;
    requireImageBytes_(bytes[offset] === 0xff);
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset++];
    if (marker === 0xd9) {
      requireImageBytes_(hasScan);
      return joinImageBytes_(parts.concat(bytes.subarray(start, offset)));
    }
    requireImageBytes_(marker >= 0xc0 && marker !== 0xd8 && offset + 2 <= bytes.length);
    const length = bytes[offset] * 256 + bytes[offset + 1];
    const data = offset + 2;
    const end = offset + length;
    requireImageBytes_(length >= 2 && end <= bytes.length);
    if (marker === 0xe1 && imageBytesStartWith_(bytes, data, 'Exif\0\0')) {
      const orientation = imageOrientationTiff_(bytes.subarray(data, end));
      if (orientation) {
        // APP1 の長さは、自身の長さ欄2バイトと Exif の識別子6バイトを含む。
        parts.push(Uint8Array.of(0xff, 0xe1, 0, 8 + orientation.length, 69, 120, 105, 102, 0, 0), orientation);
      }
    } else if (((marker < 0xe0 || marker > 0xef) && marker !== 0xfe)
      || (marker === 0xe0 && length === 16 && imageBytesStartWith_(bytes, data, 'JFIF\0'))
      || (marker === 0xe2 && length >= 16 && imageBytesStartWith_(bytes, data, 'ICC_PROFILE\0'))
      || (marker === 0xee && length === 14 && imageBytesStartWith_(bytes, data, 'Adobe'))) {
      parts.push(bytes.subarray(start, end));
    }
    offset = end;
    if (marker === 0xda) {
      hasScan = true;
      // 画像データには FF 00（FF を表す）と再開マーカーが入る。
      // プログレッシブ JPEG では次の走査の手前にもセグメントがある。
      let next = bytes.indexOf(0xff, offset);
      while (next !== -1) {
        let code = next + 1;
        while (bytes[code] === 0xff) code += 1;
        if (bytes[code] !== 0 && !(bytes[code] >= 0xd0 && bytes[code] <= 0xd7)) break;
        next = bytes.indexOf(0xff, code + 1);
      }
      requireImageBytes_(next !== -1);
      parts.push(bytes.subarray(offset, next));
      offset = next;
    }
  }
  requireImageBytes_(false);
}

// 画像、透明度、色、表示寸法、アニメーションに使うチャンク。
const PUBLIC_PNG_CHUNKS = new Set([
  'IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'cHRM', 'gAMA', 'iCCP', 'sBIT', 'sRGB',
  'cICP', 'mDCV', 'cLLI', 'bKGD', 'pHYs', 'acTL', 'fcTL', 'fdAT'
]);

function stripPngMetadata_(bytes) {
  requireImageBytes_(imageBytesStartWith_(bytes, 0, '\x89PNG\r\n\x1a\n'));
  const view = new DataView(bytes.buffer);
  const parts = [bytes.subarray(0, 8)];
  let hasImageData = false;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const end = offset + 12 + length;
    requireImageBytes_(end <= bytes.length && (offset !== 8 || type === 'IHDR' && length === 13));
    if (PUBLIC_PNG_CHUNKS.has(type)) parts.push(bytes.subarray(offset, end));
    else if (type === 'eXIf') {
      const orientation = imageOrientationTiff_(bytes.subarray(offset + 8, end - 4));
      if (orientation) parts.push(pngOrientationChunk_(orientation));
    }
    if (type === 'IDAT') hasImageData = true;
    if (type === 'IEND') {
      requireImageBytes_(hasImageData && length === 0);
      return joinImageBytes_(parts);
    }
    offset = end;
  }
  requireImageBytes_(false);
}

function pngOrientationChunk_(orientation) {
  const chunk = new Uint8Array(12 + orientation.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, orientation.length);
  chunk.set([101, 88, 73, 102], 4); // eXIf
  chunk.set(orientation, 8);
  let crc = 0xffffffff;
  for (const byte of chunk.subarray(4, chunk.length - 4)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  view.setUint32(chunk.length - 4, crc ^ 0xffffffff);
  return chunk;
}

const PUBLIC_WEBP_CHUNKS = new Set(['VP8X', 'ICCP', 'ALPH', 'VP8 ', 'VP8L', 'ANIM', 'ANMF']);

function stripWebpMetadata_(bytes) {
  requireImageBytes_(bytes.length >= 12 && imageBytesStartWith_(bytes, 0, 'RIFF')
    && imageBytesStartWith_(bytes, 8, 'WEBP'));
  const view = new DataView(bytes.buffer);
  const limit = 8 + view.getUint32(4, true);
  requireImageBytes_(limit >= 12 && limit <= bytes.length);
  const parts = [bytes.subarray(0, 12)];
  let features = null;
  let hasOrientation = false;
  let hasImageData = false;
  let offset = 12;
  for (; offset + 8 <= limit;) {
    const length = view.getUint32(offset + 4, true);
    const type = String.fromCharCode(...bytes.subarray(offset, offset + 4));
    const end = offset + 8 + length + (length % 2);
    requireImageBytes_(end <= limit);
    if (type === 'VP8X') {
      requireImageBytes_(offset === 12 && length === 10);
      features = bytes.slice(offset, end);
      parts.push(features);
    } else if (type === 'EXIF' && features && !hasOrientation) {
      const orientation = imageOrientationTiff_(bytes.subarray(offset + 8, offset + 8 + length));
      if (orientation) {
        parts.push(Uint8Array.of(69, 88, 73, 70, orientation.length, 0, 0, 0), orientation);
        hasOrientation = true;
      }
    } else if (PUBLIC_WEBP_CHUNKS.has(type)) {
      parts.push(bytes.subarray(offset, end));
      if (type === 'VP8 ' || type === 'VP8L' || type === 'ANMF') hasImageData = true;
    }
    offset = end;
  }
  requireImageBytes_(hasImageData && offset === limit);
  // VP8X の EXIF・XMP の有無を、書き出したチャンクに合わせる。
  if (features) features[8] = (features[8] & ~0x0c) | (hasOrientation ? 0x08 : 0);
  const clean = joinImageBytes_(parts);
  new DataView(clean.buffer).setUint32(4, clean.length - 8, true);
  return clean;
}

function stripGifMetadata_(bytes) {
  requireImageBytes_(bytes.length >= 13
    && (imageBytesStartWith_(bytes, 0, 'GIF89a') || imageBytesStartWith_(bytes, 0, 'GIF87a')));
  let offset = 13 + gifColorTableLength_(bytes[10]);
  const parts = [bytes.subarray(0, offset)];
  let hasImage = false;
  while (offset < bytes.length) {
    const start = offset;
    const block = bytes[offset++];
    if (block === 0x3b) {
      requireImageBytes_(hasImage);
      return joinImageBytes_(parts.concat(bytes.subarray(start, offset)));
    }
    if (block === 0x2c) {
      requireImageBytes_(offset + 9 < bytes.length);
      offset = gifSubBlocksEnd_(bytes, offset + 10 + gifColorTableLength_(bytes[offset + 8]));
      parts.push(bytes.subarray(start, offset));
      hasImage = true;
    } else {
      requireImageBytes_(block === 0x21);
      const label = bytes[offset++];
      const keep = label === 0xf9 || label === 0x01
        || label === 0xff && bytes[offset] === 11 && ['NETSCAPE2.0', 'ANIMEXTS1.0', 'ICCRGBG1012']
          .some((tag) => imageBytesStartWith_(bytes, offset + 1, tag));
      offset = gifSubBlocksEnd_(bytes, offset);
      if (keep) parts.push(bytes.subarray(start, offset));
    }
  }
  requireImageBytes_(false);
}

function gifColorTableLength_(flags) {
  return flags & 0x80 ? 3 * (2 << (flags & 7)) : 0;
}

function gifSubBlocksEnd_(bytes, offset) {
  while (offset < bytes.length) {
    const length = bytes[offset++];
    if (length === 0) return offset;
    offset += length;
  }
  requireImageBytes_(false);
}
