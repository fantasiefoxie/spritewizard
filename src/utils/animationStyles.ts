import { clamp, lerp, type MotionPose } from './motionSynthesizer';

export type AnimationStyleId =
  | 'pixar-3d'
  | 'anime-sakuga'
  | 'spider-verse'
  | 'retro-arcade'
  | 'rubberhose'
  | 'cinematic-noir';

export type ShotTransitionType =
  | 'cut'
  | 'crossfade'
  | 'whip-pan'
  | 'flash-cut'
  | 'iris-wipe';

export type ActorEntranceStyle = 'on-mark' | 'slide-in' | 'drop-squash';

export type StageParticleMode =
  | 'auto'
  | 'none'
  | 'sparks'
  | 'petals'
  | 'embers'
  | 'dust';

export interface AnimationStyleProfile {
  id: AnimationStyleId;
  label: string;
  tagline: string;
  cadenceStep: number; // 1 = smooth every frame, 2 = animated on twos, 3 = comic pose hold
  squashMultiplier: number;
  smearMultiplier: number;
  rimColor: string;
  rimIntensity: number;
  scanlines: boolean;
  halftone: boolean;
  filmGrain: number;
  monochromeWeight: number;
  vignetteStrength: number;
  defaultParticle: Exclude<StageParticleMode, 'auto'>;
  chromaticSplitPx: number;
}

export const ANIMATION_STYLES: AnimationStyleProfile[] = [
  {
    id: 'pixar-3d',
    label: 'Pixar Feature 3D',
    tagline: 'Continuous 24fps curves, soft key-rim lighting & warm studio depth',
    cadenceStep: 1,
    squashMultiplier: 1.0,
    smearMultiplier: 0.75,
    rimColor: 'rgba(253, 224, 171, 0.55)',
    rimIntensity: 0.55,
    scanlines: false,
    halftone: false,
    filmGrain: 0.02,
    monochromeWeight: 0,
    vignetteStrength: 0.25,
    defaultParticle: 'dust',
    chromaticSplitPx: 0,
  },
  {
    id: 'anime-sakuga',
    label: 'Anime Sakuga',
    tagline: 'On-twos impact snaps, speedlines, cel rim bloom & flash frames',
    cadenceStep: 2,
    squashMultiplier: 1.2,
    smearMultiplier: 1.65,
    rimColor: 'rgba(56, 189, 248, 0.75)',
    rimIntensity: 0.85,
    scanlines: false,
    halftone: false,
    filmGrain: 0.03,
    monochromeWeight: 0,
    vignetteStrength: 0.35,
    defaultParticle: 'sparks',
    chromaticSplitPx: 2.5,
  },
  {
    id: 'spider-verse',
    label: 'Comic On-Twos',
    tagline: 'Stepped pose-to-pose holds, halftone dots & RGB offset smears',
    cadenceStep: 2,
    squashMultiplier: 1.28,
    smearMultiplier: 1.45,
    rimColor: 'rgba(244, 63, 94, 0.72)',
    rimIntensity: 0.75,
    scanlines: false,
    halftone: true,
    filmGrain: 0.05,
    monochromeWeight: 0,
    vignetteStrength: 0.32,
    defaultParticle: 'petals',
    chromaticSplitPx: 4.0,
  },
  {
    id: 'retro-arcade',
    label: '16-Bit Arcade CRT',
    tagline: 'Crisp pixel snap, hit-stop holds, phosphor scanlines & arcade punch',
    cadenceStep: 1,
    squashMultiplier: 0.85,
    smearMultiplier: 1.1,
    rimColor: 'rgba(34, 211, 238, 0.5)',
    rimIntensity: 0.45,
    scanlines: true,
    halftone: false,
    filmGrain: 0,
    monochromeWeight: 0,
    vignetteStrength: 0.3,
    defaultParticle: 'embers',
    chromaticSplitPx: 1.5,
  },
  {
    id: 'rubberhose',
    label: '1930s Rubberhose',
    tagline: 'Elastic cartoon squash, rhythmic bounce & vintage inkwell grain',
    cadenceStep: 2,
    squashMultiplier: 1.45,
    smearMultiplier: 1.3,
    rimColor: 'rgba(245, 245, 220, 0.55)',
    rimIntensity: 0.35,
    scanlines: false,
    halftone: false,
    filmGrain: 0.14,
    monochromeWeight: 0.82,
    vignetteStrength: 0.52,
    defaultParticle: 'dust',
    chromaticSplitPx: 0,
  },
  {
    id: 'cinematic-noir',
    label: 'Cinematic Noir',
    tagline: 'Moody spotlight cones, drifting dust & high-contrast film vignette',
    cadenceStep: 1,
    squashMultiplier: 0.9,
    smearMultiplier: 0.8,
    rimColor: 'rgba(148, 163, 184, 0.7)',
    rimIntensity: 0.7,
    scanlines: false,
    halftone: false,
    filmGrain: 0.11,
    monochromeWeight: 0.55,
    vignetteStrength: 0.62,
    defaultParticle: 'dust',
    chromaticSplitPx: 0,
  },
];

