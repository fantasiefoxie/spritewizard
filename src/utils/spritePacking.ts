import type { AnchorMode, AtlasFormat, AtlasRect, CellSizeMode, PackingLayout } from '../types/sprite';

export function nextPowerOfTwo(n: number): number {
  if (n <= 1) return 1;
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

export function resolveCellDimensions(
  frameSizes: Array<{ width: number; height: number }>,
  cellSizeMode: CellSizeMode,
  customW: number,
  customH: number
): { cellWidth: number; cellHeight: number } {
  if (frameSizes.length === 0) {
    return { cellWidth: 64, cellHeight: 64 };
  }
  if (cellSizeMode === 'auto') {
    return {
      cellWidth: Math.max(...frameSizes.map((s) => s.width), 1),
      cellHeight: Math.max(...frameSizes.map((s) => s.height), 1),
    };
  }
  if (cellSizeMode === 'custom') {
    return {
      cellWidth: Math.max(8, Math.round(customW || 64)),
      cellHeight: Math.max(8, Math.round(customH || 64)),
    };
  }
  const fixed = parseInt(cellSizeMode, 10) || 64;
  return { cellWidth: fixed, cellHeight: fixed };
}

export function computeFramePlacement(
  srcW: number,
  srcH: number,
  cellW: number,
  cellH: number,
  anchor: AnchorMode,
  offsetX = 0,
  offsetY = 0
): { dx: number; dy: number; dw: number; dh: number } {
  let dw = Math.max(1, srcW);
  let dh = Math.max(1, srcH);

  if (dw > cellW || dh > cellH) {
    const ratio = Math.min(cellW / dw, cellH / dh);
    dw = Math.max(1, Math.round(dw * ratio));
    dh = Math.max(1, Math.round(dh * ratio));
  }

  let dx = 0;
  let dy = 0;
  if (anchor === 'bottom-center') {
    dx = Math.floor((cellW - dw) / 2);
    dy = cellH - dh;
  } else if (anchor === 'center') {
    dx = Math.floor((cellW - dw) / 2);
    dy = Math.floor((cellH - dh) / 2);
  }

  return {
    dx: dx + Math.round(offsetX || 0),
    dy: dy + Math.round(offsetY || 0),
    dw,
    dh,
  };
}

export interface PackingGeometry {
  cols: number;
  rows: number;
  sheetWidth: number;
  sheetHeight: number;
  placements: Array<{ index: number; col: number; row: number; x: number; y: number; w: number; h: number }>;
}

export function computePackingGeometry(
  count: number,
  cellW: number,
  cellH: number,
  padding: number,
  layout: PackingLayout,
  packCols: number
): PackingGeometry {
  const pad = Math.max(0, Math.round(padding || 0));
  let cols = count || 1;
  let rows = 1;

  if (count > 0) {
    if (layout === 'grid') {
      cols = Math.max(1, Math.min(count, Math.round(packCols || 4)));
      rows = Math.ceil(count / cols);
    } else if (layout === 'pot') {
      cols = Math.max(1, Math.ceil(Math.sqrt(count)));
      rows = Math.ceil(count / cols);
    } else {
      cols = count;
      rows = 1;
    }
  }

  let sheetWidth = count > 0 ? cols * cellW + (cols + 1) * pad : 64;
  let sheetHeight = count > 0 ? rows * cellH + (rows + 1) * pad : 64;

  if (layout === 'pot' && count > 0) {
    sheetWidth = nextPowerOfTwo(sheetWidth);
    sheetHeight = nextPowerOfTwo(sheetHeight);
  }

  const placements: PackingGeometry['placements'] = [];
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (cellW + pad);
    const y = pad + row * (cellH + pad);
    placements.push({ index: i, col, row, x, y, w: cellW, h: cellH });
  }

  return { cols, rows, sheetWidth, sheetHeight, placements };
}

