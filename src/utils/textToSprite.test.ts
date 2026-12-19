import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractAccessories,
  extractPaletteFromPrompt,
  generateProceduralSpriteFromText,
  inferArchetype,
  normalizeAiSpriteJson,
} from './textToSprite';

test('inferArchetype classifies slimes, flyers, items, and humanoids accurately', () => {
  assert.equal(inferArchetype('emerald crystal slime with crown'), 'slime-blob');
  assert.equal(inferArchetype('fire dragon hatching'), 'flying-creature');
  assert.equal(inferArchetype('golden glowing katana sword'), 'item-prop');
  assert.equal(inferArchetype('cyberpunk samurai knight with sword'), 'humanoid');
});

test('extractPaletteFromPrompt and extractAccessories detect themes and gear', () => {
  const pal = extractPaletteFromPrompt('crimson fire demon with horns and cape');
  assert.equal(pal.primary, '#ef4444');
  const acc = extractAccessories('crimson fire demon with horns and cape');
  assert.equal(acc.horns, true);
  assert.equal(acc.cape, true);
  assert.equal(acc.wizardHat, false);
});

test('generateProceduralSpriteFromText renders valid 16x16, 24x24, and cel-vector sprites', () => {
  const p16 = generateProceduralSpriteFromText('emerald slime with crown', 'pixel-16');
  assert.equal(p16.kind, 'pixel');
  assert.equal(p16.width, 16);
  assert.equal(p16.rows.length, 16);
  assert.equal(p16.recommendedMotion, 'jump-bounce');
  assert.ok(p16.rows.some((r) => r.includes('K') && r.includes('G')));

  const p24 = generateProceduralSpriteFromText('cyberpunk robot with visor', 'pixel-24');
  assert.equal(p24.kind, 'pixel');
  assert.equal(p24.width, 24);
  assert.equal(p24.rows.length, 24);

  const vec = generateProceduralSpriteFromText('wizard mage with cape', 'vector-cel');
  assert.equal(vec.kind, 'vector');
  assert.ok(vec.svgMarkup.includes('<svg'));
  assert.ok(vec.svgMarkup.includes('mainGrad'));
});

test('normalizeAiSpriteJson parses array palette and pixel grid rows cleanly', () => {
  const normalized = normalizeAiSpriteJson({
    name: 'Shadow Imp',
    recommendedMotion: 'float-hover',
    palette: [
      { symbol: 'K', hex: '#0f172a' },
      { symbol: 'P', hex: '#8b5cf6' },
    ],
    rows: ['..KK..', '.KPPK.', '.KPPK.', '..KK..'],
  });
  assert.equal(normalized.kind, 'pixel');
  if (normalized.kind === 'pixel') {
    assert.equal(normalized.name, 'shadow_imp');
    assert.equal(normalized.width, 6);
    assert.equal(normalized.height, 4);
    assert.equal(normalized.palette.P, '#8b5cf6');
  }
});
