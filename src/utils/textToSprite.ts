import type { MotionPresetId } from '../types/sprite';

export type TextSpriteStyle = 'pixel-16' | 'pixel-24' | 'vector-cel';
export type SpriteArchetype =
  | 'humanoid'
  | 'slime-blob'
  | 'flying-creature'
  | 'quadruped'
  | 'item-prop';

export interface SpritePalette {
  outline: string;
  shadow: string;
  primary: string;
  highlight: string;
  accent: string;
  glow: string;
}

export interface SpriteAccessories {
  crown: boolean;
  horns: boolean;
  wizardHat: boolean;
  visor: boolean;
  cape: boolean;
  wings: boolean;
  sword: boolean;
  shield: boolean;
  staff: boolean;
  halo: boolean;
}

export interface GeneratedPixelBlueprint {
  kind: 'pixel';
  name: string;
  width: number;
  height: number;
  palette: Record<string, string>;
  rows: string[];
  recommendedMotion: MotionPresetId;
  summary: string;
}

export interface GeneratedVectorBlueprint {
  kind: 'vector';
  name: string;
  width: number;
  height: number;
  svgMarkup: string;
  recommendedMotion: MotionPresetId;
  summary: string;
}

export interface GeneratedImageBlueprint {
  kind: 'image';
  name: string;
  width: number;
  height: number;
  dataUrl: string;
  recommendedMotion: MotionPresetId;
  summary: string;
}

export type TextSpriteBlueprint =
  | GeneratedPixelBlueprint
  | GeneratedVectorBlueprint
  | GeneratedImageBlueprint;

export function hashPrompt(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function slugifyPromptName(prompt: string): string {
  const words = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 1 && !['with', 'and', 'the', 'for', 'wearing', 'holding'].includes(w))
    .slice(0, 3);
  return words.length > 0 ? words.join('_') : 'text_sprite';
}

export function inferArchetype(prompt: string): SpriteArchetype {
  const p = prompt.toLowerCase();
  if (/(slime|blob|jelly|goo|mushroom|spirit|wisp|ghost)/.test(p)) {
    return 'slime-blob';
  }
  if (/(dragon|bat|bird|owl|bee|wasp|fairy|angel|butterfly|drone|ship|ufo|jet|phoenix)/.test(p)) {
    return 'flying-creature';
  }
  if (/(wolf|fox|dog|hound|lion|tiger|horse|bear|panther|cat\b|spider|crab|beetle)/.test(p)) {
    return 'quadruped';
  }
  if (
    /(sword|katana|blade|axe|hammer|staff|wand|potion|chest|coin|gem|crystal|shield|bomb|key|apple|heart|skull|crown|orb|book)/.test(
      p
    ) &&
    !/(knight|samurai|wizard|mage|warrior|ninja|hero|paladin|king|robot|mech|girl|boy|cat|courier|goblin|orc)/.test(
      p
    )
  ) {
    return 'item-prop';
  }
  return 'humanoid';
}

