import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDirectorTimelineSchedule,
  classifyScreenplayMotion,
  parseScreenplayScript,
  storyProseToFountain,
} from './screenplayIngester';
import { analyzeAudioSamples } from './audioIngester';

test('parseScreenplayScript extracts scenes, character dialogue, parentheticals, and SFX cues', () => {
  const script = `TITLE: GATE CRASH
INT. CASTLE HALL - NIGHT

Hero breathes steadily near the torches.

[SFX: THUNDER CRASH]

GUARD
(shouting)
Hold the gate right now!`;

  const parsed = parseScreenplayScript(script, 12);
  assert.equal(parsed.title, 'GATE CRASH');
  assert.equal(parsed.scenesCount, 1);
  assert.deepEqual(parsed.speakers, ['GUARD']);
  assert.equal(parsed.beats.length, 4);
  assert.equal(parsed.beats[0].kind, 'scene');
  assert.equal(parsed.beats[1].kind, 'action');
  assert.equal(parsed.beats[1].motionPreset, 'idle-breathe');
  assert.equal(parsed.beats[2].kind, 'sfx');
  assert.equal(parsed.beats[2].accentFlash, true);
  assert.equal(parsed.beats[2].accentFx, 'shockwave');
  assert.equal(parsed.beats[3].kind, 'dialogue');
  assert.equal(parsed.beats[3].speaker, 'GUARD');
  assert.equal(parsed.beats[3].parenthetical, 'shouting');
});

test('classifyScreenplayMotion routes combat, jump, spin, levitation, and expanded activity verbs accurately', () => {
  assert.equal(classifyScreenplayMotion('Knight slashes the shadow orb.', 'action').motionPreset, 'attack-lunge');
  assert.equal(classifyScreenplayMotion('Slime leaps across the pit.', 'action').motionPreset, 'jump-bounce');
  assert.equal(classifyScreenplayMotion('Mage levitates calmly.', 'action').motionPreset, 'float-hover');
  assert.equal(classifyScreenplayMotion('Dancer twirls fast.', 'action').motionPreset, 'turntable-spin');

  assert.equal(classifyScreenplayMotion('Thief sneaks silently behind the pillar.', 'action').motionPreset, 'crouch-stealth');
  assert.equal(classifyScreenplayMotion('Runner sprints across the rooftop.', 'action').motionPreset, 'run-sprint');
  assert.equal(classifyScreenplayMotion('Explorer swims through the lagoon.', 'action').motionPreset, 'swim-glide');
  assert.equal(classifyScreenplayMotion('Climber scrambles up the stone wall.', 'action').motionPreset, 'climb-scramble');
  assert.equal(classifyScreenplayMotion('Acrobat performs a high backflip.', 'action').motionPreset, 'double-flip');
  assert.equal(classifyScreenplayMotion('Paladin parries the heavy blow with his shield.', 'action').motionPreset, 'block-parry');
  assert.equal(classifyScreenplayMotion('Rogue dodge rolls beneath the swing.', 'action').motionPreset, 'dodge-roll');
  assert.equal(classifyScreenplayMotion('Hero powers up in a golden aura!', 'action').motionPreset, 'charge-powerup');
  assert.equal(classifyScreenplayMotion('Sorceress casts a frost spell.', 'action').motionPreset, 'cast-spell');
  assert.equal(classifyScreenplayMotion('Ranger shoots a flaming arrow.', 'action').motionPreset, 'bow-shoot');
  assert.equal(classifyScreenplayMotion('Boss collapses in defeat.', 'action').motionPreset, 'knockout-fall');
  assert.equal(classifyScreenplayMotion('Goblin sways dizzy and confused.', 'action').motionPreset, 'dizzy-stun');
  assert.equal(classifyScreenplayMotion('Bard laughs heartily.', 'action').motionPreset, 'laugh-shrug');
  assert.equal(classifyScreenplayMotion('Hero picks up the glowing relic.', 'action').motionPreset, 'interact-pickup');
  assert.equal(classifyScreenplayMotion('Wizard teleports into the shrine.', 'action').motionPreset, 'spawn-warp');
});

test('storyProseToFountain formats plain prose and quoted dialogue into parseable Fountain script', () => {
  const fountain = storyProseToFountain(
    'A brave slime hops onto a stone. Knight shouts, "Stand back!" Then lightning crashes!'
  );
  const parsed = parseScreenplayScript(fountain, 12);
  assert.ok(parsed.beats.length >= 4);
  assert.ok(parsed.beats.some((b) => b.kind === 'dialogue' && b.text.includes('Stand back!')));
  assert.ok(parsed.beats.some((b) => b.kind === 'sfx'));
});

test('buildDirectorTimelineSchedule combines screenplay beats and audio features into valid bounded poses with acting FX', () => {
  const parsed = parseScreenplayScript('Hero leaps forward!\n[SFX: BOOM]', 12);
  const samples = new Float32Array(22050); // 1 second
  for (let i = 0; i < 4000; i++) {
    samples[8000 + i] = Math.sin((2 * Math.PI * 160 * i) / 22050) * 0.9;
  }
  const analyzed = analyzeAudioSamples(samples, 22050, 12, 'impact.wav');

  const schedule = buildDirectorTimelineSchedule({
    beats: parsed.beats,
    audioFrames: analyzed.frames,
    fps: 12,
    mode: 'combined',
    reactivity: 1.0,
    squashAmount: 1.0,
    flashOnPeak: true,
    enableActingFx: true,
    enableCameraShake: true,
  });

  assert.equal(schedule.length, analyzed.frames.length);
  for (const pose of schedule) {
    assert.ok(pose.sx >= 0.55 && pose.sx <= 1.65);
    assert.ok(pose.sy >= 0.55 && pose.sy <= 1.65);
    assert.ok(pose.mouthOpenRatio >= 0 && pose.mouthOpenRatio <= 1);
    assert.ok(pose.beatId !== null);
  }
  assert.ok(schedule.some((p) => p.isAudioOnset));
  assert.ok(schedule.some((p) => p.accentStrength > 0));
});
