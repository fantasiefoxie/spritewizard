import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAtlasJson,
  computeFramePlacement,
  computeGridSliceRects,
  computePackingGeometry,
  nextPowerOfTwo,
  resolveCellDimensions,
  stepAnimationIndex,
} from './spritePacking';

test('nextPowerOfTwo rounds up correctly', () => {
  assert.equal(nextPowerOfTwo(1), 1);
  assert.equal(nextPowerOfTwo(3), 4);
  assert.equal(nextPowerOfTwo(64), 64);
  assert.equal(nextPowerOfTwo(65), 128);
  assert.equal(nextPowerOfTwo(260), 512);
});

test('resolveCellDimensions handles auto, fixed, and custom modes', () => {
  const sizes = [
    { width: 48, height: 52 },
    { width: 56, height: 40 },
  ];
  assert.deepEqual(resolveCellDimensions(sizes, 'auto', 64, 64), {
    cellWidth: 56,
    cellHeight: 52,
  });
  assert.deepEqual(resolveCellDimensions(sizes, '128', 64, 64), {
    cellWidth: 128,
    cellHeight: 128,
  });
  assert.deepEqual(resolveCellDimensions(sizes, 'custom', 96, 72), {
    cellWidth: 96,
    cellHeight: 72,
  });
  assert.deepEqual(resolveCellDimensions([], 'auto', 64, 64), {
    cellWidth: 64,
    cellHeight: 64,
  });
});

test('computeFramePlacement anchors, offsets, and scales proportionally', () => {
  assert.deepEqual(computeFramePlacement(20, 30, 40, 40, 'bottom-center'), {
    dx: 10,
    dy: 10,
    dw: 20,
    dh: 30,
  });
  assert.deepEqual(computeFramePlacement(20, 30, 40, 40, 'bottom-center', 3, -2), {
    dx: 13,
    dy: 8,
    dw: 20,
    dh: 30,
  });
  assert.deepEqual(computeFramePlacement(20, 30, 40, 40, 'center'), {
    dx: 10,
    dy: 5,
    dw: 20,
    dh: 30,
  });
  assert.deepEqual(computeFramePlacement(20, 30, 40, 40, 'top-left'), {
    dx: 0,
    dy: 0,
    dw: 20,
    dh: 30,
  });
  // Oversized frame scales down preserving aspect ratio
  assert.deepEqual(computeFramePlacement(100, 50, 50, 50, 'center'), {
    dx: 0,
    dy: 12,
    dw: 50,
    dh: 25,
  });
});

test('computePackingGeometry packs single row, grid, and power-of-two sheets', () => {
  const rowPack = computePackingGeometry(4, 64, 64, 2, 'row', 4);
  assert.equal(rowPack.cols, 4);
  assert.equal(rowPack.rows, 1);
  assert.equal(rowPack.sheetWidth, 4 * 64 + 5 * 2);
  assert.equal(rowPack.sheetHeight, 64 + 4);
  assert.equal(rowPack.placements[1].x, 2 + 64 + 2);

  const gridPack = computePackingGeometry(5, 32, 32, 0, 'grid', 2);
  assert.equal(gridPack.cols, 2);
  assert.equal(gridPack.rows, 3);
  assert.equal(gridPack.sheetWidth, 64);
  assert.equal(gridPack.sheetHeight, 96);
  assert.deepEqual(gridPack.placements[4], {
    index: 4,
    col: 0,
    row: 2,
    x: 0,
    y: 64,
    w: 32,
    h: 32,
  });

  const potPack = computePackingGeometry(4, 64, 64, 2, 'pot', 4);
  assert.equal(potPack.cols, 2);
  assert.equal(potPack.rows, 2);
  assert.equal(potPack.sheetWidth, 256);
  assert.equal(potPack.sheetHeight, 256);
});

