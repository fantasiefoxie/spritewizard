import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMATION_STYLES,
  applyStyleToMotionPose,
  evaluateActorEntrance,
  generateStageParticles,
  quantizeFrameIndexForStyle,
} from './animationStyles';
import { evaluateMotionPose } from './motionSynthesizer';
import { buildMasterVideoSchedule } from './videoSequencer';

test('animation style cadence snaps on-twos for anime-sakuga and spider-verse', () => {
  assert.equal(ANIMATION_STYLES.length, 6);
  assert.equal(quantizeFrameIndexForStyle(3, 8, 'pixar-3d'), 3);
  assert.equal(quantizeFrameIndexForStyle(3, 8, 'anime-sakuga'), 2);
  assert.equal(quantizeFrameIndexForStyle(5, 8, 'spider-verse'), 4);
});

test('applyStyleToMotionPose amplifies rubberhose squash and sakuga smears', () => {
  const basePose = evaluateMotionPose(3, 12, {
    preset: 'dash-afterimage',
    intensity: 1.0,
    squashStretch: 1.0,
    secondaryTilt: 0.85,
    easing: 'smooth',
    smearFrames: true,
  });

  const sakuga = applyStyleToMotionPose(basePose, 'anime-sakuga');
  assert.ok(Math.abs(sakuga.smearDeltaXRatio) > Math.abs(basePose.smearDeltaXRatio));

  const slamPose = evaluateMotionPose(9, 14, {
    preset: 'squash-slam',
    intensity: 1.0,
    squashStretch: 1.0,
    secondaryTilt: 0.85,
    easing: 'smooth',
    smearFrames: true,
  });
  const rubber = applyStyleToMotionPose(slamPose, 'rubberhose');
  assert.ok(Math.abs(rubber.sy - 1) >= Math.abs(slamPose.sy - 1));
});

test('all 4 new studio presets synthesize valid bounded poses', () => {
  for (const preset of [
    'dash-afterimage',
    'squash-slam',
    'rubber-dance',
    'combo-flurry',
  ] as const) {
    for (let i = 0; i < 12; i++) {
      const pose = evaluateMotionPose(i, 12, {
        preset,
        intensity: 1,
        squashStretch: 1,
        secondaryTilt: 0.85,
        easing: 'smooth',
        smearFrames: true,
        styleId: 'anime-sakuga',
      });
      assert.ok(Number.isFinite(pose.sx) && pose.sx > 0.3);
      assert.ok(Number.isFinite(pose.sy) && pose.sy > 0.3);
      assert.ok(pose.phaseLabel.length > 0);
    }
  }
});

test('evaluateActorEntrance and generateStageParticles produce deterministic stage transforms', () => {
  const slideStart = evaluateActorEntrance('slide-in', 0, 'left');
  const slideSettled = evaluateActorEntrance('slide-in', 0.8, 'left');
  assert.ok(slideStart.offsetXRatio < 0);
  assert.equal(slideSettled.offsetXRatio, 0);

  const dropAir = evaluateActorEntrance('drop-squash', 0.05, 'right');
  const dropLand = evaluateActorEntrance('drop-squash', 0.28, 'right');
  assert.ok(dropAir.offsetYRatio < 0);
  assert.ok(dropLand.scaleX > 1);

  const p1 = generateStageParticles('auto', 'anime-sakuga', 1280, 720, 1.25, 16);
  const p2 = generateStageParticles('auto', 'anime-sakuga', 1280, 720, 1.25, 16);
  assert.equal(p1.length, 16);
  assert.deepEqual(p1, p2);
});

test('buildMasterVideoSchedule emits transitions, actor entrances, and style cadence quantization', () => {
  const sched = buildMasterVideoSchedule(
    [
      {
        id: 's1',
        label: 'Shot 1',
        clipId: 'c1',
        activeSpeaker: 'left',
        repeatCount: 1,
        cameraPreset: 'static',
        parallaxSpeed: 1,
        sfxCue: 'none',
        transition: 'cut',
        entrance: 'on-mark',
      },
      {
        id: 's2',
        label: 'Shot 2',
        clipId: 'c1',
        activeSpeaker: 'both',
        repeatCount: 1,
        cameraPreset: 'action-shake',
        parallaxSpeed: 1.2,
        sfxCue: 'impact',
        transition: 'flash-cut',
        entrance: 'drop-squash',
      },
    ],
    [{ id: 'c1', name: 'run', frameCount: 8, fps: 12 }],
    24,
    'anime-sakuga'
  );

  const shot2First = sched.frames.find((f) => f.shotId === 's2');
  assert.ok(shot2First);
  assert.equal(shot2First.transitionType, 'flash-cut');
  assert.equal(shot2First.transitionProgress, 0);
  assert.equal(shot2First.entrance, 'drop-squash');
  // Every scheduled frame under anime-sakuga snaps to even index
  assert.ok(sched.frames.every((f) => f.primaryFrameIdx % 2 === 0));
});
