import type { MotionPresetId } from '../types/sprite';
import type {
  ActorEntranceStyle,
  AnimationStyleId,
  ShotTransitionType,
  StageParticleMode,
} from './animationStyles';
import { classifyScreenplayMotion } from './screenplayIngester';
import {
  generateProceduralSpriteFromText,
  slugifyPromptName,
  type TextSpriteBlueprint,
  type TextSpriteStyle,
} from './textToSprite';
import { classifySfxFromText, type SfxKind } from './videoAudioMixer';
import {
  type SubtitleStyle,
  type VideoAspectPreset,
  type VideoBackdropPreset,
  type VideoCameraPreset,
  type VideoShotItem,
} from './videoSequencer';

export interface TextToVideoActorSpec {
  id: string;
  role: 'lead' | 'co-actor';
  name: string;
  spritePrompt: string;
  blueprint: TextSpriteBlueprint;
}

export interface TextToVideoClipPlan {
  clipId: string;
  clipName: string;
  actorId: string;
  role: 'lead' | 'co-actor';
  motionPreset: MotionPresetId;
  frameCount: number;
  fps: number;
  blueprint: TextSpriteBlueprint;
}

export interface TextToVideoPlan {
  title: string;
  prompt: string;
  aspect: VideoAspectPreset;
  animationStyle: AnimationStyleId;
  spriteStyle: TextSpriteStyle;
  backdrop: VideoBackdropPreset;
  particleMode: StageParticleMode;
  letterboxBars: boolean;
  subtitleStyle: SubtitleStyle;
  enableBgm: boolean;
  fountainScript: string;
  actors: TextToVideoActorSpec[];
  clipPlans: TextToVideoClipPlan[];
  shots: VideoShotItem[];
}

export interface TextToVideoOptions {
  prompt: string;
  aspect?: VideoAspectPreset | 'auto';
  animationStyle?: AnimationStyleId | 'auto';
  spriteStyle?: TextSpriteStyle;
  backdrop?: VideoBackdropPreset | 'auto';
  fps?: number;
  enableBgm?: boolean;
}

export interface TextToVideoStarter {
  id: string;
  label: string;
  prompt: string;
}

export const TEXT_TO_VIDEO_STARTERS: TextToVideoStarter[] = [
  {
    id: 'cyber-duel',
    label: 'Cyber Duel',
    prompt: 'Cyber ninja sprints across a neon bridge, dodges a crimson drone laser, and unleashes a lightning slash!',
  },
  {
    id: 'slime-quest',
    label: 'Slime Quest',
    prompt: 'Emerald slime hops through a sunny meadow, discovers a golden treasure orb, and celebrates in victory!',
  },
  {
    id: 'arcane-clash',
    label: 'Arcane Clash',
    prompt: 'Shadow wizard levitates inside astral ruins, blocks an iron golem slam, and casts a meteor spell!',
  },
];

const ADJECTIVES =
  'emerald|crimson|cyber|cyberpunk|neon|shadow|golden|royal|dark|frost|ice|glacial|fire|flame|ruby|jade|tiny|giant|arcane|pixel|silver|iron|obsidian|crystal|cobalt|violet|mech|mechanical|spectral|ghostly|ancient|heroic';
const NOUNS =
  'ninja|knight|samurai|wizard|mage|sorcerer|witch|slime|blob|hero|warrior|paladin|ranger|archer|monk|brawler|rogue|thief|assassin|robot|mech|drone|golem|dragon|bat|wolf|fox|cat|dog|frog|bird|owl|ghost|spirit|goblin|orc|boss|demon|angel|courier|pirate|astronaut|explorer|king|queen|sentinel|guardian';

const CHARACTER_PHRASE_REGEX = new RegExp(
  `\\b(?:(?:${ADJECTIVES})\\s+){0,2}(?:${NOUNS})\\b`,
  'gi'
);

export function inferVideoAspectFromPrompt(prompt: string): VideoAspectPreset {
  const p = prompt.toLowerCase();
  if (/\b(vertical|shorts|tiktok|reel|9:16|portrait)\b/.test(p)) return '9:16';
  if (/\b(square|1:1|instagram|tile)\b/.test(p)) return '1:1';
  return '16:9';
}