export const SHOT_TRANSITION_OPTIONS: Array<{ id: ShotTransitionType; label: string }> = [
  { id: 'cut', label: 'Hard Cut' },
  { id: 'crossfade', label: 'Crossfade Dissolve' },
  { id: 'whip-pan', label: 'Whip Pan' },
  { id: 'flash-cut', label: 'Sakuga Flash Cut' },
  { id: 'iris-wipe', label: 'Classic Iris Wipe' },
];

export const ACTOR_ENTRANCE_OPTIONS: Array<{ id: ActorEntranceStyle; label: string }> = [
  { id: 'on-mark', label: 'On Mark' },
  { id: 'slide-in', label: 'Ease Slide In' },
  { id: 'drop-squash', label: 'Drop + Impact Squash' },
];

export const STAGE_PARTICLE_OPTIONS: Array<{ id: StageParticleMode; label: string }> = [
  { id: 'auto', label: 'Auto from Style' },
  { id: 'sparks', label: 'Cyber Sparks' },
  { id: 'petals', label: 'Sakura Petals' },
  { id: 'embers', label: 'Rising Embers' },
  { id: 'dust', label: 'Studio Dust Motes' },
  { id: 'none', label: 'No Particles' },
];

export function getAnimationStyleProfile(id: AnimationStyleId): AnimationStyleProfile {
  return ANIMATION_STYLES.find((s) => s.id === id) ?? ANIMATION_STYLES[0];
}

/**
 * Quantizes continuous shot progress or frame index for "on-twos" comic/anime styles
 * while keeping smooth camera motion intact.
 */
export function quantizeFrameIndexForStyle(
  frameIdx: number,
  totalFrames: number,
  styleId: AnimationStyleId
): number {
  const safeTotal = Math.max(1, totalFrames);
  const profile = getAnimationStyleProfile(styleId);
  if (profile.cadenceStep <= 1) return ((frameIdx % safeTotal) + safeTotal) % safeTotal;
  const snapped = Math.floor(frameIdx / profile.cadenceStep) * profile.cadenceStep;
  return ((snapped % safeTotal) + safeTotal) % safeTotal;
}

/**
 * Shapes an evaluated MotionPose using the chosen studio animation style
 * (e.g., Rubberhose boosts volume squash & swing; Sakuga sharpens smears & holds).
 */
export function applyStyleToMotionPose(pose: MotionPose, styleId: AnimationStyleId): MotionPose {
  const profile = getAnimationStyleProfile(styleId);
  if (styleId === 'pixar-3d') {
    return pose;
  }

  const syDelta = pose.sy - 1;
  const sxDelta = pose.sx - 1;
  const nextSy = clamp(1 + syDelta * profile.squashMultiplier, 0.5, 1.72);
  const nextSx = clamp(1 + sxDelta * profile.squashMultiplier, 0.5, 1.72);

  let extraRot = pose.rotationDeg;
  let extraHold = pose.hold;
  if (styleId === 'rubberhose') {
    extraRot *= 1.3;
  } else if (styleId === 'anime-sakuga' || styleId === 'spider-verse') {
    extraHold = pose.flashAmount > 0 ? Math.max(pose.hold, 2) : pose.hold;
  } else if (styleId === 'retro-arcade') {
    extraHold = pose.flashAmount > 0.2 ? 2.5 : pose.hold;
  }

  return {
    ...pose,
    sx: Number(nextSx.toFixed(3)),
    sy: Number(nextSy.toFixed(3)),
    rotationDeg: Number(extraRot.toFixed(2)),
    smearDeltaXRatio: Number((pose.smearDeltaXRatio * profile.smearMultiplier).toFixed(3)),
    smearDeltaYRatio: Number((pose.smearDeltaYRatio * profile.smearMultiplier).toFixed(3)),
    hold: extraHold,
  };
}

export interface ActorEntranceTransform {
  offsetXRatio: number;
  offsetYRatio: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
}

/**
 * Evaluates deterministic stage entrance curves during the opening 35% of a shot.
 */
