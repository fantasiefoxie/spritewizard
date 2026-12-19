import {
  quantizeFrameIndexForStyle,
  type ActorEntranceStyle,
  type AnimationStyleId,
  type ShotTransitionType,
} from './animationStyles';
import { clamp, lerp } from './motionSynthesizer';
import { parseScreenplayScript } from './screenplayIngester';
import { classifySfxFromText, type SfxKind, type SfxTriggerEvent } from './videoAudioMixer';

export type VideoAspectPreset = '16:9' | '9:16' | '1:1';
export type VideoBackdropPreset =
  | 'neon-city'
  | 'pixel-meadow'
  | 'astral-void'
  | 'solid-dark'
  | 'solid-light';
export type VideoCameraPreset =
  | 'static'
  | 'push-in'
  | 'pan-left'
  | 'pan-right'
  | 'action-shake';
export type SubtitleStyle = 'cinema' | 'rpg';
export type ActiveSpeakerSide = 'left' | 'right' | 'both';

export interface VideoShotItem {
  id: string;
  label: string;
  clipId: string;
  coActorClipId?: string;
  activeSpeaker: ActiveSpeakerSide;
  repeatCount: number;
  cameraPreset: VideoCameraPreset;
  parallaxSpeed: number;
  subtitleSpeaker?: string;
  subtitleText?: string;
  sfxCue: SfxKind;
  transition?: ShotTransitionType;
  entrance?: ActorEntranceStyle;
}

export interface ClipFrameDescriptor {
  id: string;
  name: string;
  frameCount: number;
  fps: number;
}

export interface CameraTransformState {
  zoom: number;
  panXRatio: number;
  panYRatio: number;
  shakeXRatio: number;
  shakeYRatio: number;
}

export interface MasterVideoFrame {
  globalFrameIdx: number;
  timeSec: number;
  shotId: string;
  shotLabel: string;
  shotLocalProgress: number;
  primaryClipId: string;
  primaryFrameIdx: number;
  secondaryClipId?: string;
  secondaryFrameIdx: number;
  activeSpeaker: ActiveSpeakerSide;
  camera: CameraTransformState;
  parallaxOffset: number;
  subtitleSpeaker?: string;
  subtitleText?: string;
  transitionType: ShotTransitionType;
  transitionProgress: number; // 0..1 across transition window (1 = settled)
  entrance: ActorEntranceStyle;
  impactBurst: number; // 0..1 peak energy for speedlines / impact frames
}

export const VIDEO_ASPECT_OPTIONS: Array<{
  id: VideoAspectPreset;
  label: string;
  width: number;
  height: number;
}> = [
  { id: '16:9', label: '16:9 HD (1280×720)', width: 1280, height: 720 },
  { id: '9:16', label: '9:16 Shorts (720×1280)', width: 720, height: 1280 },
  { id: '1:1', label: '1:1 Square (720×720)', width: 720, height: 720 },
];

export const VIDEO_BACKDROP_OPTIONS: Array<{ id: VideoBackdropPreset; label: string }> = [
  { id: 'neon-city', label: 'Neon Cyber City' },
  { id: 'pixel-meadow', label: 'Pixel Meadow' },
  { id: 'astral-void', label: 'Astral Ruins' },
  { id: 'solid-dark', label: 'Dark Stage' },
  { id: 'solid-light', label: 'Light Cyclorama' },
];

export const CAMERA_PRESET_OPTIONS: Array<{ id: VideoCameraPreset; label: string }> = [
  { id: 'static', label: 'Static Tripod' },
  { id: 'push-in', label: 'Slow Push-In' },
  { id: 'pan-left', label: 'Pan Left' },
  { id: 'pan-right', label: 'Pan Right' },
  { id: 'action-shake', label: 'Action Shake + Zoom' },
];