export function inferAnimationStyleFromPrompt(prompt: string): AnimationStyleId {
  const p = prompt.toLowerCase();
  if (/\b(sakuga|anime|ninja|samurai|katana|shonen|mecha)\b/.test(p)) return 'anime-sakuga';
  if (/\b(spider|comic|halftone|verse|street|graffiti)\b/.test(p)) return 'spider-verse';
  if (/\b(retro|arcade|8bit|8-bit|16bit|16-bit|snappy|chip)\b/.test(p)) return 'retro-arcade';
  if (/\b(rubber|rubberhose|vintage|1930s|cartoon|slime|bounce|toon)\b/.test(p)) return 'rubberhose';
  if (/\b(noir|detective|monochrome|shadowy|mystery|grim)\b/.test(p)) return 'cinematic-noir';
  return 'pixar-3d';
}

export function inferVideoBackdropFromPrompt(prompt: string): VideoBackdropPreset {
  const p = prompt.toLowerCase();
  if (/\b(neon|cyber|cyberpunk|city|rooftop|bridge|drone|laser|synth|sci-fi|lab)\b/.test(p)) {
    return 'neon-city';
  }
  if (/\b(meadow|forest|grove|grass|sunny|day|slime|garden|village|hill|nature)\b/.test(p)) {
    return 'pixel-meadow';
  }
  if (/\b(astral|ruin|ruins|tower|temple|wizard|arcane|dungeon|void|space|cosmic|star)\b/.test(p)) {
    return 'astral-void';
  }
  if (/\b(white|bright|studio|clean|cyclorama)\b/.test(p)) {
    return 'solid-light';
  }
  return 'neon-city';
}

export function inferStageParticlesFromPrompt(prompt: string): StageParticleMode {
  const p = prompt.toLowerCase();
  if (/\b(fire|flame|ember|lava|inferno|meteor|dragon|slash|blast)\b/.test(p)) return 'embers';
  if (/\b(petal|sakura|blossom|meadow|forest|spring|sunny)\b/.test(p)) return 'petals';
  if (/\b(dust|cave|ruin|ruins|dungeon|desert|stealth)\b/.test(p)) return 'dust';
  if (/\b(laser|lightning|cyber|neon|magic|spell|astral|spark)\b/.test(p)) return 'sparks';
  return 'auto';
}

export function extractVideoActorsFromPrompt(
  prompt: string,
  spriteStyle: TextSpriteStyle
): TextToVideoActorSpec[] {
  const matches = prompt.match(CHARACTER_PHRASE_REGEX) ?? [];
  const seenSlugs = new Set<string>();
  const picked: string[] = [];

  for (const raw of matches) {
    const clean = raw.trim().replace(/\s+/g, ' ');
    const slug = slugifyPromptName(clean);
    if (!seenSlugs.has(slug)) {
      seenSlugs.add(slug);
      picked.push(clean);
      if (picked.length >= 2) break;
    }
  }

  const p = prompt.toLowerCase();
  if (picked.length === 0) {
    picked.push(prompt.slice(0, 48).trim() || 'hero knight');
  }

  // Add an implicit rival if battle/duel language is used with only 1 explicit character
  if (
    picked.length === 1 &&
    /\b(vs|versus|duel|ambush|boss|enemy|rival|trap|chase|deflect|parry|blocks?)\b/.test(p)
  ) {
    const rivalPrompt = /\b(neon|cyber|laser|drone)\b/.test(p)
      ? 'crimson sentry drone'
      : /\b(arcane|wizard|magic|spell)\b/.test(p)
      ? 'shadow obsidian golem'
      : 'armored boss goblin';
    if (!seenSlugs.has(slugifyPromptName(rivalPrompt))) {
      picked.push(rivalPrompt);
    }
  }

  return picked.map((actorPrompt, idx) => {
    const bp = generateProceduralSpriteFromText(actorPrompt, spriteStyle);
    const role: 'lead' | 'co-actor' = idx === 0 ? 'lead' : 'co-actor';
    return {
      id: idx === 0 ? 'actor_lead' : 'actor_co',
      role,
      name: bp.name || (idx === 0 ? 'hero' : 'rival'),
      spritePrompt: actorPrompt,
      blueprint: bp,
    };
  });
}

