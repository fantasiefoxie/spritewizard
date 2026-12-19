import type { MotionEasing, MotionPresetId } from '../types/sprite';
import {
  clamp,
  computeVolumePreservingScale,
  evaluateMotionPose,
  lerp,
  type MotionPose,
} from './motionSynthesizer';

export type ScreenplayBeatKind = 'scene' | 'action' | 'dialogue' | 'sfx';
export type BeatAccentFx = 'none' | 'shockwave' | 'aura' | 'speech-bubble';

export interface BeatOverride {
  motionPreset?: MotionPresetId;
  intensityMultiplier?: number;
  cameraShake?: number;
  accentFx?: BeatAccentFx;
}

export interface ScreenplayBeat {
  id: string;
  index: number;
  kind: ScreenplayBeatKind;
  speaker?: string;
  parenthetical?: string;
  text: string;
  motionPreset: MotionPresetId;
  intensity: number;
  squashStretch: number;
  easing: MotionEasing;
  durationSec: number;
  frameCount: number;
  accentFlash: boolean;
  accentFx: BeatAccentFx;
  cameraShake: number;
  startTimeSec: number;
  endTimeSec: number;
}

export interface ParsedScreenplay {
  title: string;
  scenesCount: number;
  speakers: string[];
  beats: ScreenplayBeat[];
  totalDurationSec: number;
}

export interface DirectorFramePose extends MotionPose {
  beatId: string | null;
  beatLabel: string;
  audioRms: number;
  audioPeak: number;
  isAudioOnset: boolean;
  viseme: 'rest' | 'closed' | 'mid' | 'open';
  mouthOpenRatio: number; // 0..1 continuous lip-sync openness
  eyeBlink: boolean;
  cameraShakeXRatio: number;
  cameraShakeYRatio: number;
  accentFx: BeatAccentFx;
  accentStrength: number; // 0..1
}

export interface ScreenplayStarter {
  id: string;
  label: string;
  script: string;
}

export const SCREENPLAY_STARTERS: ScreenplayStarter[] = [
  {
    id: 'boss-fight',
    label: 'Boss Encounter',
    script: `TITLE: CYBER KNIGHT VS BOSS
INT. NEON ARENA - NIGHT

Cyber Knight breathes steadily, blade poised in guard stance.

[SFX: ENERGY CHARGE HUM]

HERO
(shouting)
Stay back! Let's finish this now!

Hero leaps high into the air, spinning into a downward slash.

[SFX: HEAVY IMPACT CRASH]

Hero reels back from the shockwave, then bounces in victory!`,
  },
  {
    id: 'slime-chase',
    label: 'Slime Chase',
    script: `TITLE: CRYSTAL SLIME ESCAPE
EXT. EMERALD GROVE - DAY

Royal Slime hops briskly along the mossy trail.

ROYAL SLIME
(chirping excitedly)
Bloop! Nobody catches the crystal crown!

A boulder drops nearby!

[SFX: BOULDER THUD]

Slime springs overhead in a huge squash-and-stretch arc and hovers safely.`,
  },
  {
    id: 'spell-cast',
    label: 'Arcane Spell',
    script: `TITLE: ARCANE INVOCATION
INT. ASTRAL TOWER - MIDNIGHT

Shadow Wizard levitates softly above the glowing runes.

SHADOW WIZARD
(whispering intensely)
By starlight and ember... awaken!

Wizard winds back and unleashes a blazing orb forward.

[SFX: ARCANE BLAST]`,
  },
];

interface VerbRule {
  preset: MotionPresetId;
  intensity: number;
  squash: number;
  easing: MotionEasing;
  flash?: boolean;
  fx?: BeatAccentFx;
  shake?: number;
  keywords: RegExp;
}

