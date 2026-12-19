import test from 'node:test';
import assert from 'node:assert/strict';
import {
  choreographStoryPromptOffline,
  computeSpriteStackLayers,
  evaluateMultiDirectionYawDeg,
  extractPaletteFromRgba,
  getPresetRgbPalette,
  normalizeFountainNewlines,
  quantizeRgbaToPalette,
} from './spriteCookAi';
import { parseScreenplayScript } from './screenplayIngester';

test('extractPaletteFromRgba and quantizeRgbaToPalette lock pixels strictly to palette colors', () => {
  // 2x2 RGBA: sky-blue, coral-red, transparent, near-blue
  const rgba = new Uint8ClampedArray([
    34, 211, 238, 255,
    244, 63, 94, 255,
    10, 20, 30, 0,
    30, 200, 230, 180,
  ]);
  const extracted = extractPaletteFromRgba(rgba, 8);
  assert.ok(extracted.length >= 2);

  const pico8 = getPresetRgbPalette('pico8');
  quantizeRgbaToPalette(rgba, pico8);

  // Transparent pixel stays completely transparent
  assert.equal(rgba[11], 0);
  // Every opaque pixel matches an exact PICO-8 RGB triplet
  const matchesPico = (r: number, g: number, b: number) =>
    pico8.some(([pr, pg, pb]) => pr === r && pg === g && pb === b);

  assert.ok(matchesPico(rgba[0], rgba[1], rgba[2]));
  assert.ok(matchesPico(rgba[4], rgba[5], rgba[6]));
  assert.ok(matchesPico(rgba[12], rgba[13], rgba[14]));
  assert.equal(rgba[15], 255);
});

test('computeSpriteStackLayers and evaluateMultiDirectionYawDeg generate bounded 3D depth layers', () => {
  const layers = computeSpriteStackLayers(8, 90);
  assert.equal(layers.length, 8);
  assert.ok(layers[0].shadeAlpha < layers[7].shadeAlpha);
  assert.ok(Math.abs(layers[7].offsetX) > Math.abs(layers[0].offsetX));

  assert.equal(evaluateMultiDirectionYawDeg(0, 8, 8), 0);
  assert.equal(evaluateMultiDirectionYawDeg(2, 8, 8), 90);
  assert.equal(evaluateMultiDirectionYawDeg(4, 8, 8), 180);
});

test('choreographStoryPromptOffline produces Fountain script and style recommendation', () => {
  const res = choreographStoryPromptOffline(
    'Cyber ninja spins through neon rain and slashes a drone'
  );
  assert.equal(res.suggestedPalette, 'cyber-neon');
  assert.equal(res.suggestedStackDepth, 8);
  const parsed = parseScreenplayScript(res.script, 12);
  assert.ok(parsed.beats.length >= 3);
  assert.ok(parsed.beats.some((b) => b.kind === 'sfx'));
});

test('normalizeFountainNewlines unpacks flattened single-line LLM script output into beats', () => {
  const flat =
    'TITLE: Neon Rain Slash EXT. CYBER ROOFTOP - NIGHT Neon rain streaks down. [SFX: WHOOSH-WHIRR] CYBER NINJA (fierce, mid-spin) Out of my sight! The blade SLASHES cleanly.';
  const unpacked = normalizeFountainNewlines(flat);
  const parsed = parseScreenplayScript(unpacked, 12);
  assert.equal(parsed.title, 'Neon Rain Slash');
  assert.equal(parsed.scenesCount, 1);
  assert.ok(parsed.beats.some((b) => b.kind === 'sfx'));
  assert.ok(parsed.beats.some((b) => b.kind === 'dialogue' && b.speaker === 'CYBER NINJA'));
  assert.ok(parsed.beats.length >= 5);
});