function splitPromptClauses(prompt: string): string[] {
  const cleaned = prompt.trim().replace(/\s+/g, ' ');
  if (!cleaned) return [];

  const parts = cleaned
    .split(/(?<=[.!?])\s+|\s*;\s*|,\s*(?:and\s+then|then|and|while|before|as)?\s*|\s+(?:and\s+then|then)\s+/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);

  const expanded: string[] = [];
  for (const part of parts) {
    const andPieces = part.split(/\s+and\s+/i).map((x) => x.trim()).filter(Boolean);
    if (andPieces.length > 1 && andPieces.every((piece) => piece.split(/\s+/).length >= 2)) {
      expanded.push(...andPieces);
    } else {
      expanded.push(part);
    }
  }

  return expanded.slice(0, 8);
}

function extractQuotedDialogue(clause: string): { quote?: string; remainder: string } {
  const match = clause.match(/["“]([^"”]{2,90})["”]/);
  if (!match) return { remainder: clause };
  return {
    quote: match[1].trim(),
    remainder: clause.replace(match[0], '').trim(),
  };
}

function truncateAtWord(text: string, maxLen: number): string {
  const clean = text.trim().replace(/[.!?]+$/, '');
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 10 ? sliced.slice(0, lastSpace) : sliced).trim();
}

function inferBeatMotionAndSfx(clause: string): {
  motionPreset: MotionPresetId;
  sfx: SfxKind;
  camera: VideoCameraPreset;
  transition: ShotTransitionType;
  entrance: ActorEntranceStyle;
} {
  const lower = clause.toLowerCase();
  const baseClass = classifyScreenplayMotion(clause, 'action');
  // Explicit spellcasting verbs take priority over projectile noun words
  let motionPreset: MotionPresetId =
    /\b(cast|casts|spell|spells|invoke|invokes|conjure|conjures)\b/.test(lower)
      ? 'cast-spell'
      : baseClass.motionPreset;

  let camera: VideoCameraPreset = 'static';
  if (
    baseClass.cameraShake >= 0.4 ||
    motionPreset === 'squash-slam' ||
    motionPreset === 'knockout-fall' ||
    motionPreset === 'combo-flurry' ||
    motionPreset === 'attack-lunge'
  ) {
    camera = 'action-shake';
  } else if (
    motionPreset === 'walk-hop' ||
    motionPreset === 'run-sprint' ||
    motionPreset === 'dash-afterimage' ||
    motionPreset === 'swim-glide' ||
    motionPreset === 'jump-bounce' ||
    motionPreset === 'dodge-roll'
  ) {
    camera = 'pan-right';
  } else if (motionPreset === 'charge-powerup' || motionPreset === 'cast-spell' || motionPreset === 'float-hover') {
    camera = 'push-in';
  }

  let sfx: SfxKind = classifySfxFromText(clause);
  if (sfx === 'none') {
    if (motionPreset === 'squash-slam' || motionPreset === 'knockout-fall' || motionPreset === 'block-parry') {
      sfx = 'impact';
    } else if (motionPreset === 'attack-lunge' || motionPreset === 'dash-afterimage' || motionPreset === 'dodge-roll' || motionPreset === 'run-sprint') {
      sfx = 'whoosh';
    } else if (motionPreset === 'cast-spell' || motionPreset === 'bow-shoot' || motionPreset === 'spawn-warp') {
      sfx = 'laser';
    } else if (motionPreset === 'charge-powerup' || motionPreset === 'interact-pickup' || motionPreset === 'victory-hop') {
      sfx = 'chime';
    } else if (motionPreset === 'jump-bounce' || motionPreset === 'double-flip' || motionPreset === 'wall-kick') {
      sfx = 'jump';
    }
  }

  const transition: ShotTransitionType =
    camera === 'action-shake'
      ? 'flash-cut'
      : camera === 'pan-right'
      ? 'whip-pan'
      : 'crossfade';

  const entrance: ActorEntranceStyle =
    motionPreset === 'jump-bounce' || motionPreset === 'victory-hop'
      ? 'drop-squash'
      : motionPreset === 'run-sprint' || motionPreset === 'dash-afterimage'
      ? 'slide-in'
      : 'on-mark';

  return { motionPreset, sfx, camera, transition, entrance };
}