const VERB_RULES: VerbRule[] = [
  {
    preset: 'combo-flurry',
    intensity: 1.35,
    squash: 1.15,
    easing: 'snappy',
    flash: true,
    fx: 'shockwave',
    shake: 0.75,
    keywords: /\b(combo|combos|flurry|barrage|triple)\b/i,
  },
  {
    preset: 'squash-slam',
    intensity: 1.4,
    squash: 1.25,
    easing: 'snappy',
    flash: true,
    fx: 'shockwave',
    shake: 0.9,
    keywords: /\b(slam|slams|smash|smashes|crush|crushes|meteor)\b/i,
  },
  {
    preset: 'block-parry',
    intensity: 1.15,
    squash: 1.0,
    easing: 'snappy',
    flash: true,
    fx: 'shockwave',
    shake: 0.45,
    keywords: /\b(parry|parries|block|blocks|shield|shields|defend|defends|deflect|deflects|brace|braces)\b/i,
  },
  {
    preset: 'dodge-roll',
    intensity: 1.15,
    squash: 1.0,
    easing: 'snappy',
    fx: 'none',
    shake: 0.15,
    keywords: /\b(dodge|dodges|roll|rolls|evade|evades|tumble|tumbles)\b/i,
  },
  {
    preset: 'charge-powerup',
    intensity: 1.25,
    squash: 1.1,
    easing: 'snappy',
    flash: true,
    fx: 'aura',
    shake: 0.35,
    keywords: /\b(power\s*up|powers\s*up|powerup|empower|supercharge|aura\s+burst)\b/i,
  },
  {
    preset: 'cast-spell',
    intensity: 1.25,
    squash: 1.0,
    easing: 'snappy',
    flash: true,
    fx: 'aura',
    shake: 0.4,
    keywords: /\b(cast|casts|spell|spells|invoke|invokes|summon|summons|conjure|conjures|enchant|enchants)\b/i,
  },
  {
    preset: 'bow-shoot',
    intensity: 1.2,
    squash: 0.95,
    easing: 'snappy',
    flash: true,
    fx: 'shockwave',
    shake: 0.35,
    keywords: /\b(bow|arrow|arrows|shoot|shoots|fire|fires|aim|aims|snipe|snipes|blaster)\b/i,
  },
  {
    preset: 'throw-toss',
    intensity: 1.2,
    squash: 1.05,
    easing: 'snappy',
    fx: 'none',
    shake: 0.2,
    keywords: /\b(throw|throws|toss|tosses|hurl|hurls|pitch|pitches|lob|lobs)\b/i,
  },
  {
    preset: 'attack-lunge',
    intensity: 1.35,
    squash: 1.1,
    easing: 'snappy',
    flash: true,
    fx: 'shockwave',
    shake: 0.7,
    keywords: /\b(slash|slashes|strike|strikes|attack|attacks|lunge|lunges|unleash|unleashes|blast|blasts|punch|punches|kick|kicks|swing|swings|cut|cuts)\b/i,
  },
  {
    preset: 'knockout-fall',
    intensity: 1.35,
    squash: 1.15,
    easing: 'snappy',
    flash: true,
    fx: 'shockwave',
    shake: 0.9,
    keywords: /\b(knockout|ko|faint|faints|collapse|collapses|defeat|defeated|defeats)\b/i,
  },
  {
    preset: 'dizzy-stun',
    intensity: 1.05,
    squash: 1.0,
    easing: 'smooth',
    fx: 'aura',
    shake: 0,
    keywords: /\b(dizzy|stun|stunned|woozy|wobble|wobbles|daze|dazed|confuse|confused)\b/i,
  },
  {
    preset: 'hit-recoil',
    intensity: 1.25,
    squash: 1.15,
    easing: 'snappy',
    flash: true,
    fx: 'shockwave',
    shake: 0.9,
    keywords: /\b(hit|hits|recoil|recoils|reel|reels|stagger|staggers|knock|knocked|impact|crash|crashes|boom|thud|explosion|explode|damage|hurt)\b/i,
  },
  {
    preset: 'double-flip',
    intensity: 1.2,
    squash: 1.05,
    easing: 'snappy',
    fx: 'none',
    shake: 0.15,
    keywords: /\b(somersault|backflip|backflips|frontflip|cartwheel|acrobat)\b/i,
  },
  {
    preset: 'wall-kick',
    intensity: 1.2,
    squash: 1.1,
    easing: 'snappy',
    fx: 'none',
    shake: 0.2,
    keywords: /\b(wall-kick|wall\s+kick|wall-jump|wall\s+slide)\b/i,
  },
  {
    preset: 'glide-parachute',
    intensity: 1.0,
    squash: 0.7,
    easing: 'smooth',
    fx: 'none',
    shake: 0,
    keywords: /\b(parachute|glider|soar|soars|drift|drifts)\b/i,
  },
  {
    preset: 'climb-scramble',
    intensity: 1.05,
    squash: 0.95,
    easing: 'smooth',
    fx: 'none',
    shake: 0,
    keywords: /\b(climb|climbs|climbing|ladder|scale|scales|scramble|scrambles)\b/i,
  },
  {
    preset: 'swim-glide',
    intensity: 1.0,
    squash: 0.9,
    easing: 'smooth',
    fx: 'none',
    shake: 0,
    keywords: /\b(swim|swims|swimming|paddle|paddles|dive|dives|snorkel)\b/i,
  },
  {
    preset: 'dash-afterimage',
    intensity: 1.3,
    squash: 1.05,
    easing: 'snappy',
    fx: 'aura',
    shake: 0.25,
    keywords: /\b(dash|dashes|zoom|zooms|flash-step|blink-dash)\b/i,
  },
  {
    preset: 'run-sprint',
    intensity: 1.2,
    squash: 1.0,
    easing: 'snappy',
    fx: 'none',
    shake: 0.1,
    keywords: /\b(run|runs|sprint|sprints|hurry|hurries)\b/i,
  },
  {
    preset: 'walk-hop',
    intensity: 1.0,
    squash: 0.9,
    easing: 'smooth',
    fx: 'none',
    shake: 0,
    keywords: /\b(walk|walks|trot|trots|march|marches|chase|chases|stride|strides|stroll|strolls)\b/i,
  },
  {
    preset: 'crouch-stealth',
    intensity: 0.95,
    squash: 1.05,
    easing: 'smooth',
    fx: 'none',
    shake: 0,
    keywords: /\b(crouch|crouches|sneak|sneaks|tiptoe|tiptoes|duck|ducks|creep|creeps|stealth)\b/i,
  },
  {
    preset: 'look-around',
    intensity: 0.95,
    squash: 0.85,
    easing: 'smooth',
    fx: 'none',
    shake: 0,
    keywords: /\b(look\s+around|glance|glances|scan|scans|peek|peeks)\b/i,
  },
  {
    preset: 'sit-rest',
    intensity: 0.85,
    squash: 0.9,
    easing: 'smooth',
    fx: 'none',
    shake: 0,
    keywords: /\b(sit|sits|sitting|campfire|nap|naps|snooze|sleep|sleeps)\b/i,
  },
  {
    preset: 'interact-pickup',
    intensity: 1.05,
    squash: 1.05,
    easing: 'snappy',
    fx: 'aura',
    shake: 0,
    keywords: /\b(pick\s+up|picks\s+up|grab|grabs|loot|loots|chest|interact|collect|collects)\b/i,
  },
  {
    preset: 'spawn-warp',
    intensity: 1.25,
    squash: 1.15,
    easing: 'snappy',
    flash: true,
    fx: 'aura',
    shake: 0.2,
    keywords: /\b(teleport|teleports|warp|warps|portal|materialize|vanish|vanishes|beam|beams)\b/i,
  },
  {
    preset: 'laugh-shrug',
    intensity: 1.1,
    squash: 1.05,
    easing: 'elastic',
    fx: 'none',
    shake: 0,
    keywords: /\b(laugh|laughs|chuckle|chuckles|taunt|taunts|giggle|giggles)\b/i,
  },
  {
    preset: 'talk-emote',
    intensity: 0.95,
    squash: 0.9,
    easing: 'smooth',
    fx: 'speech-bubble',
    shake: 0,
    keywords: /\b(talk|talks|speak|speaks|explain|explains|chat|chats|argue|argues)\b/i,
  },
  {
    preset: 'rubber-dance',
    intensity: 1.15,
    squash: 1.25,
    easing: 'smooth',
    fx: 'aura',
    shake: 0,
    keywords: /\b(dance|dances|groove|grooves|boogie)\b/i,
  },
  {
    preset: 'victory-hop',
    intensity: 1.15,
    squash: 1.1,
    easing: 'elastic',
    fx: 'aura',
    shake: 0,
    keywords: /\b(cheer|cheers|celebrate|celebrates|victory|triumph|exult|rejoice)\b/i,
  },
  {
    preset: 'jump-bounce',
    intensity: 1.2,
    squash: 1.2,
    easing: 'elastic',
    fx: 'none',
    shake: 0.2,
    keywords: /\b(jump|jumps|leap|leaps|spring|springs|bound|bounds|vault|vaults|hop|hops|bounce|bounces|drop|drops|land|lands)\b/i,
  },
  {
    preset: 'turntable-spin',
    intensity: 1.15,
    squash: 0.7,
    easing: 'smooth',
    fx: 'aura',
    shake: 0,
    keywords: /\b(spin|spins|spinning|twirl|twirls|rotate|rotates|whirl|whirls|pirouette|flip|flips)\b/i,
  },
  {
    preset: 'float-hover',
    intensity: 0.95,
    squash: 0.65,
    easing: 'smooth',
    fx: 'aura',
    shake: 0,
    keywords: /\b(float|floats|hover|hovers|levitate|levitates|glide|glides|fly|flies)\b/i,
  },
  {
    preset: 'idle-breathe',
    intensity: 0.85,
    squash: 0.75,
    easing: 'smooth',
    fx: 'none',
    shake: 0,
    keywords: /\b(breathe|breathes|wait|waits|stand|stands|glare|glares|idle|pause|pauses|watch|watches|poised|rest|rests)\b/i,
  },
];

