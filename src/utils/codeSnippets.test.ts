import test from 'node:test';
import assert from 'node:assert/strict';
import { generateEngineSnippet } from './codeSnippets';

const sampleParams = {
  prefix: 'hero',
  clipName: 'jump',
  fps: 12,
  cellWidth: 64,
  cellHeight: 64,
  sheetWidth: 256,
  sheetHeight: 64,
  padding: 2,
  pingPong: false,
  pixelArt: true,
  rects: [
    { key: 'hero_jump_00', clipName: 'jump', sourceName: 'f1', x: 2, y: 2, w: 64, h: 64, hold: 1 },
    { key: 'hero_jump_01', clipName: 'jump', sourceName: 'f2', x: 68, y: 2, w: 64, h: 64, hold: 2 },
  ],
};

test('generateEngineSnippet outputs accurate CSS steps() keyframes', () => {
  const css = generateEngineSnippet({ ...sampleParams, target: 'css' });
  assert.ok(css.includes('.hero-jump'));
  assert.ok(css.includes('steps(2)'));
  assert.ok(css.includes("url('hero.png')"));
  assert.ok(css.includes('image-rendering: pixelated;'));
});

test('generateEngineSnippet outputs Phaser 3 and PixiJS snippets with clip names and hold timing', () => {
  const canvasCode = generateEngineSnippet({ ...sampleParams, target: 'canvas' });
  assert.ok(canvasCode.includes('"hold":2'));

  const phaserCode = generateEngineSnippet({ ...sampleParams, target: 'phaser3' });
  assert.ok(phaserCode.includes("key: 'hero_jump'"));
  assert.ok(phaserCode.includes('frameRate: 12'));

  const pixiCode = generateEngineSnippet({ ...sampleParams, target: 'pixijs' });
  assert.ok(pixiCode.includes("sheet.animations['jump']"));
  assert.ok(pixiCode.includes("scaleMode = 'nearest'"));

  const godotCode = generateEngineSnippet({ ...sampleParams, target: 'godot4' });
  assert.ok(godotCode.includes('[gd_resource type="SpriteFrames"'));
  assert.ok(godotCode.includes('Rect2(2, 2, 64, 64)'));
  assert.ok(godotCode.includes('"speed": 12.0'));

  const unityCode = generateEngineSnippet({ ...sampleParams, target: 'unity' });
  assert.ok(unityCode.includes('FilterMode.Point'));
  assert.ok(unityCode.includes('TextureImporterCompression.Uncompressed'));
  assert.ok(unityCode.includes('new Rect(68, 0, 64, 64)'));
});