export function inferRecommendedMotion(prompt: string, archetype: SpriteArchetype): MotionPresetId {
  const p = prompt.toLowerCase();
  if (/(archer|bow|crossbow|sniper|shooter|ranger|gun|rifle|blaster|turret|shoot)/.test(p)) {
    return 'bow-shoot';
  }
  if (/(throw|toss|grenade|shuriken|boomerang|flask|pitch)/.test(p)) {
    return 'throw-toss';
  }
  if (/(cast|spell|ritual|wand|staff|summon|necromancer|wizard|sorcerer|witch|cleric)/.test(p)) {
    return 'cast-spell';
  }
  if (/(powerup|power-up|aura|super saiyan|saiyan|charge|berserk)/.test(p)) {
    return 'charge-powerup';
  }
  if (/(paladin|shield|block|parry|defender|tank|aegis)/.test(p)) {
    return 'block-parry';
  }
  if (/(combo|flurry|brawler|monk|martial|fist|punch)/.test(p)) {
    return 'combo-flurry';
  }
  if (/(hammer|anvil|slam|giant|golem|crush|smash)/.test(p)) {
    return 'squash-slam';
  }
  if (/(attack|slash|strike|sword|katana|warrior|samurai|lunge|spear)/.test(p)) {
    return 'attack-lunge';
  }
  if (/(dodge|evade|roll|acrobat)/.test(p)) {
    return 'dodge-roll';
  }
  if (/(flip|somersault|ninjutsu|ninja)/.test(p)) {
    return 'double-flip';
  }
  if (/(swim|fish|mermaid|aquatic|dolphin|shark|diver|water|ocean)/.test(p)) {
    return 'swim-glide';
  }
  if (/(climb|ladder|spider|vine|mountaineer)/.test(p)) {
    return 'climb-scramble';
  }
  if (/(stealth|thief|rogue|sneak|assassin|crouch)/.test(p)) {
    return 'crouch-stealth';
  }
  if (/(portal|teleport|warp|spawn|beam|hologram)/.test(p)) {
    return 'spawn-warp';
  }
  if (/(dash|flash|lightning|courier|runner|sprint|sonic)/.test(p)) {
    return /(dash|flash|lightning)/.test(p) ? 'dash-afterimage' : 'run-sprint';
  }
  if (/(dance|disco|bard|rubber|jester|groove|party)/.test(p)) {
    return 'rubber-dance';
  }
  if (/(jump|hop|bounce|frog|slime|cheer|victory|happy)/.test(p)) {
    return archetype === 'slime-blob' ? 'jump-bounce' : 'victory-hop';
  }
  if (/(glide|parachute|wing|soar|bird|hawk|dragon|bat|bee|butterfly|glide)/.test(p)) {
    return 'glide-parachute';
  }
  if (/(float|hover|ghost|spirit|fairy|drone|ufo|angel|levitate|mage|orb|crystal)/.test(p)) {
    return 'float-hover';
  }
  if (/(dizzy|confused|stun|drunk)/.test(p)) {
    return 'dizzy-stun';
  }
  if (/(hit|shock|hurt|bomb)/.test(p)) {
    return 'hit-recoil';
  }
  if (/(sleep|rest|sit|camp|cozy|nap)/.test(p)) {
    return 'sit-rest';
  }
  if (/(run|wolf|fox|trot|walk|hound|horse)/.test(p)) {
    return 'walk-hop';
  }
  if (/(spin|coin|turntable|gem|chest)/.test(p)) {
    return 'turntable-spin';
  }
  if (archetype === 'flying-creature') return 'float-hover';
  if (archetype === 'slime-blob') return 'jump-bounce';
  return 'idle-breathe';
}

const PALETTE_THEMES: Array<{ regex: RegExp; palette: SpritePalette }> = [
  {
    regex: /(fire|lava|flame|crimson|red|ruby|magma|phoenix|demon|blood)/,
    palette: {
      outline: '#1e0b16',
      shadow: '#9f1239',
      primary: '#ef4444',
      highlight: '#fca5a5',
      accent: '#f97316',
      glow: '#fde047',
    },
  },
  {
    regex: /(ice|frost|cyan|glacial|aqua|snow|water|ocean|blue|sapphire|cobalt)/,
    palette: {
      outline: '#081c3a',
      shadow: '#1d4ed8',
      primary: '#3b82f6',
      highlight: '#93c5fd',
      accent: '#06b6d4',
      glow: '#67e8f9',
    },
  },
  {
    regex: /(emerald|green|poison|acid|forest|slime|goblin|jade|leaf|nature)/,
    palette: {
      outline: '#052e16',
      shadow: '#047857',
      primary: '#10b981',
      highlight: '#6ee7b7',
      accent: '#a3e635',
      glow: '#fef08a',
    },
  },
  {
    regex: /(gold|royal|holy|amber|sun|yellow|paladin|crown|treasure|coin)/,
    palette: {
      outline: '#271706',
      shadow: '#b45309',
      primary: '#f59e0b',
      highlight: '#fde68a',
      accent: '#ef4444',
      glow: '#fef9c3',
    },
  },
  {
    regex: /(shadow|void|purple|violet|arcane|dark|witch|sorcerer|indigo|magic)/,
    palette: {
      outline: '#120826',
      shadow: '#5b21b6',
      primary: '#8b5cf6',
      highlight: '#c4b5fd',
      accent: '#ec4899',
      glow: '#38bdf8',
    },
  },
  {
    regex: /(cyber|neon|magenta|pink|synth|laser|futuristic|robot|mech)/,
    palette: {
      outline: '#0f172a',
      shadow: '#3730a3',
      primary: '#6366f1',
      highlight: '#a5b4fc',
      accent: '#f43f5e',
      glow: '#22d3ee',
    },
  },
];