export function classifyScreenplayMotion(
  text: string,
  kind: ScreenplayBeatKind,
  parenthetical?: string
): {
  motionPreset: MotionPresetId;
  intensity: number;
  squashStretch: number;
  easing: MotionEasing;
  accentFlash: boolean;
  accentFx: BeatAccentFx;
  cameraShake: number;
} {
  const combined = `${text} ${parenthetical || ''}`;

  for (const rule of VERB_RULES) {
    if (rule.keywords.test(combined)) {
      return {
        motionPreset: rule.preset,
        intensity: rule.intensity,
        squashStretch: rule.squash,
        easing: rule.easing,
        accentFlash: Boolean(rule.flash),
        accentFx: rule.fx ?? 'none',
        cameraShake: rule.shake ?? 0,
      };
    }
  }

  if (kind === 'sfx') {
    const isHeavy = /boom|crash|hit|slam|thunder|blast|impact|explosion|snap|thud/i.test(text);
    const isCharge = /hum|charge|glow|aura|chime|magic|sparkle/i.test(text);
    return {
      motionPreset: isHeavy ? 'hit-recoil' : isCharge ? 'charge-powerup' : 'attack-lunge',
      intensity: isHeavy ? 1.35 : 1.15,
      squashStretch: 1.15,
      easing: 'snappy',
      accentFlash: isHeavy,
      accentFx: isCharge ? 'aura' : 'shockwave',
      cameraShake: isHeavy ? 0.85 : 0.35,
    };
  }

  if (kind === 'dialogue') {
    const shouty = /shout|yell|roar|scream|angry|fierce|command|excited/i.test(combined) || /!/.test(text);
    const whisper = /whisper|soft|quiet|calm|sad|sigh/i.test(combined);
    return {
      motionPreset: shouty ? 'victory-hop' : 'talk-emote',
      intensity: shouty ? 1.15 : whisper ? 0.7 : 0.95,
      squashStretch: shouty ? 1.1 : whisper ? 0.6 : 0.9,
      easing: shouty ? 'elastic' : 'smooth',
      accentFlash: false,
      accentFx: 'speech-bubble',
      cameraShake: shouty ? 0.15 : 0,
    };
  }

  return {
    motionPreset: 'idle-breathe',
    intensity: 0.9,
    squashStretch: 0.85,
    easing: 'smooth',
    accentFlash: false,
    accentFx: 'none',
    cameraShake: 0,
  };
}

