import type { NanoPromptConfig } from '../types/sprite';

export const NANO_ART_STYLES = [
  {
    value: 'crisp 16-bit pixel art with clean dark outlines, no anti-aliasing',
    label: '16-bit Pixel Art',
  },
  {
    value: 'PICO-8 retro pixel art with limited vibrant 16-color palette',
    label: 'PICO-8 Retro Pixel',
  },
  {
    value: 'clean 2D hand-drawn indie game vector art with bold ink lines',
    label: '2D Hand-Drawn Indie',
  },
  {
    value: 'flat geometric vector game sprite with crisp cel shading',
    label: 'Flat Vector / Cel-Shaded',
  },
  {
    value: 'isometric tactical RPG pixel art sprite',
    label: 'Isometric RPG Pixel',
  },
] as const;

export const NANO_ANIMATION_ACTIONS = [
  {
    value: 'side-scrolling run cycle facing right (contact, down, passing, up)',
    label: 'Run Cycle (Side View)',
  },
  {
    value: 'breathing idle loop facing right with subtle weapon/cloak motion',
    label: 'Idle Loop',
  },
  {
    value: 'jump sequence (crouch anticipation, launch, mid-air apex, landing)',
    label: 'Jump Sequence',
  },
  {
    value: 'melee slash attack sequence (wind-up, swing, impact smear, recovery)',
    label: 'Attack Combo',
  },
  {
    value: '4-direction top-down walk cycle (row 1 down, row 2 left, row 3 right, row 4 up)',
    label: '4-Direction RPG Walk',
  },
] as const;

export const NANO_GRID_PRESETS = [
  { value: '4x1', label: '4 × 1 Horizontal Strip (4 frames)' },
  { value: '2x2', label: '2 × 2 Grid (4 frames)' },
  { value: '4x2', label: '4 × 2 Grid (8 frames)' },
  { value: '4x4', label: '4 × 4 Grid (16 frames)' },
] as const;

export function parseGridDimensions(grid: string): { cols: number; rows: number; totalFrames: number } {
  const [rawCols, rawRows] = grid.split('x').map((n) => parseInt(n, 10));
  const cols = Number.isFinite(rawCols) && rawCols > 0 ? rawCols : 4;
  const rows = Number.isFinite(rawRows) && rawRows > 0 ? rawRows : 1;
  return { cols, rows, totalFrames: cols * rows };
}

export function buildNanoBananaPrompt(config: NanoPromptConfig): {
  prompt: string;
  cols: number;
  rows: number;
  totalFrames: number;
} {
  const subject = config.subject.trim() || 'fantasy knight character';
  const { cols, rows, totalFrames } = parseGridDimensions(config.grid);

  const bgInstruction =
    config.bgMode === 'transparent'
      ? 'Pure transparent alpha background, zero drop shadows or floor planes, clean crisp sprite edges.'
      : 'Flat uniform #00FF00 bright green chroma-key background with zero shadows or gradients.';

  const prompt =
    `Create a 2D game sprite sheet arranged in an exact ${cols} columns by ${rows} rows uniform grid (${totalFrames} equal cells, no borders, no grid lines, no labels, no text). ` +
    `Subject: ${subject}. ` +
    `Art style: ${config.style}. ` +
    `Animation frames left-to-right, top-to-bottom: ${config.action}. ` +
    `Keep exact character proportions, outfit colors, scale, and baseline alignment identical across every cell. ` +
    bgInstruction;

  return { prompt, cols, rows, totalFrames };
}
