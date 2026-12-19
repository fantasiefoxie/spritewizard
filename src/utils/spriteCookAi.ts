export type PalettePresetId =
  | 'none'
  | 'source-lock'
  | 'pico8'
  | 'endesga16'
  | 'dmg'
  | 'cyber-neon';

export type RgbColor = [number, number, number];

export interface PalettePreset {
  id: PalettePresetId;
  label: string;
  hexColors: string[];
  rgbColors: RgbColor[];
}

function toRgbList(hexes: string[]): RgbColor[] {
  return hexes.map((h) => {
    const clean = h.replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
    ];
  });
}

const PICO8_HEX = [
  '#000000', '#1d2b53', '#7e2553', '#008751',
  '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8',
  '#ff004d', '#ffa300', '#ffec27', '#00e436',
  '#29adff', '#83769c', '#ff77a8', '#ffccaa',
];

const DMG_HEX = ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'];

const ENDESGA16_HEX = [
  '#181425', '#262b44', '#3a4466', '#5a6988',
  '#8b9bb4', '#ffffff', '#e43b44', '#f77622',
  '#feae34', '#fee761', '#63c74d', '#2ce8f5',
  '#0095e9', '#124e89', '#b55088', '#f6757a',
];

const CYBER_NEON_HEX = [
  '#090d16', '#161f33', '#273654', '#e2e8f0',
  '#22d3ee', '#38bdf8', '#818cf8', '#c084fc',
  '#f472b6', '#fbbf24', '#34d399', '#fb7185',
];

export const PALETTE_PRESETS: PalettePreset[] = [
  { id: 'none', label: 'Off (Full Color)', hexColors: [], rgbColors: [] },
  { id: 'source-lock', label: 'Lock Source Palette', hexColors: [], rgbColors: [] },
  { id: 'pico8', label: 'PICO-8 (16)', hexColors: PICO8_HEX, rgbColors: toRgbList(PICO8_HEX) },
  { id: 'endesga16', label: 'Endesga Studio (16)', hexColors: ENDESGA16_HEX, rgbColors: toRgbList(ENDESGA16_HEX) },
  { id: 'dmg', label: 'GameBoy DMG (4)', hexColors: DMG_HEX, rgbColors: toRgbList(DMG_HEX) },
  { id: 'cyber-neon', label: 'Cyber Neon (12)', hexColors: CYBER_NEON_HEX, rgbColors: toRgbList(CYBER_NEON_HEX) },
];

export function getPresetRgbPalette(id: PalettePresetId): RgbColor[] {
  return PALETTE_PRESETS.find((p) => p.id === id)?.rgbColors ?? [];
}

/**
 * Extracts dominant opaque RGB colors from an RGBA buffer (used by Palette Lock).
 */
export function extractPaletteFromRgba(
  data: Uint8ClampedArray,
  maxColors = 24
): RgbColor[] {
  const counts = new Map<number, { rgb: RgbColor; count: number }>();

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 96) continue;
    // Slight 4-bit bucket merge prevents tiny AA noise from exploding palette count
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    const existing = counts.get(key);
    if (existing) {
      existing.count++;
    } else {
      counts.set(key, { rgb: [r, g, b], count: 1 });
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, Math.max(1, maxColors))
    .map((entry) => entry.rgb);
}

/**
 * Snaps every opaque pixel in-place to the nearest color in the locked palette
 * and crisp-thresholds semi-transparent fringe pixels for game-ready pixel output.
 */
export function quantizeRgbaToPalette(
  data: Uint8ClampedArray,
  palette: RgbColor[]
): Uint8ClampedArray {
  if (palette.length === 0) return data;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 64) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 0;
      continue;
    }

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    let bestDist = Infinity;
    let bestColor = palette[0];

    for (let p = 0; p < palette.length; p++) {
      const pr = palette[p][0];
      const pg = palette[p][1];
      const pb = palette[p][2];
      // Weighted perceptual distance
      const dr = r - pr;
      const dg = g - pg;
      const db = b - pb;
      const dist = dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
      if (dist < bestDist) {
        bestDist = dist;
        bestColor = palette[p];
        if (dist === 0) break;
      }
    }

    data[i] = bestColor[0];
    data[i + 1] = bestColor[1];
    data[i + 2] = bestColor[2];
    data[i + 3] = 255;
  }

  return data;
}

