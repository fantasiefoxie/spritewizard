import type {
  MotionCategory,
  MotionEasing,
  MotionPresetId,
  MotionSynthesisConfig,
} from '../types/sprite';
import { applyStyleToMotionPose } from './animationStyles';

export const MOTION_CATEGORIES: Array<{ id: MotionCategory; label: string }> = [
  { id: 'idle', label: 'Idle & Pose' },
  { id: 'locomotion', label: 'Move & Traverse' },
  { id: 'aerial', label: 'Aerial & Acro' },
  { id: 'combat', label: 'Melee & Defense' },
  { id: 'magic', label: 'Magic & Ranged' },
  { id: 'damage', label: 'Damage & Status' },
  { id: 'emote', label: 'Emotes & Acting' },
  { id: 'utility', label: 'Utility & FX' },
];

export interface MotionPresetMeta {
  id: MotionPresetId;
  category: MotionCategory;
  label: string;
  subtitle: string;
  defaultFrames: number;
  pivotYRatio: number; // 1.0 = bottom-center feet, 0.5 = center
}

export const MOTION_PRESETS: MotionPresetMeta[] = [
  // Idle & Everyday
  {
    id: 'idle-breathe',
    category: 'idle',
    label: 'Heroic Breathe',
    subtitle: 'Organic chest swell, secondary head tilt & weight shift',
    defaultFrames: 8,
    pivotYRatio: 1.0,
  },
  {
    id: 'crouch-stealth',
    category: 'idle',
    label: 'Crouch & Sneak',
    subtitle: 'Low ducking compression, tiptoe stealth creep & cautious sway',
    defaultFrames: 10,
    pivotYRatio: 1.0,
  },
  {
    id: 'look-around',
    category: 'idle',
    label: 'Alert Look-Around',
    subtitle: 'Scanning left/right glance, curious tilt & weight shift',
    defaultFrames: 12,
    pivotYRatio: 1.0,
  },
  {
    id: 'sit-rest',
    category: 'idle',
    label: 'Sit / Campfire Rest',
    subtitle: 'Settle low into relaxed crouch with slow drowsy breath',
    defaultFrames: 10,
    pivotYRatio: 1.0,
  },

  // Locomotion & Traversal
  {
    id: 'walk-hop',
    category: 'locomotion',
    label: 'Bouncy Trot',
    subtitle: 'Double-beat stride arc, squash contact & forward lean',
    defaultFrames: 8,
    pivotYRatio: 1.0,
  },
  {
    id: 'run-sprint',
    category: 'locomotion',
    label: 'Full Sprint Cycle',
    subtitle: 'Deep forward lean, rapid stride push & pumping velocity smear',
    defaultFrames: 8,
    pivotYRatio: 1.0,
  },
  {
    id: 'dash-afterimage',
    category: 'locomotion',
    label: 'Sakuga Speed Dash',
    subtitle: 'Low coil crouch, hyper smear surge, afterimage snap & skid settle',
    defaultFrames: 12,
    pivotYRatio: 1.0,
  },
  {
    id: 'climb-scramble',
    category: 'locomotion',
    label: 'Climb Ladder / Wall',
    subtitle: 'Alternating left-right rung pull, side shift & upward tug',
    defaultFrames: 10,
    pivotYRatio: 0.5,
  },
  {
    id: 'swim-glide',
    category: 'locomotion',
    label: 'Swim / Water Stroke',
    subtitle: 'Undulating horizontal buoyancy kick & rhythmic paddle surge',
    defaultFrames: 12,
    pivotYRatio: 0.5,
  },

  // Aerial & Acrobatics
  {
    id: 'jump-bounce',
    category: 'aerial',
    label: 'Jump & Squash',
    subtitle: 'Anticipation crouch, launch stretch, apex hang, impact rebound',
    defaultFrames: 12,
    pivotYRatio: 1.0,
  },
  {
    id: 'double-flip',
    category: 'aerial',
    label: 'Somersault Flip',
    subtitle: 'Launch vault, tight mid-air 360° tucked spin & hero landing',
    defaultFrames: 14,
    pivotYRatio: 0.5,
  },
  {
    id: 'wall-kick',
    category: 'aerial',
    label: 'Wall Slide & Kick',
    subtitle: 'Braced wall slide, coil push-off & diagonal rebound vault',
    defaultFrames: 12,
    pivotYRatio: 1.0,
  },
  {
    id: 'float-hover',
    category: 'aerial',
    label: 'Apex Levitate',
    subtitle: 'Figure-8 zero-G float, pendulum tilt & dynamic floor shadow',
    defaultFrames: 12,
    pivotYRatio: 0.5,
  },
  {
    id: 'glide-parachute',
    category: 'aerial',
    label: 'Air Glide / Drift',
    subtitle: 'Gentle wide-pendulum air swing & buoyant canopy float',
    defaultFrames: 12,
    pivotYRatio: 0.5,
  },

  // Melee & Combat
  {
    id: 'attack-lunge',
    category: 'combat',
    label: 'Anticipation Strike',
    subtitle: 'Coil back, smear lunge forward, hit-flash & elastic settle',
    defaultFrames: 10,
    pivotYRatio: 1.0,
  },
  {
    id: 'combo-flurry',
    category: 'combat',
    label: '3-Hit Arcade Combo',
    subtitle: 'Jab, cross-slash & finisher uppercut with hit-stop freeze pauses',
    defaultFrames: 14,
    pivotYRatio: 1.0,
  },
  {
    id: 'squash-slam',
    category: 'combat',
    label: 'Heavy Ground Slam',
    subtitle: 'High apex hang-time, meteor fast-fall & double crater rebound',
    defaultFrames: 14,
    pivotYRatio: 1.0,
  },
  {
    id: 'block-parry',
    category: 'combat',
    label: 'Shield Guard & Parry',
    subtitle: 'Defensive brace, crisp white parry deflect flash & counter stance',
    defaultFrames: 10,
    pivotYRatio: 1.0,
  },
  {
    id: 'dodge-roll',
    category: 'combat',
    label: 'Evasive Dodge Roll',
    subtitle: 'Low tucked forward combat roll with smear & quick pop recovery',
    defaultFrames: 10,
    pivotYRatio: 0.5,
  },

  // Ranged, Magic & Special
  {
    id: 'charge-powerup',
    category: 'magic',
    label: 'Aura Power-Up',
    subtitle: 'Rising high-frequency ki tremor, squash coil & energy burst flash',
    defaultFrames: 12,
    pivotYRatio: 1.0,
  },
  {
    id: 'cast-spell',
    category: 'magic',
    label: 'Arcane Spell Cast',
    subtitle: 'Channeling hover coil, dramatic palm release flash & recoil',
    defaultFrames: 12,
    pivotYRatio: 1.0,
  },
  {
    id: 'bow-shoot',
    category: 'magic',
    label: 'Ranged Shot & Recoil',
    subtitle: 'Taut draw lean-back, breath hold & snappy firing kickback',
    defaultFrames: 10,
    pivotYRatio: 1.0,
  },
  {
    id: 'throw-toss',
    category: 'magic',
    label: 'Wind-Up & Throw',
    subtitle: 'Deep back-swing twist, whip release pitch & follow-through balance',
    defaultFrames: 10,
    pivotYRatio: 1.0,
  },

  // Damage & Status
  {
    id: 'hit-recoil',
    category: 'damage',
    label: 'Shock Stagger',
    subtitle: 'Impact white flash, damped spring knockback & stagger settle',
    defaultFrames: 8,
    pivotYRatio: 1.0,
  },
  {
    id: 'knockout-fall',
    category: 'damage',
    label: 'Knockout / Defeat',
    subtitle: 'Hit-stop flash, backward tumble collapse, ground thud & bounce',
    defaultFrames: 14,
    pivotYRatio: 0.5,
  },
  {
    id: 'dizzy-stun',
    category: 'damage',
    label: 'Dizzy / Stun Wobble',
    subtitle: 'Woosy off-balance figure-8 sway with rubbery head tilt',
    defaultFrames: 12,
    pivotYRatio: 1.0,
  },

  // Emote & Expression
  {
    id: 'victory-hop',
    category: 'emote',
    label: 'Victory Cheer',
    subtitle: 'Anticipation dip, snappy double bounce & celebratory tilt',
    defaultFrames: 12,
    pivotYRatio: 1.0,
  },
  {
    id: 'rubber-dance',
    category: 'emote',
    label: 'Rubberhose Groove',
    subtitle: '1930s two-beat knee squash, floppy sway & steamboat rhythm',
    defaultFrames: 12,
    pivotYRatio: 1.0,
  },
  {
    id: 'talk-emote',
    category: 'emote',
    label: 'Expressive Dialogue',
    subtitle: 'Conversational cadence, emphatic nod hops & storytelling tilt',
    defaultFrames: 10,
    pivotYRatio: 1.0,
  },
  {
    id: 'laugh-shrug',
    category: 'emote',
    label: 'Laugh / Taunt Shake',
    subtitle: 'Rhythmic shoulder-chuckle bounce with cheeky backward lean',
    defaultFrames: 10,
    pivotYRatio: 1.0,
  },

  // Utility & Camera FX
  {
    id: 'turntable-spin',
    category: 'utility',
    label: '360° Turntable',
    subtitle: 'Foreshortened spin turn with subtle kinetic lift',
    defaultFrames: 12,
    pivotYRatio: 0.5,
  },
  {
    id: 'interact-pickup',
    category: 'utility',
    label: 'Interact / Pick Up',
    subtitle: 'Quick bend-down crouch, grab pause & proud item hoist',
    defaultFrames: 12,
    pivotYRatio: 1.0,
  },
  {
    id: 'spawn-warp',
    category: 'utility',
    label: 'Teleport / Warp Beam',
    subtitle: 'Vertical beam stretch-out, flash pop & snappy floor landing',
    defaultFrames: 12,
    pivotYRatio: 1.0,
  },
];