/**
 * Converts casual story prose ("A knight leaps over flames and yells Look out!")
 * into structured Fountain screenplay beats cleanly on the client.
 */
export function storyProseToFountain(prose: string): string {
  const clean = prose.trim();
  if (!clean) return SCREENPLAY_STARTERS[0].script;

  // Split by sentences (including sentences ending inside quotes like `"Watch out!" Next...`)
  const sentences = clean
    .replace(/\r\n/g, '\n')
    .split(/(?<=[.!?]["']?)\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const lines: string[] = ['TITLE: STORYBOARD CUT', 'EXT. STAGE - DAY', ''];
  const sfxPattern = /\b(boom|crashes?|crashed|slam(?:s|med)?|explo(?:de|des|ded|sion)|blast(?:s|ed)?|thunder|lightning|slash(?:es|ed)?|strike(?:s|d)?|hit(?:s)?|charge(?:s|d)?)\b/i;

  for (const s of sentences) {
    const quoteMatch = s.match(/^(.*?)[,:]?\s*"([^"]+)"(.*)$/);
    if (quoteMatch) {
      const lead = quoteMatch[1].trim();
      const spoken = quoteMatch[2].trim();
      const trail = quoteMatch[3].trim();
      const speakerMatch = lead.match(/\b([A-Z][a-zA-Z]{2,15})\b/);
      const speaker = (speakerMatch ? speakerMatch[1] : 'HERO').toUpperCase();
      if (lead) lines.push(lead.endsWith('.') ? lead : `${lead}.`, '');
      lines.push(speaker);
      if (/shout|yell|roar|scream|loud/i.test(lead) || /!$/.test(spoken)) {
        lines.push('(shouting)');
      } else if (/whisper|soft|quiet/i.test(lead)) {
        lines.push('(whispering)');
      }
      lines.push(spoken, '');
      if (trail) {
        lines.push(trail, '');
        if (sfxPattern.test(trail)) {
          lines.push('[SFX: IMPACT WHOOSH]', '');
        }
      }
      continue;
    }

    lines.push(s, '');
    if (sfxPattern.test(s)) {
      lines.push('[SFX: IMPACT WHOOSH]', '');
    }
  }

  return lines.join('\n').trim();
}

function estimateBeatDurationSec(kind: ScreenplayBeatKind, text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (kind === 'sfx') {
    return clamp(0.65 + words * 0.12, 0.6, 1.4);
  }
  if (kind === 'dialogue') {
    return clamp(0.9 + words * 0.36, 1.0, 4.2);
  }
  if (kind === 'scene') {
    return 0.75;
  }
  return clamp(0.85 + words * 0.14, 0.8, 3.0);
}

function isCueCharacterLine(line: string, nextLine?: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 36) return false;
  if (/^(INT\.|EXT\.|INT\/EXT\.|I\/E\b|TITLE:|FADE\s|CUT\sTO:)/i.test(trimmed)) return false;
  if (/^\[.*\]$/.test(trimmed) || /^SFX:/i.test(trimmed)) return false;
  const isAllCapsName =
    trimmed === trimmed.toUpperCase() &&
    /[A-Z]/.test(trimmed) &&
    !/[.!?]$/.test(trimmed) &&
    trimmed.split(/\s+/).length <= 4;
  return isAllCapsName && Boolean(nextLine && nextLine.trim().length > 0);
}

function stripFdxXmlIfNeeded(raw: string): string {
  if (!raw.includes('<FinalDraft') && !raw.includes('<Paragraph')) return raw;
  const paragraphs: string[] = [];
  const regex = /<Paragraph[^>]*Type="([^"]*)"[^>]*>([\s\S]*?)<\/Paragraph>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    const pType = match[1];
    const text = match[2]
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    if (pType.toLowerCase() === 'character') {
      paragraphs.push(text.toUpperCase());
    } else {
      paragraphs.push(text);
    }
  }
  return paragraphs.length > 0 ? paragraphs.join('\n') : raw.replace(/<[^>]+>/g, ' ');
}