export function getVideoResolution(aspect: VideoAspectPreset): { width: number; height: number } {
  const found = VIDEO_ASPECT_OPTIONS.find((a) => a.id === aspect);
  return found ? { width: found.width, height: found.height } : { width: 1280, height: 720 };
}

export function evaluateVideoShotCamera(
  preset: VideoCameraPreset,
  progress: number,
  frameIdx: number
): CameraTransformState {
  const t = clamp(progress, 0, 1);
  // Smooth S-curve
  const smoothT = t * t * (3 - 2 * t);

  if (preset === 'push-in') {
    return {
      zoom: lerp(1.0, 1.18, smoothT),
      panXRatio: 0,
      panYRatio: lerp(0, -0.025, smoothT),
      shakeXRatio: 0,
      shakeYRatio: 0,
    };
  }
  if (preset === 'pan-left') {
    return {
      zoom: 1.08,
      panXRatio: lerp(0.05, -0.05, smoothT),
      panYRatio: 0,
      shakeXRatio: 0,
      shakeYRatio: 0,
    };
  }
  if (preset === 'pan-right') {
    return {
      zoom: 1.08,
      panXRatio: lerp(-0.05, 0.05, smoothT),
      panYRatio: 0,
      shakeXRatio: 0,
      shakeYRatio: 0,
    };
  }
  if (preset === 'action-shake') {
    const decay = Math.exp(-t * 2.8);
    const sx = Math.sin(frameIdx * 2.3) * 0.022 * decay;
    const sy = Math.cos(frameIdx * 3.1) * 0.018 * decay;
    return {
      zoom: 1.05 + 0.12 * Math.sin(Math.PI * t),
      panXRatio: 0,
      panYRatio: 0,
      shakeXRatio: sx,
      shakeYRatio: sy,
    };
  }

  return {
    zoom: 1.0,
    panXRatio: 0,
    panYRatio: 0,
    shakeXRatio: 0,
    shakeYRatio: 0,
  };
}

