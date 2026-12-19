import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifySfxFromText,
  mixVideoAudioBuffer,
  synthesizeRetroBgmSamples,
  synthesizeSfxMono,
} from './videoAudioMixer';

test('classifySfxFromText routes screenplay SFX cues accurately', () => {
  assert.equal(classifySfxFromText('HEAVY IMPACT CRASH'), 'impact');
  assert.equal(classifySfxFromText('WHOOSH BLADE SLASH'), 'whoosh');
  assert.equal(classifySfxFromText('ARCANE LASER BLAST'), 'laser');
  assert.equal(classifySfxFromText('SPRING BOUNCE'), 'jump');
  assert.equal(classifySfxFromText('ENERGY AURA HUM'), 'chime');
});

test('synthesizeSfxMono and mixVideoAudioBuffer produce bounded soft-clipped multi-track PCM', () => {
  const impact = synthesizeSfxMono('impact', 22050);
  assert.ok(impact.length > 2000);

  const bgm = synthesizeRetroBgmSamples(2.0, 22050);
  assert.equal(bgm.length, 44100);

  const mixed = mixVideoAudioBuffer({
    durationSec: 2.0,
    sampleRate: 22050,
    sfxEvents: [{ timeSec: 1.0, kind: 'impact', gain: 1.0 }],
    sfxGain: 1.1,
    musicSamples: bgm,
    musicSampleRate: 22050,
    musicGain: 0.6,
    voiceSamples: null,
    voiceGain: 1.0,
  });

  assert.equal(mixed.length, 44100);
  let maxAbs = 0;
  let impactWindowEnergy = 0;
  for (let i = 0; i < mixed.length; i++) {
    maxAbs = Math.max(maxAbs, Math.abs(mixed[i]));
    if (i >= 22050 && i < 24000) {
      impactWindowEnergy += Math.abs(mixed[i]);
    }
  }
  assert.ok(maxAbs <= 1.0, 'Soft-clipped sample must stay within [-1, 1]');
  assert.ok(impactWindowEnergy > 100, 'SFX energy should be present at trigger timestamp');
});
