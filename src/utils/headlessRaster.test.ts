import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encodeMonoFloatToWavBytes,
  rasterizeBlueprintToRgba,
  synthesizeHeadlessMotionSheet,
} from './headlessRaster';
import { decodePngToRgba, encodeRgbaToPng } from './nodePng';
import { generateProceduralSpriteFromText } from './textToSprite';

test('encodeRgbaToPng and decodePngToRgba round-trip pixel data losslessly', () => {
  const rgba = new Uint8ClampedArray([
    255, 0, 0, 255,
    0, 255, 0, 200,
    0, 0, 255, 128,
    255, 255, 255, 0,
  ]);
  const png = encodeRgbaToPng(rgba, 2, 2);
  assert.equal(png[0], 137);
  assert.equal(png[1], 80);

  const decoded = decodePngToRgba(png);
  assert.equal(decoded.width, 2);
  assert.equal(decoded.height, 2);
  assert.deepEqual(Array.from(decoded.rgba), Array.from(rgba));
});

test('synthesizeHeadlessMotionSheet builds bounded sheet & atlas from procedural text sprite', () => {
  const bp = generateProceduralSpriteFromText('crimson samurai with katana', 'pixel-16');
  const srcRgba = rasterizeBlueprintToRgba(bp, 2);
  assert.ok(srcRgba.width >= 16 && srcRgba.height >= 16);

  const packed = synthesizeHeadlessMotionSheet({
    sourceImage: srcRgba,
    clipName: bp.name,
    preset: 'attack-lunge',
    styleId: 'anime-sakuga',
    frameCount: 8,
    fps: 12,
    layout: 'row',
    atlasFormat: 'hash',
  });

  assert.equal(packed.frameCount, 8);
  assert.ok(packed.sheetWidth > packed.frameWidth * 4);
  assert.ok(packed.sheetRgba.some((v, idx) => idx % 4 === 3 && v > 0));
  const framesMap = packed.atlasJson.frames as Record<string, unknown>;
  assert.equal(Object.keys(framesMap).length, 8);
});

test('encodeMonoFloatToWavBytes emits valid RIFF WAVE header and 16-bit PCM payload', () => {
  const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
  const wav = encodeMonoFloatToWavBytes(samples, 22050);
  assert.equal(wav.length, 44 + samples.length * 2);
  assert.equal(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), 'RIFF');
  assert.equal(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), 'WAVE');
});