export function parseScreenplayScript(rawInput: string, fps = 12): ParsedScreenplay {
  const normalizedInput = stripFdxXmlIfNeeded(rawInput).replace(/\r\n/g, '\n');
  const rawLines = normalizedInput.split('\n');
  const safeFps = clamp(Math.round(fps || 12), 4, 30);

  let title = 'Untitled Scene';
  let scenesCount = 0;
  const speakerSet = new Set<string>();
  const beats: ScreenplayBeat[] = [];
  let cursorTime = 0;

  let i = 0;
  while (i < rawLines.length) {
    const line = rawLines[i].trim();
    if (!line) {
      i++;
      continue;
    }

    if (/^TITLE:\s*(.+)$/i.test(line)) {
      title = line.replace(/^TITLE:\s*/i, '').trim() || title;
      i++;
      continue;
    }

    if (/^(INT\.|EXT\.|INT\/EXT\.|INT\.\/EXT\.|I\/E\b)/i.test(line)) {
      scenesCount++;
      const durationSec = estimateBeatDurationSec('scene', line);
      const frameCount = Math.max(3, Math.round(durationSec * safeFps));
      const motion = classifyScreenplayMotion(line, 'scene');
      beats.push({
        id: `beat_${beats.length + 1}`,
        index: beats.length,
        kind: 'scene',
        text: line,
        ...motion,
        durationSec,
        frameCount,
        startTimeSec: cursorTime,
        endTimeSec: cursorTime + durationSec,
      });
      cursorTime += durationSec;
      i++;
      continue;
    }

    if (/^(\[.*\]|SFX:\s*.+|\*[^*]+\*)$/i.test(line)) {
      const cleanSfx = line.replace(/^\[|\]$/g, '').replace(/^SFX:\s*/i, '').replace(/^\*|\*$/g, '').trim();
      const durationSec = estimateBeatDurationSec('sfx', cleanSfx);
      const frameCount = Math.max(4, Math.round(durationSec * safeFps));
      const motion = classifyScreenplayMotion(cleanSfx, 'sfx');
      beats.push({
        id: `beat_${beats.length + 1}`,
        index: beats.length,
        kind: 'sfx',
        text: cleanSfx,
        ...motion,
        durationSec,
        frameCount,
        startTimeSec: cursorTime,
        endTimeSec: cursorTime + durationSec,
      });
      cursorTime += durationSec;
      i++;
      continue;
    }

    if (isCueCharacterLine(line, rawLines[i + 1])) {
      const speaker = line.replace(/\s*\([^)]*\)\s*$/, '').trim();
      speakerSet.add(speaker);
      i++;

      let parenthetical: string | undefined;
      const dialogueParts: string[] = [];

      while (i < rawLines.length) {
        const sub = rawLines[i].trim();
        if (!sub) break;
        if (/^\(.*\)$/.test(sub) && !parenthetical) {
          parenthetical = sub.slice(1, -1).trim();
        } else if (/^(\[.*\]|SFX:)/i.test(sub)) {
          break;
        } else {
          dialogueParts.push(sub);
        }
        i++;
      }

      const dialogueText = dialogueParts.join(' ').trim();
      if (dialogueText) {
        const durationSec = estimateBeatDurationSec('dialogue', dialogueText);
        const frameCount = Math.max(5, Math.round(durationSec * safeFps));
        const motion = classifyScreenplayMotion(dialogueText, 'dialogue', parenthetical);
        beats.push({
          id: `beat_${beats.length + 1}`,
          index: beats.length,
          kind: 'dialogue',
          speaker,
          parenthetical,
          text: dialogueText,
          ...motion,
          durationSec,
          frameCount,
          startTimeSec: cursorTime,
          endTimeSec: cursorTime + durationSec,
        });
        cursorTime += durationSec;
      }
      continue;
    }

    const actionLines: string[] = [line];
    i++;
    while (i < rawLines.length) {
      const next = rawLines[i].trim();
      if (
        !next ||
        /^(TITLE:|INT\.|EXT\.|INT\/EXT\.|I\/E\b|\[.*\]|SFX:)/i.test(next) ||
        isCueCharacterLine(next, rawLines[i + 1])
      ) {
        break;
      }
      actionLines.push(next);
      i++;
    }

    const actionText = actionLines.join(' ').trim();
    const durationSec = estimateBeatDurationSec('action', actionText);
    const frameCount = Math.max(5, Math.round(durationSec * safeFps));
    const motion = classifyScreenplayMotion(actionText, 'action');
    beats.push({
      id: `beat_${beats.length + 1}`,
      index: beats.length,
      kind: 'action',
      text: actionText,
      ...motion,
      durationSec,
      frameCount,
      startTimeSec: cursorTime,
      endTimeSec: cursorTime + durationSec,
    });
    cursorTime += durationSec;
  }

  return {
    title,
    scenesCount,
    speakers: Array.from(speakerSet),
    beats,
    totalDurationSec: Number(cursorTime.toFixed(2)),
  };
}