test('computeGridSliceRects slices grids with margin and gutter accurately', () => {
  const res = computeGridSliceRects(134, 70, 2, 1, 2, 2);
  assert.ok(res);
  assert.equal(res.cellW, 64);
  assert.equal(res.cellH, 66);
  assert.equal(res.cells.length, 2);
  assert.deepEqual(res.cells[0], { index: 0, row: 0, col: 0, sx: 2, sy: 2, sw: 64, sh: 66 });
  assert.deepEqual(res.cells[1], { index: 1, row: 0, col: 1, sx: 68, sy: 2, sw: 64, sh: 66 });

  // Invalid dimensions return null
  assert.equal(computeGridSliceRects(10, 10, 16, 16, 0, 0), null);
});

test('stepAnimationIndex handles wrap-around and ping-pong playback', () => {
  assert.deepEqual(stepAnimationIndex(3, 1, 4, false, 1), { nextIndex: 0, nextDir: 1 });
  assert.deepEqual(stepAnimationIndex(0, 1, 4, false, -1), { nextIndex: 3, nextDir: 1 });
  assert.deepEqual(stepAnimationIndex(3, 1, 4, true, 1), { nextIndex: 2, nextDir: -1 });
  assert.deepEqual(stepAnimationIndex(0, -1, 4, true, 1), { nextIndex: 1, nextDir: 1 });
});

test('buildAtlasJson formats PixiJS hash with multi-clip animations, Phaser 3 array, and Simple Grid JSON', () => {
  const rects = [
    { key: 'run_00', clipName: 'run', sourceName: 'f1', x: 2, y: 2, w: 64, h: 64 },
    { key: 'idle_00', clipName: 'idle', sourceName: 'f2', x: 68, y: 2, w: 64, h: 64 },
  ];

  const hash = buildAtlasJson({
    rects,
    sheetWidth: 134,
    sheetHeight: 68,
    cellWidth: 64,
    cellHeight: 64,
    cols: 2,
    rows: 1,
    padding: 2,
    fps: 8,
    prefix: 'hero',
    autoTrim: true,
    atlasFormat: 'hash',
  }) as { frames: Record<string, unknown>; animations: Record<string, string[]>; meta: { app: string } };
  assert.equal(hash.meta.app, 'Sprite Wizard');
  assert.deepEqual(hash.animations.run, ['run_00.png']);
  assert.deepEqual(hash.animations.idle, ['idle_00.png']);
  assert.ok('run_00.png' in hash.frames);

  const phaser = buildAtlasJson({
    rects,
    sheetWidth: 134,
    sheetHeight: 68,
    cellWidth: 64,
    cellHeight: 64,
    cols: 2,
    rows: 1,
    padding: 2,
    fps: 8,
    prefix: 'hero',
    autoTrim: false,
    atlasFormat: 'phaser3',
  }) as { textures: Array<{ frames: Array<{ filename: string }> }> };
  assert.equal(phaser.textures[0].frames.length, 2);
  assert.equal(phaser.textures[0].frames[1].filename, 'idle_00.png');

  const simple = buildAtlasJson({
    rects: [
      { ...rects[0], hold: 2, durationMs: 167 },
      { ...rects[1], hold: 1, durationMs: 83 },
    ],
    sheetWidth: 134,
    sheetHeight: 68,
    cellWidth: 64,
    cellHeight: 64,
    cols: 2,
    rows: 1,
    padding: 2,
    fps: 12,
    prefix: 'hero',
    autoTrim: true,
    atlasFormat: 'simple',
  }) as {
    fps: number;
    columns: number;
    animations: Record<string, string[]>;
    frames: Array<{ name: string; clip: string; hold: number; durationMs: number }>;
  };
  assert.equal(simple.fps, 12);
  assert.equal(simple.columns, 2);
  assert.equal(simple.frames[0].name, 'run_00');
  assert.equal(simple.frames[0].hold, 2);
  assert.equal(simple.frames[0].durationMs, 167);
  assert.equal(simple.frames[1].clip, 'idle');
  assert.deepEqual(simple.animations.idle, ['idle_00']);
});