function inferCoActorMotionFromBeat(
  clause: string,
  fallback: MotionPresetId
): { preset: MotionPresetId; sfx: SfxKind } {
  const p = clause.toLowerCase();
  if (/\b(laser|shoot|fires?|blaster|arrow|trap|aim)\b/.test(p)) {
    return { preset: 'bow-shoot', sfx: 'laser' };
  }
  if (/\b(slam|smash|crush|meteor|stomp)\b/.test(p)) {
    return { preset: 'squash-slam', sfx: 'impact' };
  }
  if (/\b(cast|spell|curse|beam|orb)\b/.test(p)) {
    return { preset: 'cast-spell', sfx: 'laser' };
  }
  if (/\b(attack|slash|lunge|strike|ambush)\b/.test(p)) {
    return { preset: 'attack-lunge', sfx: 'whoosh' };
  }
  if (/\b(dodge|block|parry|recoil|hit|defeat|fall)\b/.test(p)) {
    return { preset: 'hit-recoil', sfx: 'impact' };
  }
  return { preset: fallback, sfx: 'none' };
}

function deriveSceneTitle(actors: TextToVideoActorSpec[], prompt: string): string {
  if (actors.length >= 2) {
    return `${actors[0].spritePrompt.toUpperCase()} VS ${actors[1].spritePrompt.toUpperCase()}`;
  }
  if (actors.length === 1) {
    return `${actors[0].spritePrompt.toUpperCase()} SCENE`;
  }
  return truncateAtWord(prompt, 32).toUpperCase() || 'SPRITE VIDEO SCENE';
}