export interface AudioFrameFeature {
  frameIndex: number;
  timeSec: number;
  rms: number; // 0..1 normalized
  peak: number; // 0..1
  brightness: number; // 0..1 ZCR spectral brightness proxy
  isOnset: boolean;
  viseme: 'rest' | 'closed' | 'mid' | 'open';
}

export function evaluateDirectorPose(options: {
  frameIndex: number;
  totalFrames: number;
  beat: ScreenplayBeat | null;
  beatLocalIndex: number;
  beatFrameCount: number;
  audioFeature?: AudioFrameFeature | null;
  nextAudioIsOnset?: boolean;
  reactivity: number;
  squashAmount: number;
  flashOnPeak: boolean;
  enableActingFx?: boolean;
  enableCameraShake?: boolean;
}): DirectorFramePose {
  const {
    frameIndex,
    totalFrames,
    beat,
    beatLocalIndex,
    beatFrameCount,
    audioFeature,
    nextAudioIsOnset,
    reactivity,
    squashAmount,
    flashOnPeak,
    enableActingFx = true,
    enableCameraShake = true,
  } = options;

  const preset: MotionPresetId = beat?.motionPreset ?? 'idle-breathe';
  const baseIntensity = (beat?.intensity ?? 0.9) * clamp(reactivity, 0.2, 2.0);
  const baseSquash = (beat?.squashStretch ?? 0.9) * clamp(squashAmount, 0, 1.5);
  const basePose = evaluateMotionPose(
    beat ? beatLocalIndex : frameIndex,
    beat ? Math.max(2, beatFrameCount) : Math.max(2, totalFrames),
    {
      preset,
      intensity: baseIntensity,
      squashStretch: baseSquash,
      secondaryTilt: 0.9,
      easing: beat?.easing ?? 'smooth',
      smearFrames: true,
    }
  );

  const rms = audioFeature?.rms ?? 0;
  const peak = audioFeature?.peak ?? 0;
  const isOnset = audioFeature?.isOnset ?? false;
  const viseme =
    audioFeature?.viseme ??
    (beat?.kind === 'dialogue' ? (frameIndex % 3 === 0 ? 'open' : frameIndex % 3 === 1 ? 'mid' : 'closed') : 'rest');

  let mouthOpenRatio =
    viseme === 'open' ? clamp(0.65 + rms * 0.35, 0.65, 1) : viseme === 'mid' ? 0.45 : viseme === 'closed' ? 0.16 : 0;

  // Natural Pixar periodic eye blink (during low-energy idle / settle beat)
  const blinkCycle = frameIndex % 26;
  const eyeBlink = enableActingFx && !isOnset && rms < 0.35 && (blinkCycle === 22 || blinkCycle === 23);

  let tyRatio = basePose.tyRatio;
  let txRatio = basePose.txRatio;
  let sy = basePose.sy;
  let sx = basePose.sx;
  let rotationDeg = basePose.rotationDeg;
  let skewXDeg = basePose.skewXDeg;
  let flashAmount = basePose.flashAmount;
  let smearDeltaXRatio = basePose.smearDeltaXRatio;
  let smearDeltaYRatio = basePose.smearDeltaYRatio;
  let phaseLabel = basePose.phaseLabel;
  let hold = basePose.hold;
  let cameraShakeXRatio = 0;
  let cameraShakeYRatio = 0;
  let accentFx: BeatAccentFx = beat?.accentFx ?? 'none';
  let accentStrength = 0;

  if (audioFeature) {
    const reactAmp = clamp(reactivity, 0.2, 2.0);
    if (isOnset) {
      const isBassHit = audioFeature.brightness < 0.35;
      const targetSy = isBassHit
        ? clamp(1 - 0.26 * reactAmp * clamp(squashAmount, 0.2, 1.5), 0.62, 1.2)
        : clamp(1 + 0.24 * reactAmp * clamp(squashAmount, 0.2, 1.5), 0.8, 1.45);
      const scaled = computeVolumePreservingScale(targetSy, squashAmount);
      sx = lerp(sx, scaled.sx, 0.72);
      sy = lerp(sy, scaled.sy, 0.72);
      tyRatio += isBassHit ? 0.02 : -0.14 * reactAmp * audioFeature.peak;
      rotationDeg += (frameIndex % 2 === 0 ? 1 : -1) * 8 * reactAmp * audioFeature.peak;
      skewXDeg += (frameIndex % 2 === 0 ? 6 : -6) * reactAmp;
      smearDeltaYRatio = isBassHit ? smearDeltaYRatio : 0.08 * reactAmp;
      if (flashOnPeak && (audioFeature.peak > 0.72 || beat?.accentFlash)) {
        flashAmount = Math.max(flashAmount, 0.68);
      }
      if (enableCameraShake) {
        const shakePow = clamp((beat?.cameraShake ?? 0.5) * audioFeature.peak * reactAmp, 0, 1.2);
        cameraShakeXRatio = (frameIndex % 2 === 0 ? 1 : -1) * 0.065 * shakePow;
        cameraShakeYRatio = (frameIndex % 3 === 0 ? -1 : 1) * 0.045 * shakePow;
      }
      if (enableActingFx && accentFx === 'none') {
        accentFx = isBassHit ? 'shockwave' : 'aura';
      }
      accentStrength = clamp(0.55 + audioFeature.peak * 0.45, 0, 1);
      phaseLabel = isBassHit ? 'Beat Impact' : 'Accent Peak';
      hold = 1;
    } else if (nextAudioIsOnset) {
      const dip = computeVolumePreservingScale(clamp(1 - 0.14 * reactAmp, 0.75, 1), squashAmount);
      sx = lerp(sx, dip.sx, 0.55);
      sy = lerp(sy, dip.sy, 0.55);
      tyRatio += 0.02;
      phaseLabel = 'Anticipate Beat';
    } else if (rms > 0.14) {
      const vowelStretch =
        viseme === 'open' ? 1 + 0.13 * reactAmp : viseme === 'mid' ? 1 + 0.06 * reactAmp : 0.96;
      const talkScale = computeVolumePreservingScale(vowelStretch, squashAmount);
      sx = lerp(sx, talkScale.sx, 0.5);
      sy = lerp(sy, talkScale.sy, 0.5);
      tyRatio -= rms * 0.09 * reactAmp;
      rotationDeg += Math.sin(frameIndex * 0.9) * 4.5 * rms * reactAmp;
      if (enableActingFx && accentFx === 'aura') {
        accentStrength = clamp(rms * 0.85, 0, 1);
      } else if (enableActingFx && viseme === 'open' && beat?.kind === 'dialogue') {
        accentFx = 'speech-bubble';
        accentStrength = clamp(rms, 0.35, 1);
      }
      phaseLabel =
        viseme === 'open' ? 'Syllable Open' : viseme === 'mid' ? 'Speak' : basePose.phaseLabel;
    }
  } else if (beat?.kind === 'dialogue') {
    const cycle = frameIndex % 4;
    const talkSy = cycle === 1 ? 1.09 : cycle === 2 ? 0.96 : 1.03;
    const talkScale = computeVolumePreservingScale(talkSy, squashAmount);
    sx = lerp(sx, talkScale.sx, 0.45);
    sy = lerp(sy, talkScale.sy, 0.45);
    mouthOpenRatio = cycle === 1 ? 0.85 : cycle === 2 ? 0.2 : 0.5;
    if (enableActingFx && cycle === 1) {
      accentFx = beat.accentFx === 'none' ? 'speech-bubble' : beat.accentFx;
      accentStrength = 0.72;
    }
    phaseLabel = cycle === 1 ? 'Dialogue Peak' : 'Speak';
  } else if (beat?.accentFlash && beatLocalIndex === Math.min(2, Math.floor(beatFrameCount / 3))) {
    flashAmount = Math.max(flashAmount, 0.72);
    if (enableCameraShake) {
      const shakePow = clamp(beat.cameraShake || 0.7, 0, 1.2);
      cameraShakeXRatio = 0.06 * shakePow;
      cameraShakeYRatio = -0.04 * shakePow;
    }
    if (enableActingFx) {
      accentStrength = 0.9;
    }
    phaseLabel = 'SFX Strike';
  } else if (enableActingFx && beat?.accentFx === 'aura') {
    accentStrength = 0.55;
  }

  return {
    ...basePose,
    frameIndex,
    phaseLabel,
    txRatio: txRatio + cameraShakeXRatio,
    tyRatio: tyRatio + cameraShakeYRatio,
    sx: clamp(sx, 0.55, 1.65),
    sy: clamp(sy, 0.55, 1.65),
    rotationDeg: clamp(rotationDeg, -28, 28),
    skewXDeg: clamp(skewXDeg, -22, 22),
    flashAmount: clamp(flashAmount, 0, 1),
    smearDeltaXRatio,
    smearDeltaYRatio,
    hold,
    beatId: beat?.id ?? null,
    beatLabel: beat ? `${beat.speaker ? `${beat.speaker}: ` : ''}${beat.motionPreset}` : 'audio-sync',
    audioRms: rms,
    audioPeak: peak,
    isAudioOnset: isOnset,
    viseme,
    mouthOpenRatio: clamp(mouthOpenRatio, 0, 1),
    eyeBlink,
    cameraShakeXRatio,
    cameraShakeYRatio,
    accentFx: enableActingFx ? accentFx : 'none',
    accentStrength: enableActingFx ? accentStrength : 0,
  };
}