export interface StackLayerTransform {
  layerIndex: number;
  offsetX: number;
  offsetY: number;
  scale: number;
  shadeAlpha: number;
}

/**
 * Computes pseudo-3D Sprite Stack depth layers ordered back-to-front.
 * Inspired by @asynkimo / SpriteCook sprite stacking projection.
 */
export function computeSpriteStackLayers(
  depthLayers: number,
  yawDeg: number,
  tiltPitch = 0.72
): StackLayerTransform[] {
  const count = Math.max(1, Math.min(16, Math.round(depthLayers)));
  const rad = (yawDeg * Math.PI) / 180;
  const dirX = Math.sin(rad);
  const dirY = Math.cos(rad) * 0.28 - tiltPitch;

  const layers: StackLayerTransform[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 1 : i / (count - 1); // 0 = base, 1 = top cap
    const lift = (i - (count - 1) * 0.5) * 1.15;
    layers.push({
      layerIndex: i,
      offsetX: Number((dirX * i * 0.45).toFixed(2)),
      offsetY: Number((dirY * lift).toFixed(2)),
      scale: Number((0.97 + t * 0.03).toFixed(3)),
      shadeAlpha: Number((0.38 + t * 0.62).toFixed(3)),
    });
  }
  return layers;
}

/**
 * Computes discrete multi-direction turnaround yaw angle (4 / 8 / 16 / 32 dirs).
 */
export function evaluateMultiDirectionYawDeg(
  frameIndex: number,
  totalFrames: number,
  directions: 4 | 8 | 16 | 32 = 8
): number {
  const safeTotal = Math.max(1, totalFrames);
  const step = Math.floor(((frameIndex % safeTotal) / safeTotal) * directions);
  return Math.round((step * 360) / directions) % 360;
}

export interface DirectedScriptPackage {
  script: string;
  suggestedPalette: PalettePresetId;
  suggestedStackDepth: number;
  notes: string;
}

/**
 * SpriteCook-inspired AI Director Choreographer (Zero-key deterministic engine + AI prompt builder).
 * Turns short creative concepts or existing prose into kinetic Fountain scripts with style recommendations.
 */
