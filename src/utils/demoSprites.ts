import type { SpriteFrame } from '../types/sprite';

export function createPixelArtCanvas(
  grid: string[],
  palette: Record<string, string>,
  scale = 4
): HTMLCanvasElement {
  const h = grid.length;
  const w = grid[0].length;
  const c = document.createElement('canvas');
  c.width = w * scale;
  c.height = h * scale;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = grid[y][x];
        if (ch !== '.' && palette[ch]) {
          ctx.fillStyle = palette[ch];
          ctx.fillRect(x * scale, y * scale, scale, scale);
        }
      }
    }
  }
  return c;
}

export function createDemoRunnerFrames(nextId: () => number): SpriteFrame[] {
  const pal: Record<string, string> = {
    K: '#0f172a',
    S: '#f8fafc',
    C: '#22d3ee',
    B: '#6366f1',
    D: '#312e81',
    M: '#f43f5e',
    P: '#334155',
  };

  const framesData = [
    [
      '.....KK..KK.....',
      '....KSSKKSSK....',
      '....KSSSSSSK....',
      '....KSKCCCCK....',
      '....KSSSSSSK....',
      '...KMMMMMMMMK...',
      '..KMMKBBBBK.....',
      '..KK.KBBBBBK....',
      '....KBBDBBBK....',
      '....KBBBBBK.....',
      '....KDDKDDK.....',
      '...KPPK..KPPK...',
      '..KPPK....KPPK..',
      '..KKK......KKK..',
      '................',
      '................',
    ],
    [
      '................',
      '.....KK..KK.....',
      '....KSSKKSSK....',
      '....KSSSSSSK....',
      '....KSKCCCCK....',
      '....KSSSSSSK....',
      '..KKMMMMMMMMK...',
      '.KMM.KBBBBBK....',
      '....KBBDBBBK....',
      '....KBBBBBK.....',
      '.....KDDDK......',
      '....KPPKPPK.....',
      '....KPPKPPK.....',
      '....KKK.KKK.....',
      '................',
      '................',
    ],
    [
      '.....KK..KK.....',
      '....KSSKKSSK....',
      '....KSSSSSSK....',
      '....KSKCCCCK....',
      '....KSSSSSSK....',
      '...KMMMMMMMMK...',
      '....KKBBBBK.....',
      '.....KBBBBBK....',
      '....KBBDBBBK....',
      '.....KBBBBK.....',
      '....KDD.KDDK....',
      '....KPPK.KPPK...',
      '...KPPK...KKK...',
      '...KKK..........',
      '................',
      '................',
    ],
    [
      '....KSSKKSSK....',
      '....KSSSSSSK....',
      '....KSKCCCCK....',
      '....KSSSSSSK....',
      '..KKMMMMMMMMK...',
      '.KMM.KBBBBK.....',
      '....KBBBBBBK....',
      '....KBBDBBK.....',
      '....KDDKDDK.....',
      '...KPPK..KPPK...',
      '..KKK.....KPPK..',
      '..........KKK...',
      '................',
      '................',
      '................',
      '................',
    ],
  ];

  return framesData.map((grid, i) => ({
    id: nextId(),
    name: `runner_${String(i + 1).padStart(2, '0')}`,
    canvas: createPixelArtCanvas(grid, pal, 4),
    enabled: true,
    offsetX: 0,
    offsetY: 0,
    hold: 1,
  }));
}

export function createDemoSlimeFrames(nextId: () => number): SpriteFrame[] {
  const pal: Record<string, string> = {
    K: '#064e3b',
    G: '#10b981',
    L: '#6ee7b7',
    W: '#ffffff',
    E: '#0f172a',
  };

  const framesData = [
    [
      '................',
      '................',
      '................',
      '.....KKKKKK.....',
      '...KKLLLLGGKK...',
      '..KLLGGGGGGGGK..',
      '.KLGGWGGGWGGGGK.',
      '.KGGGEGGGEGGGGK.',
      '.KGGGGGGGGGGGGK.',
      '.KGGGGGGGGGGGGK.',
      '..KKKKKKKKKKKK..',
      '................',
    ],
    [
      '................',
      '................',
      '................',
      '................',
      '................',
      '...KKKKKKKKKK...',
      '.KKLLLLGGGGGGKK.',
      'KLLGGWGGGWGGGGGK',
      'KGGGGEGGGEGGGGGK',
      'KGGGGGGGGGGGGGGK',
      '.KKKKKKKKKKKKKK.',
      '................',
    ],
    [
      '......KKKK......',
      '....KKLLGGKK....',
      '...KLLGGGGGGK...',
      '...KLGWGGWGGK...',
      '...KGGEGGEGGK...',
      '...KGGGGGGGGK...',
      '...KGGGGGGGGK...',
      '....KGGGGGGK....',
      '....KKKKKKKK....',
      '................',
      '................',
      '................',
    ],
    [
      '................',
      '.....KKKKKK.....',
      '...KKLLLLGGKK...',
      '..KLLGGGGGGGGK..',
      '..KLGWGGGWGGGK..',
      '..KGGEGGGEGGGK..',
      '..KGGGGGGGGGGK..',
      '...KKKKKKKKKK...',
      '................',
      '................',
      '................',
      '................',
    ],
  ];

  return framesData.map((grid, i) => ({
    id: nextId(),
    name: `slime_${String(i + 1).padStart(2, '0')}`,
    canvas: createPixelArtCanvas(grid, pal, 4),
    enabled: true,
    offsetX: 0,
    offsetY: 0,
    hold: 1,
  }));
}

export function createDemoGridSheetCanvas(
  cols: number,
  rows: number,
  chromaBackground: boolean
): HTMLCanvasElement {
  const runnerFrames = createDemoRunnerFrames(() => 0);
  const cellW = 64;
  const cellH = 64;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellW;
  canvas.height = rows * cellH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    if (chromaBackground) {
      ctx.fillStyle = '#00ff00';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    const total = cols * rows;
    for (let i = 0; i < total; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const src = runnerFrames[i % runnerFrames.length].canvas;
      ctx.drawImage(src, c * cellW, r * cellH);
    }
  }
  return canvas;
}

/**
 * Builds an unaligned, mixed-size irregular sprite sheet to showcase
 * connected-component island detection.
 */
export function createDemoIrregularSheetCanvas(): HTMLCanvasElement {
  const runner = createDemoRunnerFrames(() => 0);
  const slime = createDemoSlimeFrames(() => 0);
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 172;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    // Irregular positions and scales
    ctx.drawImage(runner[0].canvas, 12, 10, 56, 56);
    ctx.drawImage(runner[1].canvas, 90, 18, 68, 52);
    ctx.drawImage(slime[1].canvas, 186, 20, 72, 46);
    ctx.drawImage(slime[2].canvas, 24, 92, 52, 64);
    ctx.drawImage(runner[2].canvas, 108, 86, 62, 66);
    ctx.drawImage(slime[0].canvas, 196, 98, 58, 54);
  }
  return canvas;
}