export function extractPaletteFromPrompt(prompt: string, seedOffset = 0): SpritePalette {
  const lower = prompt.toLowerCase();
  for (const entry of PALETTE_THEMES) {
    if (entry.regex.test(lower)) {
      return entry.palette;
    }
  }
  const idx = (hashPrompt(lower) + seedOffset) % PALETTE_THEMES.length;
  return PALETTE_THEMES[idx].palette;
}

export function extractAccessories(prompt: string): SpriteAccessories {
  const p = prompt.toLowerCase();
  return {
    crown: /(crown|king|queen|royal|prince|emperor)/.test(p),
    horns: /(horn|demon|devil|dragon|imp|goblin|boss|oni)/.test(p),
    wizardHat: /(wizard|mage|witch|sorcerer|hat)/.test(p),
    visor: /(visor|cyber|robot|mech|astronaut|courier|sci-fi|goggles)/.test(p),
    cape: /(cape|cloak|vampire|hero|knight|paladin|royal)/.test(p),
    wings: /(wing|angel|dragon|fairy|bat|phoenix|bird|owl)/.test(p),
    sword: /(sword|katana|blade|knight|samurai|warrior|paladin)/.test(p),
    shield: /(shield|guardian|paladin|tank|knight)/.test(p),
    staff: /(staff|wand|wizard|mage|sorcerer|witch|necromancer)/.test(p),
    halo: /(halo|angel|holy|celestial|seraph)/.test(p),
  };
}

function buildGrid(size: number): string[][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => '.'));
}

function plotSym(grid: string[][], x: number, y: number, ch: string) {
  const size = grid.length;
  if (y < 0 || y >= size) return;
  if (x >= 0 && x < size) grid[y][x] = ch;
  const mx = size - 1 - x;
  if (mx >= 0 && mx < size) grid[y][mx] = ch;
}

function plot(grid: string[][], x: number, y: number, ch: string) {
  const size = grid.length;
  if (y >= 0 && y < size && x >= 0 && x < size) {
    grid[y][x] = ch;
  }
}

function applyOutlinePass(grid: string[][], outlineChar = 'K'): string[][] {
  const size = grid.length;
  const copy = grid.map((r) => [...r]);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (grid[y][x] !== '.') continue;
      const touchesFill =
        (x > 0 && grid[y][x - 1] !== '.') ||
        (x < size - 1 && grid[y][x + 1] !== '.') ||
        (y > 0 && grid[y - 1][x] !== '.') ||
        (y < size - 1 && grid[y + 1][x] !== '.');
      if (touchesFill) {
        copy[y][x] = outlineChar;
      }
    }
  }
  return copy;
}