export interface MotionPose {
  frameIndex: number;
  phaseLabel: string;
  txRatio: number; // relative to sprite width
  tyRatio: number; // relative to sprite height (negative = up)
  sx: number;
  sy: number;
  rotationDeg: number;
  skewXDeg: number;
  flashAmount: number; // 0..1 white impact overlay
  smearDeltaXRatio: number;
  smearDeltaYRatio: number;
  shadowScaleX: number;
  shadowAlpha: number;
  hold: number;
  pivotYRatio: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function applyMotionEasing(t: number, easing: MotionEasing): number {
  const x = clamp(t, 0, 1);
  if (easing === 'linear') return x;
  if (easing === 'smooth') {
    // Classic slow-in / slow-out cubic ease
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }
  if (easing === 'snappy') {
    // Fast acceleration with smooth settle
    return 1 - Math.pow(1 - x, 3.2);
  }
  // Elastic overshoot curve normalized cleanly [0..1]
  if (x === 0 || x === 1) return x;
  const c4 = (2 * Math.PI) / 3;
  return x < 0.5
    ? -(Math.pow(2, 20 * x - 10) * Math.sin((20 * x - 11.125) * c4)) / 2
    : (Math.pow(2, -20 * x + 10) * Math.sin((20 * x - 11.125) * c4)) / 2 + 1;
}

/**
 * Computes squash-and-stretch scale factors that preserve visual area (sx * sy ≈ 1)
 * scaled by `squashFactor` (0 = rigid, 1 = full cartoon volume preservation).
 */
export function computeVolumePreservingScale(
  targetSy: number,
  squashFactor = 1
): { sx: number; sy: number } {
  const factor = clamp(squashFactor, 0, 1.5);
  const sy = clamp(1 + (targetSy - 1) * factor, 0.55, 1.65);
  // Inverse volume rule: area stays near 1.0 when factor ~ 1
  const sx = factor <= 0.01 ? 1 : clamp(Math.pow(1 / sy, 0.85 + 0.15 * clamp(factor, 0, 1)), 0.55, 1.65);
  return { sx, sy };
}

function segmentSample(t: number, start: number, end: number): number {
  if (end <= start) return 1;
  return clamp((t - start) / (end - start), 0, 1);
}

/**
 * Evaluates a Pixar-inspired pose using Anticipation, Action, Arcs,
 * Squash & Stretch, Follow-Through Tilt, and Beats (hold multipliers).
 */
export function evaluateMotionPose(
  frameIndex: number,
  totalFrames: number,
  config: Pick<
    MotionSynthesisConfig,
    'preset' | 'intensity' | 'squashStretch' | 'secondaryTilt' | 'easing' | 'smearFrames' | 'styleId'
  >
): MotionPose {
  const count = Math.max(2, totalFrames);
  const t = (frameIndex % count) / count;
  const amp = clamp(config.intensity, 0.2, 2.0);
  const tiltAmp = clamp(config.secondaryTilt, 0, 1.5);
  const squashAmp = clamp(config.squashStretch, 0, 1.5);
  const tau = t * Math.PI * 2;

  let phaseLabel = 'Loop';
  let txRatio = 0;
  let tyRatio = 0;
  let targetSy = 1;
  let rotationDeg = 0;
  let skewXDeg = 0;
  let flashAmount = 0;
  let smearDeltaXRatio = 0;
  let smearDeltaYRatio = 0;
  let hold = 1;
  let pivotYRatio = 1.0;

  switch (config.preset) {
    case 'idle-breathe': {
      pivotYRatio = 1.0;
      // Sine wave biased slightly with eased breath curve
      const breath = Math.sin(tau);
      const secondary = Math.sin(tau - 0.65); // Delayed follow-through!
      targetSy = 1 + 0.075 * amp * breath;
      txRatio = 0.025 * amp * Math.sin(tau * 0.5);
      rotationDeg = 2.8 * amp * tiltAmp * secondary;
      skewXDeg = 2.0 * amp * tiltAmp * Math.cos(tau - 0.4);
      if (breath > 0.7) {
        phaseLabel = 'Inhale Hold';
        hold = 1.5;
      } else if (breath < -0.7) {
        phaseLabel = 'Settle';
        hold = 1.5;
      } else {
        phaseLabel = breath >= 0 ? 'Breathe In' : 'Exhale';
      }
      break;
    }

    case 'jump-bounce': {
      pivotYRatio = 1.0;
      // Beats:
      // 0.00 - 0.18: Anticipation crouch
      // 0.18 - 0.50: Launch upward with stretch & smear
      // 0.50 - 0.80: Apex hang + downward acceleration
      // 0.80 - 1.00: Heavy impact squash & elastic settle
      if (t < 0.18) {
        const u = applyMotionEasing(segmentSample(t, 0, 0.18), config.easing);
        targetSy = lerp(1.0, 1 - 0.24 * amp, u);
        rotationDeg = lerp(0, -4 * amp * tiltAmp, u);
        skewXDeg = lerp(0, -5 * amp * tiltAmp, u);
        phaseLabel = 'Anticipation';
        if (u > 0.75) hold = 1.5;
      } else if (t < 0.5) {
        const u = applyMotionEasing(segmentSample(t, 0.18, 0.5), 'snappy');
        // Parabolic launch into apex
        tyRatio = -0.34 * amp * Math.sin((u * Math.PI) / 2);
        // Stretch hard right after takeoff, normalize near apex
        targetSy = lerp(1 + 0.28 * amp, 1.02, u);
        rotationDeg = lerp(-4 * amp * tiltAmp, 3.5 * amp * tiltAmp, u);
        skewXDeg = lerp(6 * amp * tiltAmp, 0, u);
        if (config.smearFrames && u < 0.45) {
          smearDeltaYRatio = 0.12 * amp;
        }
        phaseLabel = u > 0.78 ? 'Apex Hang' : 'Launch';
        if (u > 0.82) hold = 1.5;
      } else if (t < 0.82) {
        const u = applyMotionEasing(segmentSample(t, 0.5, 0.82), 'smooth');
        tyRatio = -0.34 * amp * Math.cos((u * Math.PI) / 2);
        // Accelerate into vertical stretch on drop
        targetSy = lerp(1.0, 1 + 0.24 * amp, u * u);
        rotationDeg = lerp(3.5 * amp * tiltAmp, -2 * amp * tiltAmp, u);
        if (config.smearFrames && u > 0.5) {
          smearDeltaYRatio = -0.11 * amp;
        }
        phaseLabel = u < 0.25 ? 'Apex Hang' : 'Descent';
      } else {
        const u = segmentSample(t, 0.82, 1.0);
        // Impact squash then rebound to 1.0
        const impactCurve = Math.sin(u * Math.PI);
        targetSy = 1 - 0.28 * amp * impactCurve;
        rotationDeg = 4 * amp * tiltAmp * Math.sin(u * Math.PI * 2);
        phaseLabel = u < 0.45 ? 'Impact Squash' : 'Rebound';
        if (u < 0.4) hold = 1.5;
      }
      break;
    }

    case 'attack-lunge': {
      pivotYRatio = 1.0;
      if (t < 0.28) {
        // Pull back coiled
        const u = applyMotionEasing(segmentSample(t, 0, 0.28), 'smooth');
        txRatio = lerp(0, -0.18 * amp, u);
        targetSy = lerp(1, 1 - 0.16 * amp, u);
        rotationDeg = lerp(0, -10 * amp * tiltAmp, u);
        skewXDeg = lerp(0, -10 * amp * tiltAmp, u);
        phaseLabel = 'Coil Back';
        if (u > 0.75) hold = 1.5;
      } else if (t < 0.48) {
        // Explosive strike lunge + smear
        const u = applyMotionEasing(segmentSample(t, 0.28, 0.48), 'snappy');
        txRatio = lerp(-0.18 * amp, 0.28 * amp, u);
        tyRatio = -0.06 * amp * Math.sin(u * Math.PI);
        targetSy = lerp(0.88, 1 + 0.12 * amp, Math.sin(u * Math.PI));
        rotationDeg = lerp(-10 * amp * tiltAmp, 12 * amp * tiltAmp, u);
        skewXDeg = lerp(-10 * amp * tiltAmp, 16 * amp * tiltAmp, u);
        if (u > 0.65) {
          flashAmount = 0.65;
        }
        if (config.smearFrames) {
          smearDeltaXRatio = -0.16 * amp;
        }
        phaseLabel = 'Strike!';
      } else if (t < 0.66) {
        // Hold peak strike & impact recoil
        const u = segmentSample(t, 0.48, 0.66);
        txRatio = lerp(0.28 * amp, 0.22 * amp, u);
        targetSy = lerp(0.92, 1.03, u);
        rotationDeg = lerp(12 * amp * tiltAmp, 6 * amp * tiltAmp, u);
        skewXDeg = lerp(14 * amp * tiltAmp, 3 * amp * tiltAmp, u);
        flashAmount = u < 0.35 ? 0.35 : 0;
        hold = u < 0.5 ? 2 : 1;
        phaseLabel = 'Follow-Through';
      } else {
        // Elastic return to guard stance
        const u = applyMotionEasing(segmentSample(t, 0.66, 1.0), 'elastic');
        txRatio = lerp(0.22 * amp, 0, u);
        targetSy = lerp(1.03, 1.0, u);
        rotationDeg = lerp(6 * amp * tiltAmp, 0, u);
        skewXDeg = lerp(3 * amp * tiltAmp, 0, u);
        phaseLabel = 'Recover';
      }
      break;
    }

    case 'walk-hop': {
      pivotYRatio = 1.0;
      // 2 bounces per cycle
      const stepWave = Math.abs(Math.sin(tau));
      const stride = Math.sin(tau);
      tyRatio = -0.14 * amp * stepWave;
      targetSy = 1 + 0.14 * amp * (stepWave - 0.35);
      txRatio = 0.05 * amp * stride;
      rotationDeg = 7 * amp * tiltAmp * Math.cos(tau);
      skewXDeg = 5 * amp * tiltAmp * stride;
      if (config.smearFrames && stepWave < 0.25) {
        smearDeltaXRatio = -0.06 * amp * Math.sign(Math.cos(tau) || 1);
      }
      phaseLabel = stepWave < 0.22 ? 'Contact' : stepWave > 0.85 ? 'Passing Arc' : 'Stride';
      break;
    }

    case 'hit-recoil': {
      pivotYRatio = 1.0;
      if (t < 0.15) {
        // Frame 1 impact flash & compression
        flashAmount = 0.9;
        txRatio = -0.16 * amp;
        targetSy = 1 - 0.2 * amp;
        rotationDeg = -14 * amp * tiltAmp;
        skewXDeg = -12 * amp * tiltAmp;
        hold = 1.5;
        phaseLabel = 'Impact Hit!';
      } else {
        const u = segmentSample(t, 0.15, 1.0);
        // Damped spring oscillation back to rest
        const decay = Math.exp(-4.2 * u);
        const osc = Math.cos(u * Math.PI * 3.5);
        txRatio = -0.16 * amp * decay * osc;
        tyRatio = -0.08 * amp * Math.sin(Math.min(1, u * 2) * Math.PI) * (1 - u);
        targetSy = 1 + 0.15 * amp * decay * Math.sin(u * Math.PI * 3);
        rotationDeg = -14 * amp * tiltAmp * decay * osc;
        skewXDeg = -10 * amp * tiltAmp * decay * osc;
        flashAmount = u < 0.14 ? 0.35 : 0;
        phaseLabel = u < 0.5 ? 'Recoil' : 'Recover';
      }
      break;
    }

    case 'float-hover': {
      pivotYRatio = 0.5;
      // Smooth figure-8 Lissajous hover
      txRatio = 0.08 * amp * Math.sin(tau);
      tyRatio = -0.14 * amp * (0.5 + 0.5 * Math.sin(tau * 2 - Math.PI / 2));
      targetSy = 1 + 0.05 * amp * Math.sin(tau * 2);
      rotationDeg = 5.5 * amp * tiltAmp * Math.cos(tau);
      skewXDeg = 2.5 * amp * tiltAmp * Math.cos(tau);
      phaseLabel = tyRatio < -0.1 * amp ? 'Hover Peak' : 'Drift';
      break;
    }

    case 'turntable-spin': {
      pivotYRatio = 0.5;
      const cosA = Math.cos(tau);
      // Avoid 0-width collapse by clamping magnitude smoothly
      const minWidthScale = 0.14;
      const signedWidthScale =
        (cosA >= 0 ? 1 : -1) * Math.max(minWidthScale, Math.abs(cosA));
      const hop = Math.abs(Math.sin(tau * 2)) * -0.08 * amp;
      const shadowScaleX = clamp(0.65 + 0.25 * Math.abs(cosA), 0.35, 1.0);
      return {
        frameIndex,
        phaseLabel: Math.abs(cosA) < 0.32 ? 'Edge Profile' : cosA >= 0 ? 'Front' : 'Back Flip',
        txRatio: 0,
        tyRatio: hop,
        sx: signedWidthScale,
        sy: 1 + 0.04 * amp * Math.abs(Math.sin(tau)),
        rotationDeg: 3.5 * amp * tiltAmp * Math.sin(tau),
        skewXDeg: 0,
        flashAmount: 0,
        smearDeltaXRatio: 0,
        smearDeltaYRatio: 0,
        shadowScaleX,
        shadowAlpha: 0.32,
        hold: Math.abs(cosA) > 0.92 ? 1.5 : 1,
        pivotYRatio,
      };
    }

    case 'victory-hop': {
      pivotYRatio = 1.0;
      if (t < 0.16) {
        const u = applyMotionEasing(segmentSample(t, 0, 0.16), 'smooth');
        targetSy = lerp(1.0, 1 - 0.18 * amp, u);
        phaseLabel = 'Dip';
      } else {
        const hopPhase = segmentSample(t, 0.16, 1.0);
        const hopNum = hopPhase < 0.5 ? 0 : 1;
        const localU = hopNum === 0 ? hopPhase * 2 : (hopPhase - 0.5) * 2;
        const arc = Math.sin(localU * Math.PI);
        tyRatio = -(hopNum === 0 ? 0.24 : 0.18) * amp * arc;
        targetSy = 1 + (arc > 0.5 ? 0.16 : -0.14) * amp * (arc > 0.5 ? arc : 1 - arc);
        rotationDeg = (hopNum === 0 ? 7 : -7) * amp * tiltAmp * arc;
        skewXDeg = (hopNum === 0 ? 4 : -4) * amp * tiltAmp * arc;
        if (config.smearFrames && arc > 0.7) {
          smearDeltaYRatio = 0.08 * amp;
        }
        phaseLabel = hopNum === 0 ? 'Cheer Hop 1' : 'Cheer Hop 2';
        if (arc > 0.85) hold = 1.5;
      }
      break;
    }

    case 'dash-afterimage': {
      pivotYRatio = 1.0;
      if (t < 0.22) {
        const u = applyMotionEasing(segmentSample(t, 0, 0.22), 'smooth');
        txRatio = lerp(0, -0.14 * amp, u);
        targetSy = lerp(1, 1 - 0.22 * amp, u);
        rotationDeg = lerp(0, -12 * amp * tiltAmp, u);
        skewXDeg = lerp(0, -14 * amp * tiltAmp, u);
        phaseLabel = 'Boost Coil';
        if (u > 0.7) hold = 1.5;
      } else if (t < 0.56) {
        const u = applyMotionEasing(segmentSample(t, 0.22, 0.56), 'snappy');
        txRatio = lerp(-0.14 * amp, 0.38 * amp, u);
        tyRatio = -0.05 * amp * Math.sin(u * Math.PI);
        targetSy = lerp(0.84, 0.92, u);
        rotationDeg = 14 * amp * tiltAmp;
        skewXDeg = 20 * amp * tiltAmp * (1 - u * 0.3);
        if (config.smearFrames) {
          smearDeltaXRatio = -0.22 * amp;
        }
        flashAmount = u > 0.45 && u < 0.65 ? 0.3 : 0;
        phaseLabel = 'Mach Dash';
      } else if (t < 0.76) {
        const u = segmentSample(t, 0.56, 0.76);
        txRatio = lerp(0.38 * amp, 0.26 * amp, u);
        targetSy = lerp(0.86, 1.06, u);
        rotationDeg = lerp(14 * amp * tiltAmp, -6 * amp * tiltAmp, u);
        skewXDeg = lerp(14 * amp * tiltAmp, -8 * amp * tiltAmp, u);
        phaseLabel = 'Skid Brake';
        if (u < 0.4) hold = 1.5;
      } else {
        const u = applyMotionEasing(segmentSample(t, 0.76, 1.0), 'elastic');
        txRatio = lerp(0.26 * amp, 0, u);
        targetSy = lerp(1.06, 1.0, u);
        rotationDeg = lerp(-6 * amp * tiltAmp, 0, u);
        skewXDeg = lerp(-8 * amp * tiltAmp, 0, u);
        phaseLabel = 'Snap Guard';
      }
      break;
    }

    case 'squash-slam': {
      pivotYRatio = 1.0;
      if (t < 0.24) {
        const u = applyMotionEasing(segmentSample(t, 0, 0.24), 'snappy');
        tyRatio = -0.36 * amp * Math.sin((u * Math.PI) / 2);
        targetSy = lerp(1.0, 1 + 0.22 * amp, 1 - u);
        rotationDeg = -6 * amp * tiltAmp * u;
        phaseLabel = 'Vault Up';
      } else if (t < 0.42) {
        const u = segmentSample(t, 0.24, 0.42);
        tyRatio = -0.36 * amp;
        targetSy = 1.04;
        rotationDeg = -6 * amp * tiltAmp;
        hold = 1.8;
        phaseLabel = 'Apex Hang';
      } else if (t < 0.58) {
        const u = segmentSample(t, 0.42, 0.58);
        tyRatio = -0.36 * amp * (1 - u * u);
        targetSy = 1 + 0.34 * amp * u;
        rotationDeg = 8 * amp * tiltAmp * u;
        if (config.smearFrames) {
          smearDeltaYRatio = -0.18 * amp;
        }
        phaseLabel = 'Meteor Drop';
      } else if (t < 0.78) {
        const u = segmentSample(t, 0.58, 0.78);
        targetSy = 1 - 0.38 * amp * Math.sin(u * Math.PI);
        flashAmount = u < 0.28 ? 0.8 : 0;
        hold = u < 0.35 ? 2.0 : 1;
        phaseLabel = 'Crater Slam!';
      } else {
        const u = applyMotionEasing(segmentSample(t, 0.78, 1.0), 'elastic');
        tyRatio = -0.08 * amp * Math.sin(u * Math.PI);
        targetSy = lerp(0.9, 1.0, u);
        phaseLabel = 'Rebound';
      }
      break;
    }

    case 'rubber-dance': {
      pivotYRatio = 1.0;
      const beat2 = Math.abs(Math.sin(tau));
      const sway = Math.sin(tau);
      tyRatio = -0.11 * amp * beat2;
      targetSy = 1 - 0.22 * amp * (1 - beat2) + 0.12 * amp * beat2;
      txRatio = 0.09 * amp * sway;
      rotationDeg = 12 * amp * tiltAmp * sway;
      skewXDeg = 11 * amp * tiltAmp * Math.cos(tau);
      phaseLabel = beat2 < 0.28 ? 'Deep Squash' : sway >= 0 ? 'Swing Right' : 'Swing Left';
      break;
    }

    case 'combo-flurry': {
      pivotYRatio = 1.0;
      if (t < 0.28) {
        const u = applyMotionEasing(segmentSample(t, 0, 0.28), 'snappy');
        txRatio = 0.16 * amp * Math.sin(u * Math.PI);
        targetSy = 1 - 0.1 * amp * Math.sin(u * Math.PI);
        rotationDeg = 8 * amp * tiltAmp * Math.sin(u * Math.PI);
        skewXDeg = 10 * amp * tiltAmp * Math.sin(u * Math.PI);
        flashAmount = u > 0.45 && u < 0.7 ? 0.5 : 0;
        if (config.smearFrames && u > 0.3 && u < 0.7) smearDeltaXRatio = -0.1 * amp;
        phaseLabel = 'Hit 1 · Jab';
        if (u > 0.5 && u < 0.75) hold = 1.5;
      } else if (t < 0.58) {
        const u = applyMotionEasing(segmentSample(t, 0.28, 0.58), 'snappy');
        txRatio = 0.22 * amp * Math.sin(u * Math.PI);
        tyRatio = -0.06 * amp * Math.sin(u * Math.PI);
        targetSy = 1 + 0.12 * amp * Math.sin(u * Math.PI);
        rotationDeg = -10 * amp * tiltAmp * Math.sin(u * Math.PI);
        skewXDeg = -12 * amp * tiltAmp * Math.sin(u * Math.PI);
        flashAmount = u > 0.45 && u < 0.72 ? 0.6 : 0;
        if (config.smearFrames && u > 0.3 && u < 0.75) smearDeltaXRatio = -0.14 * amp;
        phaseLabel = 'Hit 2 · Cross';
        if (u > 0.5 && u < 0.75) hold = 1.5;
      } else {
        const u = applyMotionEasing(segmentSample(t, 0.58, 1.0), 'snappy');
        const arc = Math.sin(u * Math.PI);
        txRatio = 0.26 * amp * arc;
        tyRatio = -0.24 * amp * arc;
        targetSy = 1 + 0.2 * amp * arc;
        rotationDeg = 14 * amp * tiltAmp * arc;
        skewXDeg = 14 * amp * tiltAmp * arc;
        flashAmount = u > 0.35 && u < 0.58 ? 0.85 : 0;
        if (config.smearFrames && u > 0.2 && u < 0.65) smearDeltaYRatio = 0.12 * amp;
        phaseLabel = u < 0.62 ? 'Hit 3 · Finisher!' : 'Land';
        if (u > 0.42 && u < 0.62) hold = 2.0;
      }
      break;
    }

    case 'crouch-stealth': {
      pivotYRatio = 1.0;
      const sneak = Math.sin(tau);
      const step = Math.abs(Math.sin(tau));
      targetSy = 0.78 + 0.05 * amp * step;
      txRatio = 0.08 * amp * sneak;
      tyRatio = -0.03 * amp * step;
      rotationDeg = 6 * amp * tiltAmp + 3 * amp * tiltAmp * Math.cos(tau);
      skewXDeg = 8 * amp * tiltAmp * sneak;
      phaseLabel = step < 0.25 ? 'Low Stalk' : 'Tiptoe';
      if (step < 0.2) hold = 1.5;
      break;
    }

    case 'look-around': {
      pivotYRatio = 1.0;
      if (t < 0.35) {
        const u = applyMotionEasing(segmentSample(t, 0, 0.35), 'smooth');
        txRatio = lerp(0, -0.06 * amp, u);
        rotationDeg = lerp(0, -8 * amp * tiltAmp, u);
        skewXDeg = lerp(0, -7 * amp * tiltAmp, u);
        targetSy = 1 + 0.04 * Math.sin(u * Math.PI);
        phaseLabel = 'Glance Left';
        if (u > 0.75) hold = 1.5;
      } else if (t < 0.7) {
        const u = applyMotionEasing(segmentSample(t, 0.35, 0.7), 'smooth');
        txRatio = lerp(-0.06 * amp, 0.06 * amp, u);
        rotationDeg = lerp(-8 * amp * tiltAmp, 8 * amp * tiltAmp, u);
        skewXDeg = lerp(-7 * amp * tiltAmp, 7 * amp * tiltAmp, u);
        targetSy = 1 + 0.05 * Math.sin(u * Math.PI);
        phaseLabel = 'Glance Right';
        if (u > 0.75) hold = 1.5;
      } else {
        const u = applyMotionEasing(segmentSample(t, 0.7, 1.0), 'smooth');
        txRatio = lerp(0.06 * amp, 0, u);
        rotationDeg = lerp(8 * amp * tiltAmp, 0, u);
        skewXDeg = lerp(7 * amp * tiltAmp, 0, u);
        phaseLabel = 'Center Watch';
      }
      break;
    }

    case 'sit-rest': {
      pivotYRatio = 1.0;
      const slowBreath = Math.sin(tau);
      targetSy = 0.8 + 0.045 * amp * slowBreath;
      rotationDeg = -2.5 * amp * tiltAmp + 2.2 * amp * tiltAmp * Math.sin(tau - 0.5);
      skewXDeg = -3 * amp * tiltAmp;
      phaseLabel = slowBreath > 0.65 ? 'Sigh Hold' : slowBreath > 0 ? 'Breathe' : 'Relax';
      if (Math.abs(slowBreath) > 0.85) hold = 1.5;
      break;
    }

    case 'run-sprint': {
      pivotYRatio = 1.0;
      const strideWave = Math.abs(Math.sin(tau));
      const drive = Math.sin(tau);
      tyRatio = -0.18 * amp * strideWave;
      txRatio = 0.1 * amp * drive;
      targetSy = 1 - 0.12 * amp + 0.16 * amp * strideWave;
      rotationDeg = 13 * amp * tiltAmp + 5 * amp * tiltAmp * Math.cos(tau);
      skewXDeg = 14 * amp * tiltAmp + 6 * amp * tiltAmp * drive;
      if (config.smearFrames) {
        smearDeltaXRatio = -0.14 * amp;
      }
      phaseLabel = strideWave < 0.2 ? 'Push-Off' : 'Full Stride';
      break;
    }

    case 'climb-scramble': {
      pivotYRatio = 0.5;
      const reach = Math.sin(tau);
      const pull = Math.abs(Math.cos(tau));
      txRatio = 0.07 * amp * reach;
      tyRatio = -0.14 * amp * pull;
      targetSy = 1 + 0.14 * amp * Math.sin(tau * 2);
      rotationDeg = 9 * amp * tiltAmp * reach;
      skewXDeg = 5 * amp * tiltAmp * reach;
      phaseLabel = reach >= 0 ? 'Right Rung' : 'Left Rung';
      break;
    }

    case 'swim-glide': {
      pivotYRatio = 0.5;
      const stroke = Math.sin(tau);
      const bob = Math.sin(tau * 2);
      txRatio = 0.12 * amp * stroke;
      tyRatio = -0.09 * amp * (0.4 + 0.6 * bob);
      targetSy = 0.94 + 0.09 * amp * Math.cos(tau);
      rotationDeg = 18 * amp * tiltAmp + 8 * amp * tiltAmp * Math.cos(tau);
      skewXDeg = 10 * amp * tiltAmp * Math.sin(tau);
      if (config.smearFrames && stroke > 0.55) smearDeltaXRatio = -0.09 * amp;
      phaseLabel = stroke > 0 ? 'Pull Stroke' : 'Kick Glide';
      break;
    }

    case 'double-flip': {
      pivotYRatio = 0.5;
      if (t < 0.15) {
        const u = applyMotionEasing(segmentSample(t, 0, 0.15), 'smooth');
        targetSy = lerp(1, 1 - 0.22 * amp, u);
        phaseLabel = 'Tuck Prep';
      } else if (t < 0.85) {
        const u = segmentSample(t, 0.15, 0.85);
        tyRatio = -0.36 * amp * Math.sin(u * Math.PI);
        targetSy = 0.88 + 0.12 * Math.cos(u * Math.PI);
        rotationDeg = u * 360;
        if (config.smearFrames && u > 0.2 && u < 0.8) {
          smearDeltaYRatio = 0.1 * amp;
        }
        phaseLabel = u < 0.5 ? 'Flip Rise' : 'Flip Drop';
      } else {
        const u = segmentSample(t, 0.85, 1.0);
        targetSy = 1 - 0.24 * amp * Math.sin(u * Math.PI);
        rotationDeg = 0;
        phaseLabel = 'Hero Land';
        if (u < 0.45) hold = 1.5;
      }
      break;
    }

    case 'wall-kick': {
      pivotYRatio = 1.0;
      if (t < 0.3) {
        const u = segmentSample(t, 0, 0.3);
        txRatio = -0.18 * amp;
        tyRatio = lerp(-0.18 * amp, -0.06 * amp, u);
        rotationDeg = 12 * amp * tiltAmp;
        targetSy = 0.92;
        phaseLabel = 'Wall Slide';
      } else if (t < 0.46) {
        const u = segmentSample(t, 0.3, 0.46);
        txRatio = -0.2 * amp;
        tyRatio = -0.06 * amp;
        targetSy = lerp(0.92, 0.78, u);
        rotationDeg = 16 * amp * tiltAmp;
        phaseLabel = 'Wall Coil';
        if (u > 0.7) hold = 1.5;
      } else {
        const u = applyMotionEasing(segmentSample(t, 0.46, 1.0), 'snappy');
        txRatio = lerp(-0.2 * amp, 0.24 * amp, Math.sin((u * Math.PI) / 2));
        tyRatio = -0.3 * amp * Math.sin(u * Math.PI);
        targetSy = 1 + 0.22 * amp * Math.sin(u * Math.PI);
        rotationDeg = lerp(16 * amp * tiltAmp, -12 * amp * tiltAmp, u);
        if (config.smearFrames && u < 0.5) smearDeltaXRatio = -0.14 * amp;
        phaseLabel = u < 0.6 ? 'Wall Kick!' : 'Land';
      }
      break;
    }

    case 'glide-parachute': {
      pivotYRatio = 0.5;
      const sway = Math.sin(tau);
      txRatio = 0.14 * amp * sway;
      tyRatio = -0.18 * amp + 0.06 * amp * Math.cos(tau * 2);
      targetSy = 1.04 + 0.04 * amp * Math.sin(tau * 2);
      rotationDeg = -11 * amp * tiltAmp * sway;
      skewXDeg = -5 * amp * tiltAmp * sway;
      phaseLabel = sway >= 0 ? 'Drift Right' : 'Drift Left';
      break;
    }

    case 'block-parry': {
      pivotYRatio = 1.0;
      if (t < 0.32) {
        const u = applyMotionEasing(segmentSample(t, 0, 0.32), 'smooth');
        txRatio = lerp(0, -0.08 * amp, u);
        targetSy = lerp(1, 0.9, u);
        rotationDeg = -7 * amp * tiltAmp * u;
        skewXDeg = -9 * amp * tiltAmp * u;
        phaseLabel = 'Shield Up';
      } else if (t < 0.55) {
        const u = segmentSample(t, 0.32, 0.55);
        txRatio = lerp(-0.12 * amp, 0.04 * amp, u);
        targetSy = 0.86;
        rotationDeg = 6 * amp * tiltAmp;
        flashAmount = u < 0.45 ? 0.85 : 0;
        hold = u < 0.5 ? 2.0 : 1;
        phaseLabel = 'Parry Deflect!';
      } else {
        const u = applyMotionEasing(segmentSample(t, 0.55, 1.0), 'elastic');
        txRatio = lerp(0.04 * amp, 0, u);
        targetSy = lerp(0.92, 1.0, u);
        rotationDeg = lerp(6 * amp * tiltAmp, 0, u);
        phaseLabel = 'Counter Ready';
      }
      break;
    }

    case 'dodge-roll': {
      pivotYRatio = 0.5;
      if (t < 0.2) {
        const u = segmentSample(t, 0, 0.2);
        targetSy = lerp(1, 0.78, u);
        txRatio = -0.1 * amp * u;
        phaseLabel = 'Duck Tuck';
      } else if (t < 0.78) {
        const u = applyMotionEasing(segmentSample(t, 0.2, 0.78), 'snappy');
        txRatio = lerp(-0.1 * amp, 0.26 * amp, u);
        tyRatio = -0.08 * amp * Math.sin(u * Math.PI);
        targetSy = 0.82;
        rotationDeg = u * 360;
        if (config.smearFrames) smearDeltaXRatio = -0.16 * amp;
        phaseLabel = 'Tumble Roll';
      } else {
        const u = applyMotionEasing(segmentSample(t, 0.78, 1.0), 'elastic');
        txRatio = lerp(0.26 * amp, 0, u);
        targetSy = lerp(0.84, 1.0, u);
        rotationDeg = 0;
        phaseLabel = 'Pop Up';
      }
      break;
    }

    case 'charge-powerup': {
      pivotYRatio = 1.0;
      if (t < 0.65) {
        const u = segmentSample(t, 0, 0.65);
        const tremor = Math.sin(frameIndex * 2.9) * (0.025 + 0.04 * u) * amp;
        txRatio = tremor;
        targetSy = lerp(0.92, 0.84, u) + Math.sin(frameIndex * 3.5) * 0.04;
        rotationDeg = Math.sin(frameIndex * 2.4) * 4 * amp * tiltAmp;
        flashAmount = u > 0.45 && frameIndex % 2 === 0 ? 0.35 : 0;
        phaseLabel = 'Power Gather';
      } else if (t < 0.82) {
        const u = segmentSample(t, 0.65, 0.82);
        targetSy = 1 + 0.22 * amp * Math.sin(u * Math.PI);
        tyRatio = -0.08 * amp * Math.sin(u * Math.PI);
        flashAmount = 0.85;
        hold = 1.8;
        phaseLabel = 'Aura Burst!';
      } else {
        const u = applyMotionEasing(segmentSample(t, 0.82, 1.0), 'smooth');
        targetSy = lerp(1.08, 1.0, u);
        phaseLabel = 'Charged';
      }
      break;
    }

    case 'cast-spell': {
      pivotYRatio = 1.0;
      if (t < 0.35) {
        const u = applyMotionEasing(segmentSample(t, 0, 0.35), 'smooth');
        tyRatio = -0.1 * amp * u;
        txRatio = -0.08 * amp * u;
        targetSy = lerp(1, 0.9, u);
        rotationDeg = -11 * amp * tiltAmp * u;
        phaseLabel = 'Channel Mana';
      } else if (t < 0.58) {
        const u = applyMotionEasing(segmentSample(t, 0.35, 0.58), 'snappy');
        txRatio = lerp(-0.08 * amp, 0.22 * amp, u);
        tyRatio = -0.12 * amp * (1 - u * 0.5);
        targetSy = 1 + 0.14 * amp;
        rotationDeg = lerp(-11 * amp * tiltAmp, 12 * amp * tiltAmp, u);
        skewXDeg = 14 * amp * tiltAmp;
        flashAmount = u > 0.4 ? 0.75 : 0.25;
        if (config.smearFrames) smearDeltaXRatio = -0.14 * amp;
        hold = u > 0.5 ? 1.5 : 1;
        phaseLabel = 'Cast Release!';
      } else {
        const u = applyMotionEasing(segmentSample(t, 0.58, 1.0), 'smooth');
        txRatio = lerp(0.22 * amp, 0, u);
        tyRatio = lerp(-0.06 * amp, 0, u);
        targetSy = lerp(1.05, 1.0, u);
        rotationDeg = lerp(12 * amp * tiltAmp, 0, u);
        phaseLabel = 'Robe Settle';
      }
      break;
    }

    case 'bow-shoot': {
      pivotYRatio = 1.0;
      if (t < 0.45) {
        const u = applyMotionEasing(segmentSample(t, 0, 0.45), 'smooth');
        txRatio = lerp(0, -0.12 * amp, u);
        targetSy = lerp(1, 0.94, u);
        rotationDeg = -9 * amp * tiltAmp * u;
        skewXDeg = -8 * amp * tiltAmp * u;
        phaseLabel = 'Draw Aim';
        if (u > 0.75) hold = 1.8;
      } else if (t < 0.65) {
        const u = applyMotionEasing(segmentSample(t, 0.45, 0.65), 'snappy');
        txRatio = lerp(-0.12 * amp, -0.18 * amp, u);
        targetSy = 1 + 0.1 * amp * Math.sin(u * Math.PI);
        rotationDeg = -13 * amp * tiltAmp;
        flashAmount = u < 0.5 ? 0.6 : 0;
        phaseLabel = 'Fire Recoil!';
      } else {
        const u = applyMotionEasing(segmentSample(t, 0.65, 1.0), 'elastic');
        txRatio = lerp(-0.18 * amp, 0, u);
        rotationDeg = lerp(-13 * amp * tiltAmp, 0, u);
        skewXDeg = lerp(-8 * amp * tiltAmp, 0, u);
        phaseLabel = 'Lower Aim';
      }
      break;
    }

    case 'throw-toss': {
      pivotYRatio = 1.0;
      if (t < 0.36) {
        const u = applyMotionEasing(segmentSample(t, 0, 0.36), 'smooth');
        txRatio = -0.16 * amp * u;
        rotationDeg = -16 * amp * tiltAmp * u;
        skewXDeg = -14 * amp * tiltAmp * u;
        targetSy = lerp(1, 0.9, u);
        phaseLabel = 'Wind-Up';
        if (u > 0.75) hold = 1.5;
      } else if (t < 0.62) {
        const u = applyMotionEasing(segmentSample(t, 0.36, 0.62), 'snappy');
        txRatio = lerp(-0.16 * amp, 0.24 * amp, u);
        tyRatio = -0.05 * amp * Math.sin(u * Math.PI);
        rotationDeg = lerp(-16 * amp * tiltAmp, 18 * amp * tiltAmp, u);
        skewXDeg = 18 * amp * tiltAmp;
        if (config.smearFrames) smearDeltaXRatio = -0.16 * amp;
        phaseLabel = 'Whip Pitch!';
      } else {
        const u = applyMotionEasing(segmentSample(t, 0.62, 1.0), 'elastic');
        txRatio = lerp(0.24 * amp, 0, u);
        rotationDeg = lerp(18 * amp * tiltAmp, 0, u);
        skewXDeg = lerp(18 * amp * tiltAmp, 0, u);
        phaseLabel = 'Recover';
      }
      break;
    }

    case 'knockout-fall': {
      pivotYRatio = 0.5;
      if (t < 0.16) {
        flashAmount = 0.95;
        txRatio = -0.12 * amp;
        rotationDeg = -16 * amp * tiltAmp;
        hold = 1.8;
        phaseLabel = 'Fatal Hit!';
      } else if (t < 0.64) {
        const u = applyMotionEasing(segmentSample(t, 0.16, 0.64), 'snappy');
        txRatio = lerp(-0.12 * amp, -0.26 * amp, u);
        tyRatio = -0.16 * amp * Math.sin(u * Math.PI) + 0.12 * amp * u * u;
        rotationDeg = lerp(-16 * amp * tiltAmp, -88, u);
        targetSy = 0.94;
        phaseLabel = 'Tumble Back';
      } else {
        const u = segmentSample(t, 0.64, 1.0);
        const bounce = Math.abs(Math.sin(u * Math.PI * 1.5)) * (1 - u);
        txRatio = -0.26 * amp;
        tyRatio = 0.12 * amp - 0.08 * amp * bounce;
        rotationDeg = -90;
        targetSy = 0.85 + 0.1 * bounce;
        phaseLabel = u < 0.35 ? 'Ground Thud' : 'KO Down';
        if (u > 0.7) hold = 2.0;
      }
      break;
    }

    case 'dizzy-stun': {
      pivotYRatio = 1.0;
      const sway = Math.sin(tau);
      const wobble = Math.cos(tau * 2);
      txRatio = 0.1 * amp * sway;
      tyRatio = -0.04 * amp * Math.abs(wobble);
      targetSy = 0.92 + 0.08 * amp * wobble;
      rotationDeg = 15 * amp * tiltAmp * sway;
      skewXDeg = 12 * amp * tiltAmp * Math.cos(tau);
      phaseLabel = sway >= 0 ? 'Sway Right' : 'Sway Left';
      break;
    }

    case 'talk-emote': {
      pivotYRatio = 1.0;
      const beat = Math.abs(Math.sin(tau * 1.5));
      const nod = Math.sin(tau * 3);
      tyRatio = -0.07 * amp * beat;
      targetSy = 1 + 0.1 * amp * (beat - 0.4);
      rotationDeg = 5 * amp * tiltAmp * nod;
      skewXDeg = 4 * amp * tiltAmp * Math.sin(tau);
      phaseLabel = beat > 0.6 ? 'Emphasize' : 'Cadence';
      break;
    }

    case 'laugh-shrug': {
      pivotYRatio = 1.0;
      const chuckle = Math.abs(Math.sin(tau * 2));
      tyRatio = -0.09 * amp * chuckle;
      targetSy = 1 - 0.12 * amp * (1 - chuckle) + 0.1 * amp * chuckle;
      rotationDeg = -9 * amp * tiltAmp + 4 * amp * tiltAmp * Math.sin(tau * 2);
      skewXDeg = -6 * amp * tiltAmp;
      phaseLabel = chuckle > 0.55 ? 'Ha-Ha!' : 'Lean Back';
      break;
    }

    case 'interact-pickup': {
      pivotYRatio = 1.0;
      if (t < 0.32) {
        const u = applyMotionEasing(segmentSample(t, 0, 0.32), 'smooth');
        targetSy = lerp(1, 0.72, u);
        rotationDeg = 8 * amp * tiltAmp * u;
        phaseLabel = 'Reach Down';
      } else if (t < 0.52) {
        targetSy = 0.74;
        rotationDeg = 8 * amp * tiltAmp;
        hold = 1.6;
        phaseLabel = 'Grab Item';
      } else if (t < 0.8) {
        const u = applyMotionEasing(segmentSample(t, 0.52, 0.8), 'snappy');
        tyRatio = -0.14 * amp * Math.sin(u * Math.PI);
        targetSy = lerp(0.82, 1.12, Math.sin((u * Math.PI) / 2));
        rotationDeg = lerp(8 * amp * tiltAmp, -4 * amp * tiltAmp, u);
        flashAmount = u > 0.5 && u < 0.8 ? 0.35 : 0;
        phaseLabel = 'Hoist Up!';
        if (u > 0.75) hold = 1.8;
      } else {
        const u = applyMotionEasing(segmentSample(t, 0.8, 1.0), 'smooth');
        targetSy = lerp(1.06, 1.0, u);
        rotationDeg = lerp(-4 * amp * tiltAmp, 0, u);
        phaseLabel = 'Stow';
      }
      break;
    }

    case 'spawn-warp': {
      pivotYRatio = 1.0;
      if (t < 0.28) {
        const u = segmentSample(t, 0, 0.28);
        tyRatio = lerp(-0.42 * amp, 0, u * u);
        targetSy = lerp(1.55, 1.25, u);
        flashAmount = lerp(0.95, 0.45, u);
        if (config.smearFrames) smearDeltaYRatio = -0.18 * amp;
        phaseLabel = 'Warp Drop';
      } else if (t < 0.52) {
        const u = segmentSample(t, 0.28, 0.52);
        targetSy = 1 - 0.3 * amp * Math.sin(u * Math.PI);
        flashAmount = u < 0.4 ? 0.5 : 0;
        hold = u < 0.4 ? 1.5 : 1;
        phaseLabel = 'Materialize';
      } else if (t < 0.82) {
        const u = applyMotionEasing(segmentSample(t, 0.52, 0.82), 'elastic');
        targetSy = lerp(0.92, 1.0, u);
        phaseLabel = 'Locked In';
      } else {
        const u = segmentSample(t, 0.82, 1.0);
        targetSy = lerp(1.0, 1.38, u);
        tyRatio = -0.16 * amp * u * u;
        flashAmount = u > 0.55 ? 0.7 : 0;
        phaseLabel = 'Beam Out';
      }
      break;
    }
  }

  const { sx, sy } = computeVolumePreservingScale(targetSy, squashAmp);
  // Higher up -> smaller, lighter contact shadow (classic Pixar spatial depth cue)
  const heightLift = Math.max(0, -tyRatio);
  const shadowScaleX = clamp((1 - heightLift * 1.45) * Math.sqrt(sx), 0.32, 1.35);
  const shadowAlpha = clamp(0.36 - heightLift * 0.65, 0.1, 0.42);

  const basePose: MotionPose = {
    frameIndex,
    phaseLabel,
    txRatio,
    tyRatio,
    sx,
    sy,
    rotationDeg,
    skewXDeg,
    flashAmount,
    smearDeltaXRatio,
    smearDeltaYRatio,
    shadowScaleX,
    shadowAlpha,
    hold,
    pivotYRatio,
  };

  return config.styleId ? applyStyleToMotionPose(basePose, config.styleId) : basePose;
}

export function createDefaultMotionConfig(): MotionSynthesisConfig {
  return {
    preset: 'jump-bounce',
    frameCount: 12,
    intensity: 1.0,
    squashStretch: 1.0,
    secondaryTilt: 0.85,
    easing: 'smooth',
    smearFrames: true,
    groundShadow: true,
    sourceFrameIndex: 0,
  };
}