export function buildDirectorTimelineSchedule(options: {
  beats: ScreenplayBeat[];
  audioFrames: AudioFrameFeature[];
  fps: number;
  maxFrames?: number;
  mode: 'combined' | 'script-only' | 'audio-only';
  reactivity: number;
  squashAmount: number;
  flashOnPeak: boolean;
  enableActingFx?: boolean;
  enableCameraShake?: boolean;
}): DirectorFramePose[] {
  const {
    beats,
    audioFrames,
    fps,
    maxFrames = 72,
    mode,
    reactivity,
    squashAmount,
    flashOnPeak,
    enableActingFx = true,
    enableCameraShake = true,
  } = options;

  const safeFps = clamp(Math.round(fps || 12), 4, 30);

  let targetFrameCount = 0;
  if (mode === 'audio-only' && audioFrames.length > 0) {
    targetFrameCount = audioFrames.length;
  } else if (mode === 'script-only') {
    const scriptTotal = beats.reduce((acc, b) => acc + b.frameCount, 0);
    targetFrameCount = scriptTotal > 0 ? scriptTotal : 12;
  } else {
    const scriptTotal = beats.reduce((acc, b) => acc + b.frameCount, 0);
    if (audioFrames.length > 0) {
      targetFrameCount = audioFrames.length;
    } else {
      targetFrameCount = scriptTotal > 0 ? scriptTotal : 12;
    }
  }

  targetFrameCount = clamp(targetFrameCount, 4, maxFrames);

  const scriptTotalDuration = beats.reduce((acc, b) => acc + b.durationSec, 0) || 1;
  const totalDurSec =
    mode !== 'script-only' && audioFrames.length > 0
      ? audioFrames.length / safeFps
      : scriptTotalDuration;

  const poses: DirectorFramePose[] = [];
  for (let i = 0; i < targetFrameCount; i++) {
    const timeSec = i / safeFps;
    const progress = targetFrameCount > 1 ? i / targetFrameCount : 0;

    let activeBeat: ScreenplayBeat | null = null;
    let beatLocalIdx = i;
    let beatSpanFrames = targetFrameCount;

    if (mode !== 'audio-only' && beats.length > 0) {
      const targetScriptTime = progress * scriptTotalDuration;
      for (const b of beats) {
        if (targetScriptTime >= b.startTimeSec && targetScriptTime <= b.endTimeSec) {
          activeBeat = b;
          const bFraction =
            b.durationSec > 0 ? (targetScriptTime - b.startTimeSec) / b.durationSec : 0;
          beatSpanFrames = Math.max(2, Math.round((b.durationSec / scriptTotalDuration) * targetFrameCount));
          beatLocalIdx = Math.min(beatSpanFrames - 1, Math.floor(bFraction * beatSpanFrames));
          break;
        }
      }
      if (!activeBeat) activeBeat = beats[beats.length - 1];
    }

    const audioFeat =
      mode !== 'script-only' && audioFrames.length > 0
        ? audioFrames[Math.min(audioFrames.length - 1, Math.floor((timeSec / Math.max(0.01, totalDurSec)) * audioFrames.length))]
        : null;
    const nextAudioFeat =
      mode !== 'script-only' && audioFrames.length > 0 && i + 1 < audioFrames.length
        ? audioFrames[i + 1]
        : null;

    poses.push(
      evaluateDirectorPose({
        frameIndex: i,
        totalFrames: targetFrameCount,
        beat: activeBeat,
        beatLocalIndex: beatLocalIdx,
        beatFrameCount: beatSpanFrames,
        audioFeature: audioFeat,
        nextAudioIsOnset: Boolean(nextAudioFeat?.isOnset),
        reactivity,
        squashAmount,
        flashOnPeak,
        enableActingFx,
        enableCameraShake,
      })
    );
  }

  return poses;
}
