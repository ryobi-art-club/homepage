const assert = require('node:assert/strict');
const { test } = require('node:test');
const vm = require('node:vm');
const { crc32, deflateSync } = require('node:zlib');
const sources = require('./files.cjs');

const server = sources.loadServer(vm.createContext({}));
const strip = (mimeType, input) => Buffer.from(server.stripUploadImageMetadata_(input, mimeType));
const hex = (value) => Buffer.from(value, 'hex');
const ascii = (value) => Buffer.from(value, 'ascii');
const fakeLocation = ascii('location for sample');
// リトルエンディアンの EXIF。右に90度回すタグと、撮影場所に関するタグの見本。
const originalTiff = Buffer.concat([
  hex('49492a0008000000020012010300010000000600000025880400010000002600000000000000'),
  fakeLocation
]);
const orientationOnly = hex('4d4d002a00000008000101120003000000010006000000000000');

function jpegSegment(marker, data) {
  const header = Buffer.alloc(4);
  header.set([0xff, marker]);
  header.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([header, data]);
}

function pngChunk(type, data = Buffer.alloc(0)) {
  const block = Buffer.alloc(data.length + 12);
  block.writeUInt32BE(data.length, 0);
  block.write(type, 4, 'ascii');
  data.copy(block, 8);
  block.writeUInt32BE(crc32(block.subarray(4, -4)), block.length - 4);
  return block;
}

function webpChunk(type, data) {
  const block = Buffer.alloc(8 + data.length + (data.length % 2));
  block.write(type, 0, 'ascii');
  block.writeUInt32LE(data.length, 4);
  data.copy(block, 8);
  return block;
}

function webp(...chunks) {
  const body = Buffer.concat([ascii('WEBP'), ...chunks]);
  const header = Buffer.alloc(8);
  header.write('RIFF');
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body]);
}

test('JPEG keeps its orientation and scans while dropping other EXIF, XMP, and comments', () => {
  const prefix = ascii('Exif\0\0');
  const scan = hex('ffda0008010100003f0023ff0045ffd067');
  const original = Buffer.concat([
    hex('ffd8'), jpegSegment(0xe1, Buffer.concat([prefix, originalTiff])),
    scan, jpegSegment(0xe1, fakeLocation), jpegSegment(0xfe, fakeLocation),
    scan, hex('ffd9'), fakeLocation
  ]);
  const clean = Buffer.concat([
    hex('ffd8'), jpegSegment(0xe1, Buffer.concat([prefix, orientationOnly])), scan, scan, hex('ffd9')
  ]);
  assert.deepEqual(strip('image/jpeg', original), clean);
  assert.deepEqual(strip('image/jpeg', clean), clean);
  assert.throws(() => strip('image/jpeg', clean.subarray(0, -2)), /形式/);
});

test('PNG removes text and location while preserving orientation, alpha, and animation chunks', () => {
  const header = Buffer.concat([hex('89504e470d0a1a0a'), pngChunk('IHDR', hex('00000001000000010806000000'))]);
  const frame = deflateSync(hex('00ff00007f'));
  const image = Buffer.concat([
    pngChunk('acTL', hex('0000000200000000')),
    pngChunk('fcTL', hex('00000000000000010000000100000000000000000001000a0000')),
    pngChunk('IDAT', frame),
    pngChunk('fcTL', hex('00000001000000010000000100000000000000000001000a0000')),
    pngChunk('fdAT', Buffer.concat([hex('00000002'), deflateSync(hex('000000ff7f'))])),
    pngChunk('IEND')
  ]);
  const original = Buffer.concat([header, pngChunk('tEXt', fakeLocation), pngChunk('eXIf', originalTiff), image]);
  const clean = Buffer.concat([header, pngChunk('eXIf', orientationOnly), image]);
  assert.deepEqual(strip('image/png', original), clean);
  assert.deepEqual(strip('image/png', clean), clean);
});

test('WebP updates its RIFF length and flags while preserving orientation and image chunks', () => {
  const flags = (value) => webpChunk('VP8X', Buffer.from([value, ...Buffer.alloc(9)]));
  const animation = webpChunk('ANIM', hex('000000000000'));
  const frame = webpChunk('ANMF', Buffer.concat([Buffer.alloc(16), webpChunk('VP8L', hex('2f00000010'))]));
  const original = webp(flags(0x1e), animation, frame, webpChunk('EXIF', originalTiff), webpChunk('XMP ', fakeLocation));
  const clean = webp(flags(0x1a), animation, frame, webpChunk('EXIF', orientationOnly));
  assert.deepEqual(strip('image/webp', original), clean);
  assert.deepEqual(strip('image/webp', clean), clean);
  assert.throws(() => strip('image/webp', original.subarray(0, -1)), /形式/);
});

test('GIF removes comment and XMP extensions while preserving frames, transparency, and loop information', () => {
  const header = hex('47494638396101000100800000000000ffffff');
  const loop = hex('21ff0b4e45545343415045322e300301000000');
  const frames = hex('21f904010a0000002c000000000100010000020244010021f904010a0000002c00000000010001000002024c01003b');
  const comment = Buffer.concat([hex('21fe'), Buffer.from([fakeLocation.length]), fakeLocation, hex('00')]);
  const xmp = Buffer.concat([hex('21ff0b'), ascii('XMP DataXMP'), Buffer.from([fakeLocation.length]), fakeLocation, hex('00')]);
  const clean = Buffer.concat([header, loop, frames]);
  assert.deepEqual(strip('image/gif', Buffer.concat([header, comment, loop, xmp, frames, fakeLocation])), clean);
  assert.deepEqual(strip('image/gif', clean), clean);
});