export function evaluateActorEntrance(
  style: ActorEntranceStyle,
  shotProgress: number,
  side: 'left' | 'right'
): ActorEntranceTransform {
  const t = clamp(shotProgress / 0.34, 0, 1);
  if (style === 'on-mark' || t >= 1) {
    return { offsetXRatio: 0, offsetYRatio: 0, scaleX: 1, scaleY: 1, alpha: 1 };
  }

  const dir = side === 'left' ? -1 : 1;
  if (style === 'slide-in') {
    const easeOut = 1 - Math.pow(1 - t, 3);
    return {
      offsetXRatio: dir * lerp(0.24, 0, easeOut),
      offsetYRatio: 0,
      scaleX: lerp(1.08, 1.0, easeOut),
      scaleY: lerp(0.94, 1.0, easeOut),
      alpha: clamp(t * 1.4, 0.15, 1),
    };
  }

  // drop-squash: drops vertically onto stage and rebounds cleanly
  if (t < 0.62) {
    const u = t / 0.62;
    const fall = u * u;
    return {
      offsetXRatio: 0,
      offsetYRatio: lerp(-0.36, 0, fall),
      scaleX: lerp(0.86, 0.9, u),
      scaleY: lerp(1.16, 1.12, u),
      alpha: clamp(u * 1.8, 0.2, 1),
    };
  }

  const impactT = (t - 0.62) / 0.38;
  const bounce = Math.sin(impactT * Math.PI);
  return {
    offsetXRatio: 0,
    offsetYRatio: 0,
    scaleX: 1 + 0.22 * bounce,
    scaleY: 1 - 0.2 * bounce,
    alpha: 1,
  };
}

export interface DeterministicParticle {
  x: number;
  y: number;
  size: number;
  alpha: number;
  vx: number;
  vy: number;
  angle: number;
  hueColor: string;
}

/**
 * Generates deterministic screen-space particles for a given timeSec and mode
 * (zero Math.random calls -> bit-identical previews and offline MP4/WebM renders).
 */
export function generateStageParticles(
  mode: StageParticleMode,
  styleId: AnimationStyleId,
  width: number,
  height: number,
  timeSec: number,
  count = 26
): DeterministicParticle[] {
  const profile = getAnimationStyleProfile(styleId);
  const resolvedMode = mode === 'auto' ? profile.defaultParticle : mode;
  if (resolvedMode === 'none') return [];

  const particles: DeterministicParticle[] = [];
  for (let i = 0; i < count; i++) {
    const seedA = ((i * 73856093) ^ 0x9e3779b9) >>> 0;
    const seedB = ((i * 19349663) ^ 0x85ebca6b) >>> 0;
    const u0 = (seedA % 1000) / 1000;
    const v0 = (seedB % 1000) / 1000;
    const speed = 0.25 + (i % 5) * 0.14;

    let x = u0 * width;
    let y = v0 * height;
    let vx = 0;
    let vy = 0;
    let size = 3;
    let alpha = 0.55;
    let hueColor = '#94a3b8';

    if (resolvedMode === 'sparks') {
      const driftX = (timeSec * (110 + (i % 4) * 45) * speed) % (width + 40);
      x = ((u0 * width - driftX) % width + width) % width;
      y = ((v0 * height + Math.sin(timeSec * 3 + i) * 18) % height + height) % height;
      vx = -18;
      vy = Math.cos(i) * 4;
      size = 2 + (i % 3);
      alpha = 0.45 + (i % 3) * 0.15;
      hueColor = i % 2 === 0 ? '#38bdf8' : '#f472b6';
    } else if (resolvedMode === 'petals') {
      const fallY = timeSec * (44 + (i % 4) * 16);
      const swayX = Math.sin(timeSec * 2.1 + i * 0.9) * 32;
      x = ((u0 * width + swayX + timeSec * 22) % width + width) % width;
      y = ((v0 * height + fallY) % height + height) % height;
      size = 5 + (i % 4);
      alpha = 0.68;
      hueColor = i % 3 === 0 ? '#fbcfe8' : '#f472b6';
    } else if (resolvedMode === 'embers') {
      const riseY = timeSec * (58 + (i % 5) * 14);
      x = ((u0 * width + Math.sin(timeSec * 2.7 + i) * 16) % width + width) % width;
      y = ((v0 * height - riseY) % height + height) % height;
      size = 2.5 + (i % 3);
      alpha = 0.5 + 0.3 * Math.sin(timeSec * 5 + i);
      hueColor = i % 2 === 0 ? '#fb923c' : '#fde047';
    } else {
      // dust motes
      x = ((u0 * width + timeSec * 12 * (i % 2 === 0 ? 1 : -0.6)) % width + width) % width;
      y = ((v0 * height + Math.sin(timeSec * 1.1 + i) * 14) % height + height) % height;
      size = 2 + (i % 3);
      alpha = 0.22 + (i % 3) * 0.08;
      hueColor = styleId === 'cinematic-noir' ? '#cbd5e1' : '#fde68a';
    }

    particles.push({
      x,
      y,
      size,
      alpha: clamp(alpha, 0.08, 0.9),
      vx,
      vy,
      angle: timeSec * (1.2 + (i % 3) * 0.4) + i,
      hueColor,
    });
  }
  return particles;
}