export interface SliceCellRect {
  index: number;
  row: number;
  col: number;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export function computeGridSliceRects(
  imgW: number,
  imgH: number,
  cols: number,
  rows: number,
  margin: number,
  gutter: number
): { cellW: number; cellH: number; cells: SliceCellRect[] } | null {
  const safeCols = Math.max(1, Math.round(cols || 1));
  const safeRows = Math.max(1, Math.round(rows || 1));
  const safeMargin = Math.max(0, Math.round(margin || 0));
  const safeGutter = Math.max(0, Math.round(gutter || 0));

  const usableW = imgW - safeMargin * 2 - safeGutter * (safeCols - 1);
  const usableH = imgH - safeMargin * 2 - safeGutter * (safeRows - 1);
  const cellW = Math.floor(usableW / safeCols);
  const cellH = Math.floor(usableH / safeRows);

  if (cellW < 1 || cellH < 1) {
    return null;
  }

  const cells: SliceCellRect[] = [];
  let index = 0;
  for (let r = 0; r < safeRows; r++) {
    for (let c = 0; c < safeCols; c++) {
      cells.push({
        index: index++,
        row: r,
        col: c,
        sx: safeMargin + c * (cellW + safeGutter),
        sy: safeMargin + r * (cellH + safeGutter),
        sw: cellW,
        sh: cellH,
      });
    }
  }

  return { cellW, cellH, cells };
}

export function stepAnimationIndex(
  currentIndex: number,
  currentDir: 1 | -1,
  frameCount: number,
  pingPong: boolean,
  stepDirection: 1 | -1 = 1
): { nextIndex: number; nextDir: 1 | -1 } {
  if (frameCount <= 1) {
    return { nextIndex: 0, nextDir: 1 };
  }

  const safeIndex = Math.max(0, Math.min(currentIndex, frameCount - 1));

  if (pingPong && stepDirection === 1) {
    let next = safeIndex + currentDir;
    let nextDir = currentDir;
    if (next >= frameCount) {
      nextDir = -1;
      next = frameCount - 2;
    } else if (next < 0) {
      nextDir = 1;
      next = 1;
    }
    return { nextIndex: next, nextDir };
  }

  return {
    nextIndex: (safeIndex + stepDirection + frameCount) % frameCount,
    nextDir: currentDir,
  };
}

export function buildAtlasJson(params: {
  rects: AtlasRect[];
  sheetWidth: number;
  sheetHeight: number;
  cellWidth: number;
  cellHeight: number;
  cols: number;
  rows: number;
  padding: number;
  fps: number;
  prefix: string;
  autoTrim: boolean;
  atlasFormat: AtlasFormat;
}): Record<string, unknown> {
  const {
    rects,
    sheetWidth,
    sheetHeight,
    cellWidth,
    cellHeight,
    cols,
    rows,
    padding,
    fps,
    prefix,
    autoTrim,
    atlasFormat,
  } = params;
  const safePrefix = prefix.trim() || 'sprite';
  const imageName = `${safePrefix}.png`;

  if (atlasFormat === 'phaser3') {
    return {
      textures: [
        {
          image: imageName,
          format: 'RGBA8888',
          size: { w: sheetWidth, h: sheetHeight },
          scale: 1,
          frames: rects.map((r) => ({
            filename: `${r.key}.png`,
            rotated: false,
            trimmed: autoTrim,
            sourceSize: { w: r.w, h: r.h },
            spriteSourceSize: { x: 0, y: 0, w: r.w, h: r.h },
            frame: { x: r.x, y: r.y, w: r.w, h: r.h },
          })),
        },
      ],
    };
  }

  if (atlasFormat === 'simple') {
    const animations: Record<string, string[]> = {};
    for (const r of rects) {
      const clipKey = r.clipName || safePrefix;
      if (!animations[clipKey]) animations[clipKey] = [];
      animations[clipKey].push(r.key);
    }

    return {
      image: imageName,
      sheetSize: { width: sheetWidth, height: sheetHeight },
      cellSize: { width: cellWidth, height: cellHeight },
      columns: cols,
      rows,
      padding,
      fps,
      animations,
      frames: rects.map((r, i) => ({
        index: i,
        clip: r.clipName || safePrefix,
        name: r.key,
        x: r.x,
        y: r.y,
        w: r.w,
        h: r.h,
        hold: r.hold ?? 1,
        durationMs: r.durationMs ?? Math.round(1000 / Math.max(1, fps)),
      })),
    };
  }

  const framesHash: Record<string, unknown> = {};
  const animations: Record<string, string[]> = {};
  for (const r of rects) {
    const frameKey = `${r.key}.png`;
    framesHash[frameKey] = {
      frame: { x: r.x, y: r.y, w: r.w, h: r.h },
      rotated: false,
      trimmed: autoTrim,
      spriteSourceSize: { x: 0, y: 0, w: r.w, h: r.h },
      sourceSize: { w: r.w, h: r.h },
      ...(r.durationMs ? { duration: r.durationMs } : {}),
    };
    const clipKey = r.clipName || safePrefix;
    if (!animations[clipKey]) animations[clipKey] = [];
    animations[clipKey].push(frameKey);
  }

  return {
    frames: framesHash,
    animations,
    meta: {
      app: 'Sprite Wizard',
      image: imageName,
      format: 'RGBA8888',
      size: { w: sheetWidth, h: sheetHeight },
      scale: '1',
    },
  };
}