function synthesizePixelGrid(
  prompt: string,
  size: 16 | 24,
  seedOffset = 0
): GeneratedPixelBlueprint {
  const archetype = inferArchetype(prompt);
  const pal = extractPaletteFromPrompt(prompt, seedOffset);
  const acc = extractAccessories(prompt);
  const grid = buildGrid(size);
  const s = size / 16; // 1.0 for 16x16, 1.5 for 24x24
  const rx = (v: number) => Math.round(v * s);
  const half = Math.floor(size / 2);

  if (archetype === 'slime-blob') {
    const topY = rx(5);
    const botY = size - rx(3);
    for (let y = topY; y <= botY; y++) {
      const ny = (y - topY) / Math.max(1, botY - topY);
      const radius = Math.round(rx(2) + Math.sin(ny * Math.PI * 0.78) * rx(4.5));
      for (let x = half - radius; x < half + radius; x++) {
        const ch = ny < 0.25 ? 'H' : ny > 0.75 ? 'S' : 'P';
        plot(grid, x, y, ch);
      }
    }
    // Cute expressive eyes
    const eyeY = topY + rx(3);
    plot(grid, half - rx(2), eyeY, 'W');
    plot(grid, half + rx(1), eyeY, 'W');
    plot(grid, half - rx(2), eyeY + 1, 'K');
    plot(grid, half + rx(1), eyeY + 1, 'K');

    if (acc.crown) {
      for (let dx = -2; dx <= 2; dx++) plot(grid, half + dx, topY - 1, 'G');
      plot(grid, half - 2, topY - 2, 'G');
      plot(grid, half, topY - 2, 'G');
      plot(grid, half + 2, topY - 2, 'G');
    }
    if (acc.horns) {
      plotSym(grid, half - rx(3), topY - 1, 'A');
      plotSym(grid, half - rx(4), topY - 2, 'G');
    }
  } else if (archetype === 'flying-creature') {
    // Winged body + tail + beak/head
    const cy = half;
    for (let y = cy - rx(2); y <= cy + rx(2); y++) {
      for (let x = half - rx(3); x <= half + rx(2); x++) {
        plot(grid, x, y, y < cy ? 'H' : 'P');
      }
    }
    // Wings flaring symmetrically
    for (let i = 0; i < rx(5); i++) {
      const wx = half - rx(2) - i;
      const wy = cy - rx(1) - Math.floor(i * 0.7);
      plotSym(grid, wx, wy, i % 2 === 0 ? 'A' : 'P');
      plotSym(grid, wx, wy + 1, 'S');
      if (size === 24) plotSym(grid, wx, wy + 2, 'P');
    }
    // Glowing eye
    plot(grid, half + rx(1), cy - 1, 'G');
    plot(grid, half + rx(3), cy, 'A');
    if (acc.halo) {
      for (let dx = -2; dx <= 2; dx++) plot(grid, half + dx, cy - rx(4), 'G');
    }
  } else if (archetype === 'quadruped') {
    // Four-legged beast silhouette facing right
    const bodyY = half;
    for (let y = bodyY - rx(1); y <= bodyY + rx(2); y++) {
      for (let x = rx(4); x <= size - rx(5); x++) {
        plot(grid, x, y, y === bodyY - rx(1) ? 'H' : 'P');
      }
    }
    // Head & ears
    for (let y = bodyY - rx(4); y <= bodyY - rx(1); y++) {
      for (let x = size - rx(6); x <= size - rx(3); x++) {
        plot(grid, x, y, 'P');
      }
    }
    plot(grid, size - rx(5), bodyY - rx(5), 'A');
    plot(grid, size - rx(3), bodyY - rx(5), 'A');
    plot(grid, size - rx(3), bodyY - rx(3), 'G'); // eye
    // Legs + curved tail
    for (let ly = bodyY + rx(2); ly <= size - rx(3); ly++) {
      plot(grid, rx(5), ly, 'S');
      plot(grid, size - rx(5), ly, 'S');
    }
    plot(grid, rx(3), bodyY - rx(1), 'H');
    plot(grid, rx(2), bodyY - rx(2), 'G');
  } else if (archetype === 'item-prop') {
    const lower = prompt.toLowerCase();
    if (/(sword|katana|blade)/.test(lower)) {
      // Diagonal glowing blade
      for (let i = 0; i < rx(9); i++) {
        const bx = rx(4) + i;
        const by = size - rx(4) - i;
        plot(grid, bx, by, i % 2 === 0 ? 'H' : 'G');
        plot(grid, bx - 1, by, 'P');
      }
      // Crossguard & pommel
      for (let g = -2; g <= 2; g++) {
        plot(grid, rx(5) + g, size - rx(5) + g, 'A');
      }
      plot(grid, rx(3), size - rx(3), 'S');
    } else if (/(potion|orb|crystal|gem)/.test(lower)) {
      // Crystal / Flask
      for (let y = rx(5); y <= size - rx(4); y++) {
        const ny = (y - rx(5)) / Math.max(1, size - rx(9));
        const rad = Math.round(rx(1.5) + Math.sin(ny * Math.PI) * rx(3));
        for (let x = half - rad; x < half + rad; x++) {
          plot(grid, x, y, y < half ? 'H' : 'P');
        }
      }
      for (let y = rx(3); y < rx(5); y++) {
        plotSym(grid, half - 1, y, 'A');
      }
      plot(grid, half - rx(1), half, 'G');
    } else {
      // Treasure chest / armored relic
      for (let y = rx(5); y <= size - rx(4); y++) {
        for (let x = rx(3); x < size - rx(3); x++) {
          plot(grid, x, y, y === rx(8) ? 'G' : y < rx(8) ? 'H' : 'P');
        }
      }
      plot(grid, half, rx(8), 'W');
      plot(grid, half - 1, rx(8), 'W');
    }
  } else {
    // Stylized Chibi / Indie RPG Humanoid Hero
    const headTop = acc.wizardHat || acc.crown ? rx(4) : rx(3);
    const headBot = headTop + rx(4);

    // Optional cape or wings behind torso
    if (acc.cape) {
      for (let y = headBot + 1; y <= size - rx(4); y++) {
        plotSym(grid, half - rx(4), y, 'A');
        plotSym(grid, half - rx(3), y, 'S');
      }
    }
    if (acc.wings) {
      for (let i = 0; i < rx(4); i++) {
        plotSym(grid, half - rx(3) - i, headBot + rx(1) - Math.floor(i / 2), 'H');
        plotSym(grid, half - rx(3) - i, headBot + rx(2) - Math.floor(i / 2), 'A');
      }
    }

    // Head box (rounded corners left blank for silhouette polish)
    for (let y = headTop; y <= headBot; y++) {
      for (let x = half - rx(3); x < half + rx(3); x++) {
        if ((y === headTop || y === headBot) && (x === half - rx(3) || x === half + rx(3) - 1)) {
          continue;
        }
        plot(grid, x, y, y === headTop ? 'H' : 'W');
      }
    }

    // Visor or expressive eyes
    const eyeRow = headTop + rx(2);
    if (acc.visor) {
      for (let x = half - rx(2); x < half + rx(2); x++) {
        plot(grid, x, eyeRow, 'G');
      }
    } else {
      plot(grid, half - rx(2), eyeRow, 'K');
      plot(grid, half + rx(1), eyeRow, 'K');
      plot(grid, half - rx(1), eyeRow, 'G');
    }

    // Headwear
    if (acc.crown) {
      for (let x = half - rx(2); x < half + rx(2); x++) plot(grid, x, headTop - 1, 'G');
      plot(grid, half - rx(2), headTop - 2, 'G');
      plot(grid, half, headTop - 2, 'G');
      plot(grid, half + rx(2) - 1, headTop - 2, 'G');
    } else if (acc.wizardHat) {
      for (let x = half - rx(4); x < half + rx(4); x++) plot(grid, x, headTop, 'A');
      for (let x = half - rx(2); x < half + rx(2); x++) plot(grid, x, headTop - 1, 'P');
      for (let x = half - rx(1); x < half + rx(1); x++) plot(grid, x, headTop - 2, 'H');
      plot(grid, half, headTop - 3, 'G');
    } else if (acc.horns) {
      plotSym(grid, half - rx(3), headTop, 'A');
      plotSym(grid, half - rx(4), headTop - 1, 'G');
    } else if (acc.halo) {
      for (let x = half - rx(2); x < half + rx(2); x++) plot(grid, x, headTop - 2, 'G');
    }

    // Scarf / Shoulder armor + Torso
    const torsoTop = headBot + 1;
    const torsoBot = torsoTop + rx(4);
    for (let x = half - rx(3); x < half + rx(3); x++) {
      plot(grid, x, torsoTop, 'A');
    }
    for (let y = torsoTop + 1; y <= torsoBot; y++) {
      for (let x = half - rx(2); x < half + rx(2); x++) {
        plot(grid, x, y, x < half ? 'P' : 'S');
      }
    }

    // Arms + Weapon / Shield
    plotSym(grid, half - rx(3), torsoTop + 1, 'P');
    plotSym(grid, half - rx(3), torsoTop + 2, 'H');

    if (acc.sword) {
      const sx = half + rx(4);
      plot(grid, sx, torsoTop + 2, 'A');
      for (let by = torsoTop + 1; by >= headTop + 1; by--) {
        plot(grid, sx, by, by === headTop + 1 ? 'W' : 'G');
      }
    }
    if (acc.staff) {
      const stx = half + rx(4);
      for (let sy = torsoBot; sy >= headTop + 1; sy--) {
        plot(grid, stx, sy, 'S');
      }
      plot(grid, stx, headTop, 'G');
      plot(grid, stx + 1, headTop, 'H');
    }
    if (acc.shield) {
      const shx = half - rx(4);
      for (let y = torsoTop; y <= torsoTop + rx(3); y++) {
        plot(grid, shx, y, y === torsoTop + 1 ? 'G' : 'H');
      }
    }

    // Legs / Boots
    const legBot = Math.min(size - 2, torsoBot + rx(3));
    for (let y = torsoBot + 1; y <= legBot; y++) {
      plot(grid, half - rx(2), y, y === legBot ? 'A' : 'S');
      plot(grid, half + rx(1), y, y === legBot ? 'A' : 'S');
    }
  }

  // Wrap entire non-empty silhouette with crisp dark 1px game outline
  const outlined = applyOutlinePass(grid, 'K');

  return {
    kind: 'pixel',
    name: slugifyPromptName(prompt),
    width: size,
    height: size,
    palette: {
      K: pal.outline,
      S: pal.shadow,
      P: pal.primary,
      H: pal.highlight,
      A: pal.accent,
      G: pal.glow,
      W: '#f8fafc',
    },
    rows: outlined.map((r) => r.join('')),
    recommendedMotion: inferRecommendedMotion(prompt, archetype),
    summary: `Synthesized ${size}×${size} shaded pixel sprite (${archetype})`,
  };
}

