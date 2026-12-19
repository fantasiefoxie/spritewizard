import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTextToVideoPlan,
  extractVideoActorsFromPrompt,
  TEXT_TO_VIDEO_STARTERS,
} from './textToVideo';
import { buildMasterVideoSchedule } from './videoSequencer';

test('extractVideoActorsFromPrompt casts lead hero and co-actor rival when interaction exists', () => {
  const duelActors = extractVideoActorsFromPrompt(
    'Cyber ninja dodges a crimson drone laser across a neon bridge',
    'pixel-16'
  );
  assert.equal(duelActors.length, 2);
  assert.equal(duelActors[0].role, 'lead');
  assert.equal(duelActors[1].role, 'co-actor');
  assert.ok(duelActors[0].name.includes('ninja'));
  assert.ok(duelActors[1].name.includes('drone'));

  const soloActors = extractVideoActorsFromPrompt(
    'Emerald slime hops across a peaceful sunny meadow',
    'pixel-16'
  );
  assert.equal(soloActors.length, 1);
  assert.equal(soloActors[0].role, 'lead');
});

test('buildTextToVideoPlan builds multi-shot choreography, custom motion clip plans, and valid master schedule', () => {
  const plan = buildTextToVideoPlan({
    prompt:
      'Cyber ninja sprints across a neon bridge, dodges a crimson drone laser, and unleashes a lightning slash!',
  });

  assert.equal(plan.backdrop, 'neon-city');
  assert.equal(plan.animationStyle, 'anime-sakuga');
  assert.equal(plan.aspect, '16:9');
  assert.equal(plan.shots.length, 3);
  assert.equal(new Set(plan.shots.map((s) => s.label)).size, 3);
  assert.ok(plan.title.includes('CYBER NINJA'));
  assert.ok(plan.clipPlans.length >= 3);

  const clipsMeta = plan.clipPlans.map((c) => ({
    id: c.clipId,
    name: c.clipName,
    frameCount: c.frameCount,
    fps: c.fps,
  }));

  const schedule = buildMasterVideoSchedule(plan.shots, clipsMeta, 24, plan.animationStyle);
  assert.ok(schedule.frames.length > 24);
  assert.ok(schedule.totalDurationSec > 1.0);
  assert.equal(schedule.shotRanges.length, plan.shots.length);
  assert.ok(schedule.sfxEvents.length >= 1);
});

test('buildTextToVideoPlan handles vertical aspect hints and short single-clause prompts gracefully', () => {
  const vertical = buildTextToVideoPlan({
    prompt: 'Emerald slime celebrates "We made it!" in vertical shorts format',
    aspect: 'auto',
    animationStyle: 'auto',
  });
  assert.equal(vertical.aspect, '9:16');
  assert.equal(vertical.animationStyle, 'rubberhose');
  assert.ok(vertical.shots.length >= 2);
  assert.equal(vertical.shots[0].subtitleText, 'We made it!');

  for (const starter of TEXT_TO_VIDEO_STARTERS) {
    const p = buildTextToVideoPlan({ prompt: starter.prompt });
    assert.ok(p.shots.length >= 2);
    assert.ok(p.clipPlans.length >= 1);
  }
});

test('buildTextToVideoPlan rejects empty prompts cleanly', () => {
  assert.throws(() => buildTextToVideoPlan({ prompt: '   ' }), /Enter a scene/);
});
