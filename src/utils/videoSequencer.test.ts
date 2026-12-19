import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMasterVideoSchedule,
  evaluateVideoShotCamera,
  getVideoResolution,
  importScreenplayIntoVideoShots,
} from './videoSequencer';

test('getVideoResolution returns even HD dimensions for 16:9, 9:16, and 1:1', () => {
  const hd = getVideoResolution('16:9');
  assert.deepEqual(hd, { width: 1280, height: 720 });
  const shorts = getVideoResolution('9:16');
  assert.deepEqual(shorts, { width: 720, height: 1280 });
  const sq = getVideoResolution('1:1');
  assert.deepEqual(sq, { width: 720, height: 720 });
});

test('evaluateVideoShotCamera smoothly animates push-in, pan, and decaying shake', () => {
  const pushEnd = evaluateVideoShotCamera('push-in', 1, 10);
  assert.ok(pushEnd.zoom > 1.15);

  const panStart = evaluateVideoShotCamera('pan-right', 0, 0);
  const panEnd = evaluateVideoShotCamera('pan-right', 1, 20);
  assert.ok(panEnd.panXRatio > panStart.panXRatio);

  const shake0 = evaluateVideoShotCamera('action-shake', 0.1, 1);
  assert.ok(shake0.zoom >= 1.05);
});

test('importScreenplayIntoVideoShots and buildMasterVideoSchedule wire multi-actor shots and SFX events', () => {
  const clips = [
    { id: 'c1', name: 'hero', frameCount: 6, fps: 12 },
    { id: 'c2', name: 'boss', frameCount: 4, fps: 8 },
  ];
  const script = `TITLE: ARENA SHOWDOWN
INT. NEON ARENA - NIGHT

HERO
Stand back now!

Hero slashes forward across the arena.

[SFX: HEAVY IMPACT CRASH]`;

  const shots = importScreenplayIntoVideoShots(script, clips);
  assert.ok(shots.length >= 3);
  assert.equal(shots[0].activeSpeaker, 'left');
  assert.equal(shots[0].subtitleText, 'Stand back now!');
  assert.equal(shots[0].coActorClipId, 'c2');
  assert.ok(shots.some((s) => s.sfxCue === 'impact'));
  assert.ok(shots.some((s) => s.cameraPreset === 'action-shake'));

  const schedule = buildMasterVideoSchedule(shots, clips, 24);
  assert.ok(schedule.frames.length >= 30);
  assert.ok(schedule.sfxEvents.length >= 1);
  assert.ok(schedule.totalDurationSec > 1.0);
});