export function buildTextToVideoPlan(options: TextToVideoOptions): TextToVideoPlan {
  const rawPrompt = options.prompt.trim();
  if (!rawPrompt) {
    throw new Error('Enter a scene or story prompt to generate a video.');
  }

  const aspect: VideoAspectPreset =
    options.aspect && options.aspect !== 'auto'
      ? options.aspect
      : inferVideoAspectFromPrompt(rawPrompt);

  const animationStyle: AnimationStyleId =
    options.animationStyle && options.animationStyle !== 'auto'
      ? options.animationStyle
      : inferAnimationStyleFromPrompt(rawPrompt);

  const spriteStyle: TextSpriteStyle =
    options.spriteStyle ??
    (/\b(vector|cartoon|cel|rubber)\b/i.test(rawPrompt)
      ? 'vector-cel'
      : /\b(hd|detailed|24px|24-bit)\b/i.test(rawPrompt)
      ? 'pixel-24'
      : 'pixel-16');

  const backdrop: VideoBackdropPreset =
    options.backdrop && options.backdrop !== 'auto'
      ? options.backdrop
      : inferVideoBackdropFromPrompt(rawPrompt);

  const particleMode = inferStageParticlesFromPrompt(rawPrompt);
  const fps = Math.max(6, Math.min(24, Math.round(options.fps ?? 12)));
  const enableBgm = options.enableBgm !== false;

  const actors = extractVideoActorsFromPrompt(rawPrompt, spriteStyle);
  const leadActor = actors[0];
  const coActor = actors[1];
  const title = deriveSceneTitle(actors, rawPrompt);

  const rawClauses = splitPromptClauses(rawPrompt);
  const clauses = rawClauses.length > 0 ? rawClauses : [rawPrompt];

  const clipPlanMap = new Map<string, TextToVideoClipPlan>();
  const ensureClipPlan = (
    actor: TextToVideoActorSpec,
    preset: MotionPresetId,
    frameCount = 8
  ): TextToVideoClipPlan => {
    const key = `${actor.id}__${preset}`;
    const existing = clipPlanMap.get(key);
    if (existing) return existing;
    const shortPreset = preset.replace(/-/g, '_');
    const plan: TextToVideoClipPlan = {
      clipId: `vclip_${actor.id}_${shortPreset}`,
      clipName: `${actor.name}_${shortPreset}`,
      actorId: actor.id,
      role: actor.role,
      motionPreset: preset,
      frameCount,
      fps,
      blueprint: actor.blueprint,
    };
    clipPlanMap.set(key, plan);
    return plan;
  };

  const finalShots: VideoShotItem[] = [];
  const fountainLines: string[] = [
    `TITLE: ${title}`,
    `INT. ${backdrop.replace(/-/g, ' ').toUpperCase()} - CONTINUOUS`,
    '',
  ];

  clauses.forEach((clause, i) => {
    const { quote, remainder } = extractQuotedDialogue(clause);
    const beatInfo = inferBeatMotionAndSfx(clause);
    const leadClip = ensureClipPlan(leadActor, beatInfo.motionPreset, 8);

    let coClipId: string | undefined;
    let activeSpeaker: 'left' | 'right' | 'both' = 'both';
    if (coActor) {
      const coMotion = inferCoActorMotionFromBeat(
        clause,
        coActor.blueprint.recommendedMotion
      );
      const coPlan = ensureClipPlan(coActor, coMotion.preset, 8);
      coClipId = coPlan.clipId;
      if (quote) {
        activeSpeaker = clause.toLowerCase().includes(coActor.name.replace(/_/g, ' '))
          ? 'right'
          : 'left';
      }
    }

    const speakerName =
      activeSpeaker === 'right' && coActor
        ? coActor.name.replace(/_/g, ' ').toUpperCase()
        : leadActor.name.replace(/_/g, ' ').toUpperCase();
    const captionLine = quote || truncateAtWord(remainder || clause, 72);
    const shotLabel = truncateAtWord(remainder || clause, 32) || `Shot ${i + 1}`;

    let camera = beatInfo.camera;
    if (camera === 'pan-right' && i % 2 === 1) {
      camera = 'pan-left';
    }

    finalShots.push({
      id: `ttv_shot_${i + 1}`,
      label: shotLabel,
      clipId: leadClip.clipId,
      coActorClipId: coClipId,
      activeSpeaker,
      repeatCount: i === clauses.length - 1 ? 2 : 1,
      cameraPreset: camera,
      parallaxSpeed: beatInfo.motionPreset === 'idle-breathe' || beatInfo.motionPreset === 'float-hover' ? 0.6 : 1.15,
      subtitleSpeaker: speakerName,
      subtitleText: captionLine,
      sfxCue: beatInfo.sfx,
      transition: i === 0 ? 'cut' : beatInfo.transition,
      entrance: i === 0 ? 'slide-in' : beatInfo.entrance,
    });

    if (quote) {
      fountainLines.push(speakerName, quote, '');
    } else {
      fountainLines.push(clause.trim(), '');
    }
  });

  // Ensure every planned scene gets at least 2 distinct shots when prompt was a short one-clause setup
  if (finalShots.length === 1) {
    const heroClimax = ensureClipPlan(
      leadActor,
      leadActor.blueprint.recommendedMotion === 'idle-breathe'
        ? 'victory-hop'
        : leadActor.blueprint.recommendedMotion,
      8
    );
    const coOutro = coActor
      ? ensureClipPlan(coActor, 'hit-recoil', 8).clipId
      : undefined;

    finalShots.push({
      id: 'ttv_shot_2',
      label: 'Hero Climax',
      clipId: heroClimax.clipId,
      coActorClipId: coOutro,
      activeSpeaker: 'left',
      repeatCount: 2,
      cameraPreset: 'action-shake',
      parallaxSpeed: 1.35,
      subtitleSpeaker: leadActor.name.replace(/_/g, ' ').toUpperCase(),
      subtitleText: `${leadActor.spritePrompt} unleashes the finale!`,
      sfxCue: 'impact',
      transition: 'flash-cut',
      entrance: 'drop-squash',
    });
    fountainLines.push(`${leadActor.spritePrompt} unleashes the finale!`, '');
  }

  return {
    title,
    prompt: rawPrompt,
    aspect,
    animationStyle,
    spriteStyle,
    backdrop,
    particleMode,
    letterboxBars: animationStyle === 'cinematic-noir' || animationStyle === 'anime-sakuga',
    subtitleStyle: animationStyle === 'cinematic-noir' ? 'cinema' : 'rpg',
    enableBgm,
    fountainScript: fountainLines.join('\n').trim(),
    actors,
    clipPlans: Array.from(clipPlanMap.values()),
    shots: finalShots,
  };
}