function synthesizeVectorBlueprint(prompt: string, seedOffset = 0): GeneratedVectorBlueprint {
  const archetype = inferArchetype(prompt);
  const pal = extractPaletteFromPrompt(prompt, seedOffset);
  const acc = extractAccessories(prompt);
  const recommendedMotion = inferRecommendedMotion(prompt, archetype);

  let bodySvg = '';
  if (archetype === 'slime-blob') {
    bodySvg = `
      <path d="M22 92 C20 52, 42 36, 64 36 C86 36, 108 52, 106 92 C104 108, 24 108, 22 92 Z"
        fill="url(#mainGrad)" stroke="${pal.outline}" stroke-width="5" stroke-linejoin="round" />
      <ellipse cx="50" cy="54" rx="16" ry="8" transform="rotate(-18 50 54)" fill="${pal.highlight}" opacity="0.7" />
      <circle cx="48" cy="72" r="6" fill="#0f172a" />
      <circle cx="46" cy="70" r="2.2" fill="#ffffff" />
      <circle cx="80" cy="72" r="6" fill="#0f172a" />
      <circle cx="78" cy="70" r="2.2" fill="#ffffff" />
    `;
  } else if (archetype === 'item-prop') {
    bodySvg = `
      <g transform="translate(64 64) rotate(-32)">
        <rect x="-8" y="-44" width="16" height="58" rx="4" fill="url(#mainGrad)" stroke="${pal.outline}" stroke-width="4.5" />
        <rect x="-22" y="10" width="44" height="10" rx="4" fill="${pal.accent}" stroke="${pal.outline}" stroke-width="4" />
        <rect x="-5" y="20" width="10" height="22" rx="3" fill="${pal.shadow}" stroke="${pal.outline}" stroke-width="4" />
        <circle cx="0" cy="-22" r="5" fill="${pal.glow}" />
      </g>
    `;
  } else {
    const capeSvg = acc.cape
      ? `<path d="M36 58 L22 104 L106 104 L92 58 Z" fill="${pal.accent}" stroke="${pal.outline}" stroke-width="4.5" stroke-linejoin="round" />`
      : '';
    const wingSvg = acc.wings
      ? `<path d="M40 62 C10 42, 12 78, 36 82 Z M88 62 C118 42, 116 78, 92 82 Z" fill="${pal.highlight}" stroke="${pal.outline}" stroke-width="4" stroke-linejoin="round" />`
      : '';
    const hatSvg = acc.crown
      ? `<polygon points="44,30 48,14 58,24 64,12 70,24 80,14 84,30" fill="${pal.glow}" stroke="${pal.outline}" stroke-width="4" stroke-linejoin="round" />`
      : acc.wizardHat
      ? `<polygon points="34,36 64,8 94,36" fill="${pal.primary}" stroke="${pal.outline}" stroke-width="4.5" stroke-linejoin="round" />
         <ellipse cx="64" cy="36" rx="34" ry="7" fill="${pal.accent}" stroke="${pal.outline}" stroke-width="4" />`
      : '';
    const weaponSvg = acc.sword
      ? `<g transform="translate(102 64) rotate(12)">
           <rect x="-4" y="-34" width="8" height="42" rx="3" fill="${pal.glow}" stroke="${pal.outline}" stroke-width="3.5" />
           <rect x="-11" y="6" width="22" height="6" rx="2" fill="${pal.accent}" stroke="${pal.outline}" stroke-width="3" />
         </g>`
      : '';
    const faceSvg = acc.visor
      ? `<rect x="44" y="42" width="40" height="12" rx="5" fill="${pal.glow}" stroke="${pal.outline}" stroke-width="3.5" />`
      : `<circle cx="52" cy="48" r="4.5" fill="#0f172a" />
         <circle cx="76" cy="48" r="4.5" fill="#0f172a" />
         <circle cx="51" cy="46.5" r="1.6" fill="#ffffff" />
         <circle cx="75" cy="46.5" r="1.6" fill="#ffffff" />`;

    bodySvg = `
      ${wingSvg}
      ${capeSvg}
      <!-- Legs -->
      <rect x="44" y="88" width="14" height="22" rx="5" fill="${pal.shadow}" stroke="${pal.outline}" stroke-width="4.5" />
      <rect x="70" y="88" width="14" height="22" rx="5" fill="${pal.shadow}" stroke="${pal.outline}" stroke-width="4.5" />
      <!-- Torso -->
      <rect x="40" y="58" width="48" height="36" rx="12" fill="url(#mainGrad)" stroke="${pal.outline}" stroke-width="4.5" />
      <!-- Collar/Scarf -->
      <rect x="38" y="54" width="52" height="11" rx="5" fill="${pal.accent}" stroke="${pal.outline}" stroke-width="4" />
      <!-- Head -->
      <rect x="36" y="24" width="56" height="36" rx="16" fill="#f8fafc" stroke="${pal.outline}" stroke-width="4.5" />
      ${faceSvg}
      ${hatSvg}
      ${weaponSvg}
    `;
  }

  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="mainGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${pal.highlight}" />
      <stop offset="55%" stop-color="${pal.primary}" />
      <stop offset="100%" stop-color="${pal.shadow}" />
    </linearGradient>
  </defs>
  ${bodySvg}
</svg>`;

  return {
    kind: 'vector',
    name: slugifyPromptName(prompt),
    width: 128,
    height: 128,
    svgMarkup,
    recommendedMotion,
    summary: `Synthesized 128×128 cel-shaded vector sprite (${archetype})`,
  };
}

export function generateProceduralSpriteFromText(
  prompt: string,
  style: TextSpriteStyle,
  seedOffset = 0
): TextSpriteBlueprint {
  const cleanPrompt = prompt.trim() || 'cyberpunk knight';
  if (style === 'vector-cel') {
    return synthesizeVectorBlueprint(cleanPrompt, seedOffset);
  }
  const size = style === 'pixel-24' ? 24 : 16;
  return synthesizePixelGrid(cleanPrompt, size, seedOffset);
}

/**
 * Validates and normalizes JSON returned from Gemini (`gemini-helium`) sprite architect.
 */
export function normalizeAiSpriteJson(raw: unknown): TextSpriteBlueprint {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid sprite blueprint payload from Gemini');
  }
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' && obj.name.trim() ? slugifyPromptName(obj.name) : 'ai_sprite';
  const motion = (typeof obj.recommendedMotion === 'string' ? obj.recommendedMotion : 'idle-breathe') as MotionPresetId;

  if (
    typeof obj.dataUrl === 'string' &&
    /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/i.test(obj.dataUrl.trim())
  ) {
    return {
      kind: 'image',
      name,
      width: typeof obj.width === 'number' && obj.width > 0 ? Math.min(256, obj.width) : 128,
      height: typeof obj.height === 'number' && obj.height > 0 ? Math.min(256, obj.height) : 128,
      dataUrl: obj.dataUrl.trim(),
      recommendedMotion: motion,
      summary: typeof obj.summary === 'string' ? obj.summary : 'Generated raster sprite image',
    };
  }

  if (typeof obj.svgMarkup === 'string' && obj.svgMarkup.includes('<svg')) {
    return {
      kind: 'vector',
      name,
      width: 128,
      height: 128,
      svgMarkup: obj.svgMarkup,
      recommendedMotion: motion,
      summary: typeof obj.summary === 'string' ? obj.summary : 'Gemini cel-vector sprite',
    };
  }

  const rows = Array.isArray(obj.rows)
    ? obj.rows.filter((r): r is string => typeof r === 'string' && r.length > 0)
    : [];
  if (rows.length < 4) {
    throw new Error('Gemini returned empty sprite grid rows');
  }

  const palette: Record<string, string> = {};
  if (Array.isArray(obj.palette)) {
    for (const entry of obj.palette) {
      if (
        entry &&
        typeof entry === 'object' &&
        typeof (entry as { symbol?: unknown }).symbol === 'string' &&
        typeof (entry as { hex?: unknown }).hex === 'string'
      ) {
        const sym = (entry as { symbol: string }).symbol.slice(0, 1);
        const hex = (entry as { hex: string }).hex;
        if (sym && sym !== '.' && /^#[0-9a-fA-F]{3,8}$/.test(hex)) {
          palette[sym] = hex;
        }
      }
    }
  }

  const width = Math.max(...rows.map((r) => r.length));
  const paddedRows = rows.map((r) => r.padEnd(width, '.').slice(0, width));

  return {
    kind: 'pixel',
    name,
    width,
    height: paddedRows.length,
    palette,
    rows: paddedRows,
    recommendedMotion: motion,
    summary: typeof obj.summary === 'string' ? obj.summary : `Gemini ${width}×${paddedRows.length} sprite`,
  };
}
