import test from 'node:test';
import assert from 'node:assert/strict';
import { detectSpriteIslandsFromRgba } from './islandDetector';

function makeRgba(w: number, h: number): Uint8ClampedArray {
  return new Uint8ClampedArray(w * h * 4);
}

function paintRect(
  rgba: Uint8ClampedArray,
  imgW: number,
  x: number,
  y: number,
  w: number,
  h: number
) {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      const o = (py * imgW + px) * 4;
      rgba[o] = 255;
      rgba[o + 1] = 120;
      rgba[o + 2] = 40;
      rgba[o + 3] = 255;
    }
  }
}

test('detectSpriteIslandsFromRgba finds irregularly sized sprites in row-first reading order', () => {
  const w = 120;
  const h = 80;
  const rgba = makeRgba(w, h);

  // Row 1: left tall sprite (x=4,y=6,14x24), right shorter sprite slightly lower y (x=50,y=14,22x16)
  paintRect(rgba, w, 4, 6, 14, 24);
  paintRect(rgba, w, 50, 14, 22, 16);
  // Row 2: wide boss sprite (x=10,y=48,40x24)
  paintRect(rgba, w, 10, 48, 40, 24);

  const islands = detectSpriteIslandsFromRgba(rgba, w, h, {
    mergeGap: 1,
    minSize: 4,
    rowTolerance: 18,
  });

  assert.equal(islands.length, 3);
  assert.deepEqual(
    islands.map(({ x, y, w: bw, h: bh }) => ({ x, y, w: bw, h: bh })),
    [
      { x: 4, y: 6, w: 14, h: 24 },
      { x: 50, y: 14, w: 22, h: 16 },
      { x: 10, y: 48, w: 40, h: 24 },
    ]
  );
});

test('detectSpriteIslandsFromRgba merges nearby detached pieces while keeping exact pixel bounds', () => {
  const w = 64;
  const h = 64;
  const rgba = makeRgba(w, h);

  // Body at (20,24,14x18) and floating crown 2px above at (22,16,10x6)
  paintRect(rgba, w, 20, 24, 14, 18);
  paintRect(rgba, w, 22, 16, 10, 6);
  // Tiny 2x2 dust noise far away
  paintRect(rgba, w, 4, 4, 2, 2);

  const islands = detectSpriteIslandsFromRgba(rgba, w, h, {
    mergeGap: 3,
    minSize: 5,
    rowTolerance: 20,
  });

  assert.equal(islands.length, 1);
  assert.deepEqual(
    { x: islands[0].x, y: islands[0].y, w: islands[0].w, h: islands[0].h },
    { x: 20, y: 16, w: 14, h: 26 }
  );
});
