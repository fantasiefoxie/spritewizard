import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeAnimatedGif } from './gifEncoder';

test('encodeAnimatedGif produces valid GIF89a bytes with Netscape loop and trailer', () => {
  const f1 = new Uint8ClampedArray(4 * 4 * 4);
  const f2 = new Uint8ClampedArray(4 * 4 * 4);
  // Frame 1: opaque red pixel at (0,0), rest transparent
  f1[0] = 255;
  f1[3] = 255;
  // Frame 2: opaque cyan pixel at (1,1), rest transparent
  f2[5 * 4 + 1] = 220;
  f2[5 * 4 + 2] = 255;
  f2[5 * 4 + 3] = 255;

  const bytes = encodeAnimatedGif(
    [
      { width: 4, height: 4, rgba: f1 },
      { width: 4, height: 4, rgba: f2 },
    ],
    10
  );

  const header = String.fromCharCode(...bytes.slice(0, 6));
  assert.equal(header, 'GIF89a');
  assert.equal(bytes[bytes.length - 1], 0x3b);

  // Contains NETSCAPE2.0 infinite loop signature
  const text = Buffer.from(bytes).toString('latin1');
  assert.ok(text.includes('NETSCAPE2.0'));
});

test('encodeAnimatedGif handles high-color images > 255 colors using quantized palette', () => {
  const w = 20;
  const h = 20;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = (i * 7) % 256;
    rgba[i * 4 + 1] = (i * 13) % 256;
    rgba[i * 4 + 2] = (i * 19) % 256;
    rgba[i * 4 + 3] = 255;
  }

  const bytes = encodeAnimatedGif([{ width: w, height: h, rgba }], 8);
  assert.equal(String.fromCharCode(...bytes.slice(0, 6)), 'GIF89a');
  assert.equal(bytes[bytes.length - 1], 0x3b);
});

test('encodeAnimatedGif throws on empty frames', () => {
  assert.throws(() => encodeAnimatedGif([], 8));
});

test('encodeAnimatedGif writes custom per-frame delayCs in Graphic Control Extension', () => {
  const f = new Uint8ClampedArray(2 * 2 * 4);
  f[3] = 255;
  const bytes = encodeAnimatedGif(
    [
      { width: 2, height: 2, rgba: f, delayCs: 12 },
      { width: 2, height: 2, rgba: f, delayCs: 45 },
    ],
    10
  );
  // Find all GCE markers 0x21 0xf9 0x04 and inspect delay (2 bytes little-endian at offset +4,+5)
  const delays: number[] = [];
  for (let i = 0; i < bytes.length - 6; i++) {
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04) {
      delays.push(bytes[i + 4] | (bytes[i + 5] << 8));
    }
  }
  assert.deepEqual(delays, [12, 45]);
});
