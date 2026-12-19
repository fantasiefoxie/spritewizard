import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeAudioSamples,
  encodeMonoFloatToWavBytes,
  synthesizeDemoAudioSamples,
} from './audioIngester';

test('analyzeAudioSamples detects silence without false onsets', () => {
  const silent = new Float32Array(22050);
  const res = analyzeAudioSamples(silent, 22050, 12, 'silence.wav');
  assert.equal(res.frames.length, 12);
  assert.equal(res.onsetCount, 0);
  assert.ok(res.frames.every((f) => f.rms === 0 && !f.isOnset && f.viseme === 'rest'));
});

test('analyzeAudioSamples detects drum transients and distinguishes bass vs bright audio', () => {
  const sampleRate = 22050;
  const buf = new Float32Array(sampleRate * 2); // 2 seconds

  // Low-frequency punch at 0.5s (100 Hz)
  for (let i = 0; i < 3500; i++) {
    buf[Math.floor(0.5 * sampleRate) + i] = Math.sin((2 * Math.PI * 100 * i) / sampleRate) * 0.9;
  }
  // Bright crisp chime/fricative at 1.4s (3200 Hz)
  for (let i = 0; i < 3500; i++) {
    buf[Math.floor(1.4 * sampleRate) + i] = Math.sin((2 * Math.PI * 3200 * i) / sampleRate) * 0.85;
  }

  const res = analyzeAudioSamples(buf, sampleRate, 12, 'mix.wav');
  assert.equal(res.frames.length, 24);
  assert.ok(res.onsetCount >= 2, `Expected >=2 onsets, got ${res.onsetCount}`);

  const bassFrame = res.frames[6]; // ~0.5s
  const brightFrame = res.frames[17]; // ~1.41s
  assert.ok(bassFrame.rms > 0.5);
  assert.ok(brightFrame.rms > 0.5);
  assert.ok(
    brightFrame.brightness > bassFrame.brightness + 0.3,
    `Expected higher ZCR brightness for 3200Hz (${brightFrame.brightness}) vs 100Hz (${bassFrame.brightness})`
  );
});

test('synthesizeDemoAudioSamples and encodeMonoFloatToWavBytes generate valid RIFF WAVE PCM audio', () => {
  const samples = synthesizeDemoAudioSamples('battle-drums', 22050);
  const analysis = analyzeAudioSamples(samples, 22050, 12, 'battle.wav');
  assert.ok(analysis.onsetCount >= 4);
  assert.equal(analysis.waveformBars.length, 96);

  const wav = encodeMonoFloatToWavBytes(samples, 22050);
  const header = String.fromCharCode(...wav.slice(0, 4));
  const waveTag = String.fromCharCode(...wav.slice(8, 12));
  assert.equal(header, 'RIFF');
  assert.equal(waveTag, 'WAVE');
  assert.equal(wav.length, 44 + samples.length * 2);
});
