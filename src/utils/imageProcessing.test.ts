import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findTrimBoundsFromRgba,
  hasVisiblePixelsInRgba,
  hexToRgb,
  removeBackgroundFromRgba,
} from './imageProcessing';

test('hexToRgb parses 6-char and 3-char hex strings', () => {
  assert.deepEqual(hexToRgb('#00ff00'), [0, 255, 0]);
  assert.deepEqual(hexToRgb('#f0a'), [255, 0, 170]);
});

test('removeBackgroundFromRgba edge flood-fill preserves enclosed interior pixels of same color', () => {
  // 5x5 image with green background (#00ff00), solid black ring, and a green interior pixel at (2,2)
  const w = 5;
  const h = 5;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const isRing = x >= 1 && x <= 3 && y >= 1 && y <= 3 && !(x === 2 && y === 2);
      if (isRing) {
        data[idx] = 0;
        data[idx + 1] = 0;
        data[idx + 2] = 0;
        data[idx + 3] = 255;
      } else {
        data[idx] = 0;
        data[idx + 1] = 255;
        data[idx + 2] = 0;
        data[idx + 3] = 255;
      }
    }
  }

  removeBackgroundFromRgba(data, w, h, {
    autoCorner: true,
    bgColor: '#00ff00',
    tolerance: 20,
    floodFill: true,
  });

  // Outer corner (0,0) becomes transparent
  assert.equal(data[3], 0);
  // Ring pixel (1,1) stays opaque
  assert.equal(data[(1 * w + 1) * 4 + 3], 255);
  // Enclosed interior green pixel (2,2) stays opaque
  assert.equal(data[(2 * w + 2) * 4 + 3], 255);
});

test('removeBackgroundFromRgba global mode clears all matching pixels including interior', () => {
  const w = 3;
  const h = 3;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4 + 1] = 255;
    data[i * 4 + 3] = 255;
  }
  // Center pixel is red
  data[4 * 4] = 255;
  data[4 * 4 + 1] = 0;

  removeBackgroundFromRgba(data, w, h, {
    autoCorner: false,
    bgColor: '#00ff00',
    tolerance: 10,
    floodFill: false,
  });

  assert.equal(data[3], 0);
  assert.equal(data[4 * 4 + 3], 255);
});

test('findTrimBoundsFromRgba finds tight bounding box around non-transparent pixels', () => {
  const w = 4;
  const h = 4;
  const data = new Uint8ClampedArray(w * h * 4);
  // Mark (1,1) and (2,3) opaque
  data[(1 * w + 1) * 4 + 3] = 255;
  data[(3 * w + 2) * 4 + 3] = 200;

  assert.deepEqual(findTrimBoundsFromRgba(data, w, h), {
    x: 1,
    y: 1,
    width: 2,
    height: 3,
  });
  assert.equal(hasVisiblePixelsInRgba(data), true);

  const empty = new Uint8ClampedArray(w * h * 4);
  assert.equal(findTrimBoundsFromRgba(empty, w, h), null);
  assert.equal(hasVisiblePixelsInRgba(empty), false);
});