export function buildMasterVideoSchedule(
  shots: VideoShotItem[],
  clips: ClipFrameDescriptor[],
  videoFps: number,
  animationStyle: AnimationStyleId = 'pixar-3d'
): {
  frames: MasterVideoFrame[];
  sfxEvents: SfxTriggerEvent[];
  totalDurationSec: number;
  shotRanges: Array<{
    shotId: string;
    label: string;
    startFrame: number;
    frameCount: number;
    activeSpeaker: ActiveSpeakerSide;
  }>;
} {
  const safeVideoFps = clamp(Math.round(videoFps || 24), 12, 60);
  const clipMap = new Map(clips.map((c) => [c.id, c]));
  const frames: MasterVideoFrame[] = [];
  const sfxEvents: SfxTriggerEvent[] = [];
  const shotRanges: Array<{
    shotId: string;
    label: string;
    startFrame: number;
    frameCount: number;
    activeSpeaker: ActiveSpeakerSide;
  }> = [];

  let cursorTime = 0;

  for (const shot of shots) {
    const primary = clipMap.get(shot.clipId) ?? clips[0];
    if (!primary || primary.frameCount === 0) continue;

    const secondary = shot.coActorClipId ? clipMap.get(shot.coActorClipId) : undefined;
    const loops = Math.max(1, Math.min(8, Math.round(shot.repeatCount || 1)));
    const sourceFps = clamp(primary.fps || 10, 4, 30);
    const shotDurSec = Math.max(0.45, (primary.frameCount / sourceFps) * loops);
    const shotFrames = Math.max(4, Math.round(shotDurSec * safeVideoFps));
    const startFrame = frames.length;

    if (shot.sfxCue !== 'none') {
      sfxEvents.push({
        timeSec: cursorTime + Math.min(0.18, shotDurSec * 0.2),
        kind: shot.sfxCue,
        gain: 1.0,
      });
    }

    for (let f = 0; f < shotFrames; f++) {
      const localProgress = shotFrames <= 1 ? 0 : f / (shotFrames - 1);
      const localTimeSec = f / safeVideoFps;
      const rawPIdx = Math.floor((localTimeSec * sourceFps) % primary.frameCount);
      const pIdx = quantizeFrameIndexForStyle(rawPIdx, primary.frameCount, animationStyle);
      const secFps = secondary ? clamp(secondary.fps || sourceFps, 4, 30) : sourceFps;
      const sIdx =
        secondary && secondary.frameCount > 0
          ? quantizeFrameIndexForStyle(
              Math.floor((localTimeSec * secFps) % secondary.frameCount),
              secondary.frameCount,
              animationStyle
            )
          : 0;

      const transitionType: ShotTransitionType = shot.transition ?? 'cut';
      const maxWin = transitionType === 'flash-cut' ? 0.14 : 0.28;
      const transitionWinSec = Math.min(maxWin, shotDurSec * 0.35);
      const transitionProgress =
        startFrame === 0 || transitionType === 'cut' || transitionWinSec <= 0
          ? 1
          : clamp(localTimeSec / transitionWinSec, 0, 1);

      const impactBurst =
        shot.cameraPreset === 'action-shake' || shot.sfxCue === 'impact' || shot.sfxCue === 'laser'
          ? clamp(Math.sin(Math.min(1, localProgress * 2.2) * Math.PI), 0, 1)
          : 0;

      const globalIdx = frames.length;
      frames.push({
        globalFrameIdx: globalIdx,
        timeSec: cursorTime + localTimeSec,
        shotId: shot.id,
        shotLabel: shot.label,
        shotLocalProgress: localProgress,
        primaryClipId: primary.id,
        primaryFrameIdx: pIdx,
        secondaryClipId: secondary?.id,
        secondaryFrameIdx: sIdx,
        activeSpeaker: shot.activeSpeaker,
        camera: evaluateVideoShotCamera(shot.cameraPreset, localProgress, f),
        parallaxOffset: (cursorTime + localTimeSec) * (shot.parallaxSpeed ?? 1) * 48,
        subtitleSpeaker: shot.subtitleSpeaker,
        subtitleText: shot.subtitleText,
        transitionType,
        transitionProgress,
        entrance: shot.entrance ?? 'on-mark',
        impactBurst,
      });
    }

    shotRanges.push({
      shotId: shot.id,
      label: shot.label,
      startFrame,
      frameCount: shotFrames,
      activeSpeaker: shot.activeSpeaker,
    });
    cursorTime += shotDurSec;
  }

  return {
    frames,
    sfxEvents,
    totalDurationSec: Number(cursorTime.toFixed(2)),
    shotRanges,
  };
}

/**
 * Turns a Fountain screenplay into a multi-shot storyboard with lead & co-actor casting,
 * camera moves, burned-in dialogue subtitles, and automatic Foley SFX triggers.
 */
