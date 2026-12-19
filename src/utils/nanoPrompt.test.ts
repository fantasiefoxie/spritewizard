import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNanoBananaPrompt,
  NANO_ANIMATION_ACTIONS,
  NANO_ART_STYLES,
  parseGridDimensions,
} from './nanoPrompt';

test('parseGridDimensions parses valid and fallback grid strings', () => {
  assert.deepEqual(parseGridDimensions('4x2'), { cols: 4, rows: 2, totalFrames: 8 });
  assert.deepEqual(parseGridDimensions('4x1'), { cols: 4, rows: 1, totalFrames: 4 });
  assert.deepEqual(parseGridDimensions('invalid'), { cols: 4, rows: 1, totalFrames: 4 });
});

test('buildNanoBananaPrompt formats grid, subject, style, action, and background instructions', () => {
  const res = buildNanoBananaPrompt({
    subject: 'clockwork owl mage',
    style: NANO_ART_STYLES[0].value,
    action: NANO_ANIMATION_ACTIONS[0].value,
    grid: '4x2',
    bgMode: 'chroma',
  });

  assert.equal(res.cols, 4);
  assert.equal(res.rows, 2);
  assert.equal(res.totalFrames, 8);
  assert.match(res.prompt, /4 columns by 2 rows uniform grid \(8 equal cells/);
  assert.match(res.prompt, /Subject: clockwork owl mage\./);
  assert.match(res.prompt, /#00FF00 bright green chroma-key/);
});
