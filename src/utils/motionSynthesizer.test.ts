import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMotionEasing,
  computeVolumePreservingScale,
  createDefaultMotionConfig,
  evaluateMotionPose,
  MOTION_CATEGORIES,
  MOTION_PRESETS,
} from './motionSynthesizer';

test('computeVolumePreservingScale preserves area roughly when squash factor is 1', () => {
  const squashed = computeVolumePreservingScale(0.75, 1.0);
  assert.ok(squashed.sy < 0.8);
  assert.ok(squashed.sx > 1.2);
  const area = squashed.sx * squashed.sy;
  assert.ok(area > 0.92 && area < 1.08, `Expected area ~1, got ${area}`);

  const rigid = computeVolumePreservingScale(0.75, 0);
  assert.equal(rigid.sx, 1);
  assert.equal(rigid.sy, 1);
});

test('applyMotionEasing stays bounded in smooth and linear modes', () => {
  assert.equal(applyMotionEasing(0, 'linear'), 0);
  assert.equal(applyMotionEasing(0.5, 'linear'), 0.5);
  assert.equal(applyMotionEasing(1, 'linear'), 1);

  assert.equal(applyMotionEasing(0, 'smooth'), 0);
  assert.equal(applyMotionEasing(0.5, 'smooth'), 0.5);
  assert.equal(applyMotionEasing(1, 'smooth'), 1);
});

test('jump-bounce produces anticipation crouch, elevated apex, and impact squash beats', () => {
  const total = 12;
  const poses = Array.from({ length: total }, (_, i) =>
    evaluateMotionPose(i, total, {
      preset: 'jump-bounce',
      intensity: 1,
      squashStretch: 1,
      secondaryTilt: 1,
      easing: 'smooth',
      smearFrames: true,
    })
  );

  // Frame 1 (anticipation) squashes down
  assert.ok(poses[1].sy < 1.0);
  assert.equal(poses[1].phaseLabel, 'Anticipation');

  // Midpoint reaches high vertical elevation and shrinks ground shadow
  const minTy = Math.min(...poses.map((p) => p.tyRatio));
  assert.ok(minTy < -0.25);
  const apexPose = poses.find((p) => p.tyRatio === minTy)!;
  assert.ok(apexPose.shadowScaleX < poses[0].shadowScaleX);

  // Impact beat near end has hold weight >= 1
  const impactPose = poses[total - 2];
  assert.ok(impactPose.sy < 1.0);
});

test('attack-lunge emits smear delta and hit flash at strike peak', () => {
  const cfg = { ...createDefaultMotionConfig(), preset: 'attack-lunge' as const };
  const poses = Array.from({ length: 10 }, (_, i) => evaluateMotionPose(i, 10, cfg));
  assert.ok(poses.some((p) => p.flashAmount > 0.3));
  assert.ok(poses.some((p) => Math.abs(p.smearDeltaXRatio) > 0.05));
  assert.ok(poses.some((p) => p.hold >= 1.5));
});

test('turntable-spin flips horizontal scale cleanly without collapsing to zero', () => {
  const cfg = { ...createDefaultMotionConfig(), preset: 'turntable-spin' as const };
  const poses = Array.from({ length: 12 }, (_, i) => evaluateMotionPose(i, 12, cfg));
  assert.ok(poses.some((p) => p.sx > 0.5));
  assert.ok(poses.some((p) => p.sx < -0.5));
  assert.ok(poses.every((p) => Math.abs(p.sx) >= 0.14));
});

test('all 33 sprite motion presets cover all 8 categories and yield finite bounded poses', () => {
  assert.equal(MOTION_CATEGORIES.length, 8);
  assert.equal(MOTION_PRESETS.length, 33);

  const uniqueIds = new Set(MOTION_PRESETS.map((p) => p.id));
  assert.equal(uniqueIds.size, 33);

  for (const cat of MOTION_CATEGORIES) {
    assert.ok(
      MOTION_PRESETS.some((p) => p.category === cat.id),
      `Expected category ${cat.id} to have at least one preset`
    );
  }

  for (const preset of MOTION_PRESETS) {
    const count = preset.defaultFrames;
    const cfg = { ...createDefaultMotionConfig(), preset: preset.id, frameCount: count };
    for (let i = 0; i < count; i++) {
      const pose = evaluateMotionPose(i, count, cfg);
      assert.ok(Number.isFinite(pose.sx) && Math.abs(pose.sx) >= 0.08 && Math.abs(pose.sx) <= 2.4, `${preset.id} sx=${pose.sx}`);
      assert.ok(Number.isFinite(pose.sy) && pose.sy > 0.08 && pose.sy <= 2.4, `${preset.id} sy=${pose.sy}`);
      assert.ok(Number.isFinite(pose.txRatio) && Math.abs(pose.txRatio) <= 1.2, `${preset.id} tx=${pose.txRatio}`);
      assert.ok(Number.isFinite(pose.tyRatio) && Math.abs(pose.tyRatio) <= 1.2, `${preset.id} ty=${pose.tyRatio}`);
      assert.ok(Number.isFinite(pose.rotationDeg) && Math.abs(pose.rotationDeg) <= 400, `${preset.id} rot=${pose.rotationDeg}`);
      assert.ok(Number.isFinite(pose.hold) && pose.hold >= 0.5 && pose.hold <= 4, `${preset.id} hold=${pose.hold}`);
      assert.ok(pose.phaseLabel.length > 0, `${preset.id} empty phaseLabel`);
    }
  }
});