export function importScreenplayIntoVideoShots(
  scriptText: string,
  clips: ClipFrameDescriptor[]
): VideoShotItem[] {
  const parsed = parseScreenplayScript(scriptText, 12);
  const primaryClipId = clips[0]?.id ?? 'clip_1';
  const secondaryClipId = clips.length > 1 ? clips[1].id : undefined;

  if (parsed.beats.length === 0) {
    return [
      {
        id: 'shot_1',
        label: 'Main Shot',
        clipId: primaryClipId,
        coActorClipId: secondaryClipId,
        activeSpeaker: 'both',
        repeatCount: 2,
        cameraPreset: 'push-in',
        parallaxSpeed: 1,
        sfxCue: 'none',
      },
    ];
  }

  const speakersSeen: string[] = [];
  const shots: VideoShotItem[] = [];

  for (let i = 0; i < parsed.beats.length; i++) {
    const beat = parsed.beats[i];
    // Skip pure scene slugline if there are action/dialogue beats after it, or fold into first shot
    if (beat.kind === 'scene' && parsed.beats.length > 1) {
      continue;
    }

    let speakerSide: ActiveSpeakerSide = 'both';
    let subSpeaker: string | undefined;
    let subText: string | undefined;

    if (beat.kind === 'dialogue') {
      const sp = beat.speaker || 'HERO';
      if (!speakersSeen.includes(sp)) speakersSeen.push(sp);
      const spIdx = speakersSeen.indexOf(sp);
      speakerSide = spIdx % 2 === 0 ? 'left' : secondaryClipId ? 'right' : 'left';
      subSpeaker = sp;
      subText = beat.text;
    }

    let camera: VideoCameraPreset = 'static';
    if (beat.kind === 'dialogue') camera = 'push-in';
    else if (
      beat.kind === 'sfx' ||
      beat.cameraShake >= 0.4 ||
      beat.motionPreset === 'squash-slam' ||
      beat.motionPreset === 'knockout-fall' ||
      beat.motionPreset === 'combo-flurry' ||
      beat.motionPreset === 'attack-lunge'
    ) {
      camera = 'action-shake';
    } else if (
      beat.motionPreset === 'walk-hop' ||
      beat.motionPreset === 'run-sprint' ||
      beat.motionPreset === 'dash-afterimage' ||
      beat.motionPreset === 'swim-glide' ||
      beat.motionPreset === 'jump-bounce'
    ) {
      camera = shots.length % 2 === 0 ? 'pan-right' : 'pan-left';
    } else if (beat.motionPreset === 'charge-powerup' || beat.motionPreset === 'cast-spell') {
      camera = 'push-in';
    }

    const sfx =
      beat.kind === 'sfx'
        ? classifySfxFromText(beat.text) || 'impact'
        : beat.accentFx === 'shockwave' || beat.motionPreset === 'squash-slam' || beat.motionPreset === 'knockout-fall'
        ? 'impact'
        : beat.motionPreset === 'attack-lunge' || beat.motionPreset === 'dash-afterimage' || beat.motionPreset === 'dodge-roll'
        ? 'whoosh'
        : beat.motionPreset === 'cast-spell' || beat.motionPreset === 'bow-shoot' || beat.motionPreset === 'spawn-warp'
        ? 'laser'
        : beat.motionPreset === 'charge-powerup' || beat.motionPreset === 'interact-pickup'
        ? 'chime'
        : beat.motionPreset === 'jump-bounce' || beat.motionPreset === 'double-flip' || beat.motionPreset === 'wall-kick'
        ? 'jump'
        : 'none';

    let transition: ShotTransitionType = 'cut';
    if (shots.length > 0) {
      if (beat.kind === 'sfx' || beat.accentFx === 'shockwave') transition = 'flash-cut';
      else if (camera === 'pan-left' || camera === 'pan-right') transition = 'whip-pan';
      else if (beat.kind === 'dialogue') transition = 'crossfade';
    }

    let entrance: ActorEntranceStyle = 'on-mark';
    if (beat.motionPreset === 'jump-bounce') entrance = 'drop-squash';
    else if (beat.kind === 'dialogue' && shots.length > 0) entrance = 'slide-in';

    shots.push({
      id: `vshot_${shots.length + 1}`,
      label:
        beat.kind === 'dialogue'
          ? `${beat.speaker || 'Hero'} Speaks`
          : beat.kind === 'sfx'
          ? beat.text.slice(0, 22)
          : beat.text.slice(0, 24),
      clipId: primaryClipId,
      coActorClipId: secondaryClipId,
      activeSpeaker: speakerSide,
      repeatCount: beat.kind === 'dialogue' ? 2 : 1,
      cameraPreset: camera,
      parallaxSpeed: beat.kind === 'dialogue' ? 0.45 : 1.15,
      subtitleSpeaker: subSpeaker,
      subtitleText: subText,
      sfxCue: sfx === 'none' && beat.kind === 'sfx' ? 'impact' : sfx,
      transition,
      entrance,
    });
  }

  return shots.slice(0, 12);
}
