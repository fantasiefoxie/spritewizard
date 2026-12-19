import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyHitFlashToRgba,
  applyPixelOutlineToRgba,
  blendRgbaFrames,
} from './frameTransforms';

test('applyHitFlashToRgba whitens opaque pixels while leaving transparent pixels untouched', () => {
  const rgba = new Uint8ClampedArray([
    100, 40, 20, 255, // opaque
    10, 20, 30, 0, // transparent
  ]);
  applyHitFlashToRgba(rgba, 1.0);
  assert.deepEqual(Array.from(rgba.slice(0, 4)), [255, 255, 255, 255]);
  assert.deepEqual(Array.from(rgba.slice(4, 8)), [10, 20, 30, 0]);
});

test('applyPixelOutlineToRgba strokes immediate 4-neighbors around silhouette', () => {
  // 3x3 with single center opaque pixel
  const rgba = new Uint8ClampedArray(3 * 3 * 4);
  const center = (1 * 3 + 1) * 4;
  rgba[center] = 200;
  rgba[center + 1] = 100;
  rgba[center + 2] = 50;
  rgba[center + 3] = 255;

  applyPixelOutlineToRgba(rgba, 3, 3, [10, 20, 30]);
  // Top-center (x=1,y=0) should be outlined
  assert.deepEqual(Array.from(rgba.slice(4, 8)), [10, 20, 30, 255]);
  // Corner (x=0,y=0) is diagonal, should stay transparent
  assert.equal(rgba[3], 0);
});

test('blendRgbaFrames performs premultiplied in-between blending without black halos', () => {
  const a = new Uint8ClampedArray([255, 0, 0, 255]);
  const b = new Uint8ClampedArray([0, 0, 0, 0]);
  const mid = blendRgbaFrames(a, b, 0.5);
  // RGB stays pure red (255,0,0), alpha is halved (~128)
  assert.equal(mid[0], 255);
  assert.equal(mid[1], 0);
  assert.equal(mid[2], 0);
  assert.ok(mid[3] >= 127 && mid[3] <= 128);
});