export function choreographStoryPromptOffline(concept: string): DirectedScriptPackage {
  const raw = concept.trim();
  const lower = raw.toLowerCase();

  let suggestedPalette: PalettePresetId = 'source-lock';
  if (/retro|pico|8bit|8-bit|arcade|slime|dungeon/.test(lower)) suggestedPalette = 'pico8';
  else if (/gameboy|dmg|monochrome|classic|handheld/.test(lower)) suggestedPalette = 'dmg';
  else if (/cyber|neon|laser|mech|sci-fi|synth|boss|blade/.test(lower)) suggestedPalette = 'cyber-neon';

  const suggestedStackDepth = /3d|stack|voxel|spin|car|ship|turntable|tank|orbit|topdown|top-down/.test(
    lower
  )
    ? 8
    : 0;

  // Extract subject name cleanly
  const subjectMatch = raw.match(/\b(knight|slime|wizard|mage|ninja|robot|mech|hero|dragon|goblin|hunter|ship|car)\b/i);
  const actor = subjectMatch ? subjectMatch[1].toUpperCase() : 'HERO';

  // If already Fountain formatted, enrich cues with missing SFX & dialogue energy
  if (/^(INT\.|EXT\.|TITLE:)/im.test(raw)) {
    return {
      script: raw,
      suggestedPalette,
      suggestedStackDepth,
      notes: `Kept Fountain structure with ${suggestedPalette} lock`,
    };
  }

  const lines: string[] = [
    `TITLE: ${actor} STUDIO SEQUENCE`,
    /space|neon|cyber|lab|arena/i.test(raw) ? 'INT. NEON ARENA - NIGHT' : 'EXT. PIXEL STAGE - DAY',
    '',
  ];

  if (!raw) {
    lines.push(
      `${actor} breathes steadily, scanning the horizon.`,
      '',
      '[SFX: POWER CHARGE HUM]',
      '',
      actor,
      '(shouting)',
      'Lock and roll!',
      '',
      `${actor} leaps skyward and unleashes a sweeping slash!`,
      '',
      '[SFX: IMPACT SHOCKWAVE]'
    );
  } else {
    const clauses = raw
      .split(/(?<=[.!?])\s+|\s*,\s*(?:then|and)\s+|\s+(?:then|and)\s+(?=\w)/i)
      .map((c) => c.trim())
      .filter(Boolean);

    let addedDialogue = false;
    clauses.forEach((clause, idx) => {
      const cap = clause.charAt(0).toUpperCase() + clause.slice(1);
      const formatted = /[.!?]$/.test(cap) ? cap : `${cap}.`;
      lines.push(formatted, '');

      if (/\b(slash(?:es|ed|ing)?|strike(?:s|d)?|blast(?:s|ed)?|crash(?:es|ed)?|hit(?:s)?|boom|explode(?:s|d)?|smash(?:es|ed)?|punch(?:es|ed)?|shoot(?:s)?|kick(?:s|ed)?)\b/i.test(clause)) {
        lines.push('[SFX: IMPACT CRASH]', '');
      } else if (/\b(spin(?:s|ning)?|twirl(?:s|ed|ing)?|turn(?:s|ed)?|drift(?:s|ed)?|orbit(?:s|ed)?|charge(?:s|d)?|glow(?:s|ed)?|cast(?:s)?)\b/i.test(clause)) {
        lines.push('[SFX: ENERGY AURA HUM]', '');
      }

      if (idx === 0 && !/".*"/.test(clause) && clauses.length >= 1) {
        lines.push(actor, '(determined)', 'Ready to strike!', '');
        addedDialogue = true;
      }
    });

    if (!addedDialogue && !lines.some((l) => l.startsWith('[SFX:'))) {
      lines.push('[SFX: POWER SURGE]', '');
    }
  }

  return {
    script: lines.join('\n').trim(),
    suggestedPalette,
    suggestedStackDepth,
    notes: `Directed for ${actor} with ${suggestedPalette === 'source-lock' ? 'Source Palette Lock' : suggestedPalette.toUpperCase()}`,
  };
}

/**
 * Ensures Fountain scripts returned by LLMs always have clean newline separation
 * between TITLE:, INT./EXT. headers, [SFX: ...], character cues, and action lines.
 */
export function normalizeFountainNewlines(rawScript: string): string {
  const cleaned = rawScript.replace(/\\n/g, '\n').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return '';

  // Already multi-line with at least 4 lines
  const existingLines = cleaned.split('\n').map((l) => l.trim()).filter(Boolean);
  if (existingLines.length >= 4) {
    return cleaned;
  }

  let out = cleaned
    // Separate TITLE: ... (matching before INT./EXT. or first sentence)
    .replace(/(TITLE:\s*[^\n]+?)\s+(?=(?:INT\.|EXT\.|INT\/EXT\.))/gi, '$1\n\n')
    // Break after scene heading like EXT. CYBER ROOFTOP - NIGHT
    .replace(/((?:INT\.|EXT\.|INT\/EXT\.)\s+[^.\n]+?\s+-\s+(?:DAY|NIGHT|DUSK|DAWN|MIDNIGHT|LATER|CONTINUOUS))\s+/gi, '$1\n\n')
    // Break before and after [SFX: ...] cues
    .replace(/\s*(\[SFX:[^\]]+\])\s*/gi, '\n\n$1\n\n')
    // Break before ALL-CAPS character cues followed by (parenthetical) or dialogue
    .replace(/\s+([A-Z][A-Z0-9 _-]{1,20})\s*(\([^)]+\))\s*/g, '\n\n$1\n$2\n')
    // Break between dialogue/action sentences when still packed onto long lines
    .replace(/([.!?])\s+(?=[A-Z])/g, '$1\n\n');

  out = out.replace(/\n{3,}/g, '\n\n').trim();
  return out;
}
