import type {
  AnimationClip,
  BackdropMode,
  DetectedIsland,
  EditorSettings,
  GridSliceConfig,
  MotionSynthesisConfig,
  ScalingMode,
  SpriteFrame,
} from '../types/sprite';
import { createPixelArtCanvas } from './demoSprites';
import {
  applyHitFlashToRgba,
  applyPixelOutlineToRgba,
  blendRgbaFrames,
} from './frameTransforms';
import { encodeAnimatedGif, type GifFrameInput } from './gifEncoder';
import type { TextSpriteBlueprint } from './textToSprite';
import type { TextToVideoPlan } from './textToVideo';
import {
  findTrimBoundsFromRgba,
  hasVisiblePixelsInRgba,
  removeBackgroundFromRgba,
} from './imageProcessing';
import { detectSpriteIslandsFromRgba } from './islandDetector';
import {
  createDefaultMotionConfig,
  evaluateMotionPose,
  type MotionPose,
} from './motionSynthesizer';
import type { DirectorFramePose } from './screenplayIngester';
import {
  computeSpriteStackLayers,
  evaluateMultiDirectionYawDeg,
  extractPaletteFromRgba,
  quantizeRgbaToPalette,
  type RgbColor,
} from './spriteCookAi';
import {
  buildAtlasJson,
  computeFramePlacement,
  computeGridSliceRects,
  computePackingGeometry,
  resolveCellDimensions,
} from './spritePacking';

export function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.drawImage(src, 0, 0);
  }
  return c;
}

export function applyBackgroundRemovalCanvas(
  canvas: HTMLCanvasElement,
  settings: Pick<EditorSettings, 'autoCorner' | 'bgColor' | 'bgTolerance' | 'floodFill'>
): HTMLCanvasElement {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;
  const imgData = ctx.getImageData(0, 0, w, h);
  removeBackgroundFromRgba(imgData.data, w, h, {
    autoCorner: settings.autoCorner,
    bgColor: settings.bgColor,
    tolerance: settings.bgTolerance,
    floodFill: settings.floodFill,
  });
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export function trimCanvas(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;
  const data = ctx.getImageData(0, 0, w, h).data;
  const bounds = findTrimBoundsFromRgba(data, w, h);
  if (!bounds) return canvas;

  const out = document.createElement('canvas');
  out.width = bounds.width;
  out.height = bounds.height;
  const outCtx = out.getContext('2d', { willReadFrequently: true });
  if (outCtx) {
    outCtx.drawImage(
      canvas,
      bounds.x,
      bounds.y,
      bounds.width,
      bounds.height,
      0,
      0,
      bounds.width,
      bounds.height
    );
  }
  return out;
}

export function sliceImageIntoFrameCanvases(
  img: HTMLImageElement | HTMLCanvasElement,
  slice: GridSliceConfig,
  baseName: string,
  nextId: () => number
): SpriteFrame[] {
  const computed = computeGridSliceRects(
    img.width,
    img.height,
    slice.cols,
    slice.rows,
    slice.margin,
    slice.gutter
  );
  if (!computed) return [];

  const extracted: SpriteFrame[] = [];
  let frameNum = 1;
  for (const cell of computed.cells) {
    const cellCanvas = document.createElement('canvas');
    cellCanvas.width = cell.sw;
    cellCanvas.height = cell.sh;
    const ctx = cellCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) continue;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, cell.sx, cell.sy, cell.sw, cell.sh, 0, 0, cell.sw, cell.sh);

    const data = ctx.getImageData(0, 0, cell.sw, cell.sh).data;
    if (hasVisiblePixelsInRgba(data)) {
      extracted.push({
        id: nextId(),
        name: `${baseName}_${String(frameNum).padStart(2, '0')}`,
        canvas: cellCanvas,
        enabled: true,
        offsetX: 0,
        offsetY: 0,
        hold: 1,
      });
      frameNum++;
    }
  }
  return extracted;
}

export function detectIslandsFromSource(
  img: HTMLImageElement | HTMLCanvasElement,
  settings: Pick<
    EditorSettings,
    'islandConfig' | 'removeBg' | 'autoCorner' | 'bgColor' | 'bgTolerance' | 'floodFill'
  >
): DetectedIsland[] {
  const w = img.width;
  const h = img.height;
  const scratch = document.createElement('canvas');
  scratch.width = w;
  scratch.height = h;
  const ctx = scratch.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0);

  // Check corner pixel opacity: if image is opaque across borders, key out background first
  const imgData = ctx.getImageData(0, 0, w, h);
  const hasOpaqueBg = imgData.data[3] > 240 && imgData.data[(w - 1) * 4 + 3] > 240;
  if (settings.removeBg || hasOpaqueBg) {
    removeBackgroundFromRgba(imgData.data, w, h, {
      autoCorner: settings.removeBg ? settings.autoCorner : true,
      bgColor: settings.bgColor,
      tolerance: settings.bgTolerance,
      floodFill: settings.removeBg ? settings.floodFill : true,
    });
  }

  return detectSpriteIslandsFromRgba(imgData.data, w, h, settings.islandConfig);
}

export function sliceIslandsIntoFrameCanvases(
  img: HTMLImageElement | HTMLCanvasElement,
  islands: DetectedIsland[],
  baseName: string,
  nextId: () => number
): SpriteFrame[] {
  const extracted: SpriteFrame[] = [];
  islands.forEach((box, idx) => {
    const cell = document.createElement('canvas');
    cell.width = box.w;
    cell.height = box.h;
    const ctx = cell.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
    extracted.push({
      id: nextId(),
      name: `${baseName}_island_${String(idx + 1).padStart(2, '0')}`,
      canvas: cell,
      enabled: true,
      offsetX: 0,
      offsetY: 0,
      hold: 1,
    });
  });
  return extracted;
}

export function flipCanvasHorizontal(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.translate(src.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
  }
  return out;
}

export function flipCanvasVertical(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.translate(0, src.height);
    ctx.scale(1, -1);
    ctx.drawImage(src, 0, 0);
  }
  return out;
}

export function rotateCanvas90CW(src: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.height;
  out.height = src.width;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.translate(out.width, 0);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(src, 0, 0);
  }
  return out;
}

export function applyHitFlashCanvas(
  src: HTMLCanvasElement,
  strength = 0.92
): HTMLCanvasElement {
  const out = cloneCanvas(src);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return out;
  const imgData = ctx.getImageData(0, 0, out.width, out.height);
  applyHitFlashToRgba(imgData.data, strength);
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function applyOutlineCanvas(
  src: HTMLCanvasElement,
  color: [number, number, number] = [15, 23, 42]
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = src.width + 2;
  out.height = src.height + 2;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return out;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 1, 1);
  const imgData = ctx.getImageData(0, 0, out.width, out.height);
  applyPixelOutlineToRgba(imgData.data, out.width, out.height, color);
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function createInBetweenTweenCanvas(
  a: HTMLCanvasElement,
  b: HTMLCanvasElement,
  t = 0.5,
  scaling: ScalingMode = 'pixel'
): HTMLCanvasElement {
  const w = Math.max(a.width, b.width);
  const h = Math.max(a.height, b.height);

  const ca = document.createElement('canvas');
  ca.width = w;
  ca.height = h;
  const ctxA = ca.getContext('2d', { willReadFrequently: true });
  if (ctxA) {
    ctxA.imageSmoothingEnabled = scaling === 'smooth';
    ctxA.drawImage(a, Math.floor((w - a.width) / 2), h - a.height);
  }

  const cb = document.createElement('canvas');
  cb.width = w;
  cb.height = h;
  const ctxB = cb.getContext('2d', { willReadFrequently: true });
  if (ctxB) {
    ctxB.imageSmoothingEnabled = scaling === 'smooth';
    ctxB.drawImage(b, Math.floor((w - b.width) / 2), h - b.height);
  }

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const outCtx = out.getContext('2d', { willReadFrequently: true });
  if (ctxA && ctxB && outCtx) {
    const dA = ctxA.getImageData(0, 0, w, h).data;
    const dB = ctxB.getImageData(0, 0, w, h).data;
    const blended = blendRgbaFrames(dA, dB, t);
    const outImg = outCtx.createImageData(w, h);
    outImg.data.set(blended);
    outCtx.putImageData(outImg, 0, 0);
  }
  return out;
}

export function extractPaletteFromCanvas(
  canvas: HTMLCanvasElement,
  maxColors = 24
): RgbColor[] {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width === 0 || canvas.height === 0) return [];
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  return extractPaletteFromRgba(data, maxColors);
}

export function renderMotionPoseToCanvas(
  sourceCanvas: HTMLCanvasElement,
  pose: MotionPose & Partial<Pick<DirectorFramePose, 'accentFx' | 'accentStrength' | 'eyeBlink' | 'mouthOpenRatio'>>,
  options: {
    scaling: ScalingMode;
    groundShadow: boolean;
    stageWidth?: number;
    stageHeight?: number;
    preTrimmed?: boolean;
    stackDepth?: number;
    stackYawDeg?: number;
    paletteLock?: RgbColor[];
  }
): HTMLCanvasElement {
  const trimmed = options.preTrimmed ? sourceCanvas : trimCanvas(cloneCanvas(sourceCanvas));
  const sw = trimmed.width;
  const sh = trimmed.height;
  // Generous padded stage so jump apex, smear, and wide squash never clip edges
  const padX = Math.max(20, Math.round(sw * 0.65));
  const padTop = Math.max(24, Math.round(sh * 0.7));
  const padBottom = Math.max(10, Math.round(sh * 0.2));
  const stageW = options.stageWidth ?? sw + padX * 2;
  const stageH = options.stageHeight ?? sh + padTop + padBottom;

  const out = document.createElement('canvas');
  out.width = stageW;
  out.height = stageH;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return out;

  ctx.imageSmoothingEnabled = options.scaling === 'smooth';

  const baseCenterX = stageW / 2;
  const groundY = stageH - padBottom;
  const spriteCenterX = baseCenterX + pose.txRatio * sw;
  const spriteCenterY = groundY - sh * 0.5 + pose.tyRatio * sh;

  // Dynamic Pixar ground contact shadow
  if (options.groundShadow) {
    ctx.save();
    ctx.fillStyle = `rgba(15, 23, 42, ${pose.shadowAlpha.toFixed(3)})`;
    const rx = Math.max(4, sw * 0.38 * pose.shadowScaleX);
    const ry = Math.max(2, sh * 0.08 * pose.shadowScaleX);
    ctx.beginPath();
    ctx.ellipse(
      baseCenterX + pose.txRatio * sw * 0.65,
      groundY + 1,
      rx,
      ry,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
  }

  const fxStrength = pose.accentStrength ?? 0;

  // Back-layer studio aura motes
  if (pose.accentFx === 'aura' && fxStrength > 0.08) {
    ctx.save();
    for (let p = 0; p < 5; p++) {
      const ang = pose.frameIndex * 0.45 + p * ((Math.PI * 2) / 5);
      const radius = sw * (0.45 + 0.14 * Math.sin(pose.frameIndex * 0.4 + p));
      const px = Math.round(spriteCenterX + Math.cos(ang) * radius);
      const py = Math.round(spriteCenterY + Math.sin(ang) * radius * 0.72 - p * 2);
      const sz = Math.max(2, Math.round(sw * 0.06));
      ctx.globalAlpha = Math.min(0.85, fxStrength * (0.55 + 0.35 * Math.sin(ang)));
      ctx.fillStyle = p % 2 === 0 ? '#38bdf8' : '#a78bfa';
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.restore();
  }

  const effectiveSx = pose.eyeBlink ? pose.sx * 1.02 : pose.sx;
  const effectiveSy = pose.eyeBlink ? pose.sy * 0.96 : pose.sy;

  const drawTransformedSprite = (
    spriteCanvas: HTMLCanvasElement,
    tx: number,
    ty: number,
    alpha: number
  ) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    const pivotOffsetY = sh * pose.pivotYRatio;
    const anchorX = baseCenterX + tx;
    const anchorY = groundY - sh + pivotOffsetY + ty;

    ctx.translate(anchorX, anchorY);
    if (pose.rotationDeg !== 0) {
      ctx.rotate((pose.rotationDeg * Math.PI) / 180);
    }
    if (pose.skewXDeg !== 0) {
      ctx.transform(1, 0, Math.tan((pose.skewXDeg * Math.PI) / 180), 1, 0, 0);
    }
    ctx.scale(effectiveSx, effectiveSy);
    ctx.drawImage(spriteCanvas, -sw / 2, -pivotOffsetY, sw, sh);
    ctx.restore();
  };

  // Optional velocity smear ghost trails behind sprite
  if (
    Math.abs(pose.smearDeltaXRatio) > 0.005 ||
    Math.abs(pose.smearDeltaYRatio) > 0.005
  ) {
    drawTransformedSprite(
      trimmed,
      (pose.txRatio + pose.smearDeltaXRatio) * sw,
      (pose.tyRatio + pose.smearDeltaYRatio) * sh,
      0.24
    );
    drawTransformedSprite(
      trimmed,
      (pose.txRatio + pose.smearDeltaXRatio * 0.5) * sw,
      (pose.tyRatio + pose.smearDeltaYRatio * 0.5) * sh,
      0.42
    );
  }

  const spriteToDraw =
    pose.flashAmount > 0.02
      ? applyHitFlashCanvas(trimmed, pose.flashAmount)
      : trimmed;

  const stackDepth = options.stackDepth ?? 0;
  if (stackDepth > 1) {
    const yawDeg =
      options.stackYawDeg ??
      (pose.rotationDeg + (pose.sx < 0 ? 180 : 0) + pose.frameIndex * 18);
    const layers = computeSpriteStackLayers(stackDepth, yawDeg);
    layers.forEach((layer, idx) => {
      const isTop = idx === layers.length - 1;
      ctx.save();
      ctx.globalAlpha = isTop ? 1 : Math.max(0.32, layer.shadeAlpha * 0.72);
      const pivotOffsetY = sh * pose.pivotYRatio;
      const anchorX = baseCenterX + pose.txRatio * sw + layer.offsetX;
      const anchorY = groundY - sh + pivotOffsetY + pose.tyRatio * sh + layer.offsetY;
      ctx.translate(anchorX, anchorY);
      if (pose.rotationDeg !== 0) {
        ctx.rotate((pose.rotationDeg * Math.PI) / 180);
      }
      if (pose.skewXDeg !== 0) {
        ctx.transform(1, 0, Math.tan((pose.skewXDeg * Math.PI) / 180), 1, 0, 0);
      }
      ctx.scale(effectiveSx * layer.scale, effectiveSy * layer.scale);
      ctx.drawImage(spriteToDraw, -sw / 2, -pivotOffsetY, sw, sh);
      ctx.restore();
    });
  } else {
    drawTransformedSprite(spriteToDraw, pose.txRatio * sw, pose.tyRatio * sh, 1.0);
  }

  // Foreground impact shockwave ring
  if (pose.accentFx === 'shockwave' && fxStrength > 0.1) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, fxStrength * 0.8);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = Math.max(1.5, sw * 0.045);
    ctx.beginPath();
    ctx.ellipse(
      spriteCenterX,
      groundY - 2,
      Math.max(8, sw * (0.55 + fxStrength * 0.35)),
      Math.max(3, sh * 0.16),
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.restore();
  }

  // Foreground crisp dialogue voice wave indicator
  if (pose.accentFx === 'speech-bubble' && (pose.mouthOpenRatio ?? 0) > 0.3) {
    ctx.save();
    const ox = spriteCenterX + sw * 0.44;
    const oy = spriteCenterY - sh * 0.28;
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = Math.max(1.5, sw * 0.035);
    ctx.globalAlpha = Math.min(0.9, 0.45 + (pose.mouthOpenRatio ?? 0.5) * 0.45);
    for (let arc = 0; arc < 2; arc++) {
      ctx.beginPath();
      ctx.arc(ox, oy, sw * (0.1 + arc * 0.1), -0.65, 0.65);
      ctx.stroke();
    }
    ctx.restore();
  }

  // SpriteCook Palette Lock quantization: keeps all rotated pixels & VFX 100% on-palette
  if (options.paletteLock && options.paletteLock.length > 0) {
    const imgData = ctx.getImageData(0, 0, stageW, stageH);
    quantizeRgbaToPalette(imgData.data, options.paletteLock);
    ctx.putImageData(imgData, 0, 0);
  }

  return out;
}

export function synthesizeMotionClipFrames(
  sourceCanvas: HTMLCanvasElement,
  config: MotionSynthesisConfig,
  scaling: ScalingMode,
  baseName: string,
  nextId: () => number
): { frames: SpriteFrame[]; poses: MotionPose[] } {
  const count = Math.max(4, Math.min(24, Math.round(config.frameCount || 12)));
  const trimmedSource = trimCanvas(cloneCanvas(sourceCanvas));
  const poses: MotionPose[] = [];
  const frames: SpriteFrame[] = [];

  for (let i = 0; i < count; i++) {
    const pose = evaluateMotionPose(i, count, config);
    poses.push(pose);
    const canvas = renderMotionPoseToCanvas(trimmedSource, pose, {
      scaling,
      groundShadow: config.groundShadow,
      preTrimmed: true,
    });
    frames.push({
      id: nextId(),
      name: `${baseName}_${config.preset}_${String(i + 1).padStart(2, '0')}`,
      canvas,
      enabled: true,
      offsetX: 0,
      offsetY: 0,
      hold: pose.hold,
    });
  }

  return { frames, poses };
}

export function synthesizeDirectorClipFrames(
  sourceCanvas: HTMLCanvasElement,
  schedule: DirectorFramePose[],
  scaling: ScalingMode,
  baseName: string,
  nextId: () => number,
  groundShadow = true,
  studioOptions?: {
    stackDepth?: number;
    paletteLock?: RgbColor[];
  }
): SpriteFrame[] {
  const trimmedSource = trimCanvas(cloneCanvas(sourceCanvas));
  return schedule.map((pose, i) => {
    const canvas = renderMotionPoseToCanvas(trimmedSource, pose, {
      scaling,
      groundShadow,
      preTrimmed: true,
      stackDepth: studioOptions?.stackDepth,
      paletteLock: studioOptions?.paletteLock,
    });
    return {
      id: nextId(),
      name: `${baseName}_dir_${String(i + 1).padStart(2, '0')}`,
      canvas,
      enabled: true,
      offsetX: 0,
      offsetY: 0,
      hold: pose.hold,
    };
  });
}

export function synthesizeTurnaroundFrames(
  sourceCanvas: HTMLCanvasElement,
  directions: 8 | 16,
  stackDepth: number,
  scaling: ScalingMode,
  baseName: string,
  nextId: () => number,
  paletteLock?: RgbColor[]
): SpriteFrame[] {
  const trimmedSource = trimCanvas(cloneCanvas(sourceCanvas));
  const frames: SpriteFrame[] = [];
  for (let i = 0; i < directions; i++) {
    const yawDeg = evaluateMultiDirectionYawDeg(i, directions, directions);
    const rad = (yawDeg * Math.PI) / 180;
    const facingX = Math.cos(rad) < -0.15 ? -1 : 1;
    const pose: MotionPose = {
      frameIndex: i,
      phaseLabel: `Dir ${yawDeg}°`,
      txRatio: 0,
      tyRatio: -Math.abs(Math.sin(rad)) * 0.04,
      sx: facingX * (0.94 + Math.abs(Math.cos(rad)) * 0.06),
      sy: 1,
      rotationDeg: Math.sin(rad) * 8,
      skewXDeg: Math.sin(rad) * 4,
      pivotYRatio: 0.9,
      hold: 1,
      flashAmount: 0,
      shadowScaleX: 1,
      shadowAlpha: 0.25,
      smearDeltaXRatio: 0,
      smearDeltaYRatio: 0,
    };
    const canvas = renderMotionPoseToCanvas(trimmedSource, pose, {
      scaling,
      groundShadow: true,
      preTrimmed: true,
      stackDepth: Math.max(6, stackDepth),
      stackYawDeg: yawDeg,
      paletteLock,
    });
    frames.push({
      id: nextId(),
      name: `${baseName}_${directions}dir_${String(i + 1).padStart(2, '0')}`,
      canvas,
      enabled: true,
      offsetX: 0,
      offsetY: 0,
      hold: 1,
    });
  }
  return frames;
}

export interface PackedSheetResult {
  activeClipProcessedFrames: HTMLCanvasElement[];
  activeClipHolds: number[];
  processedFrames: HTMLCanvasElement[];
  sheetCanvas: HTMLCanvasElement;
  sheetWidth: number;
  sheetHeight: number;
  cellWidth: number;
  cellHeight: number;
  placements: Array<{ x: number; y: number; w: number; h: number }>;
  atlasData: Record<string, unknown>;
}

export function processAndPackClips(
  clips: AnimationClip[],
  activeClipId: string,
  settings: EditorSettings,
  fps: number
): PackedSheetResult {
  const targetClips =
    settings.packScope === 'all-clips'
      ? clips
      : clips.filter((c) => c.id === activeClipId);

  const flatEntries: Array<{
    clipId: string;
    clipName: string;
    clipFps: number;
    frameIndexInClip: number;
    meta: SpriteFrame;
    canvas: HTMLCanvasElement;
  }> = [];

  for (const clip of targetClips) {
    const activeFrames = clip.frames.filter((f) => f.enabled);
    const clipCleanName = clip.name.trim() || settings.prefix.trim() || 'clip';
    activeFrames.forEach((f, idx) => {
      let c = cloneCanvas(f.canvas);
      if (settings.removeBg) {
        c = applyBackgroundRemovalCanvas(c, settings);
      }
      if (settings.autoTrim) {
        c = trimCanvas(c);
      }
      flatEntries.push({
        clipId: clip.id,
        clipName: clipCleanName,
        clipFps: clip.fps || fps,
        frameIndexInClip: idx,
        meta: f,
        canvas: c,
      });
    });
  }

  const { cellWidth, cellHeight } = resolveCellDimensions(
    flatEntries.map((x) => ({ width: x.canvas.width, height: x.canvas.height })),
    settings.cellSizeMode,
    settings.customW,
    settings.customH
  );

  const normalized = flatEntries.map((entry) => {
    const out = document.createElement('canvas');
    out.width = cellWidth;
    out.height = cellHeight;
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = settings.scaling === 'smooth';
      const { dx, dy, dw, dh } = computeFramePlacement(
        entry.canvas.width,
        entry.canvas.height,
        cellWidth,
        cellHeight,
        settings.anchor,
        entry.meta.offsetX,
        entry.meta.offsetY
      );
      ctx.drawImage(entry.canvas, 0, 0, entry.canvas.width, entry.canvas.height, dx, dy, dw, dh);
    }
    return { ...entry, canvas: out };
  });

  const geometry = computePackingGeometry(
    normalized.length,
    cellWidth,
    cellHeight,
    settings.padding,
    settings.layout,
    settings.packCols
  );

  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = geometry.sheetWidth;
  sheetCanvas.height = geometry.sheetHeight;
  const sCtx = sheetCanvas.getContext('2d');
  if (sCtx) {
    sCtx.imageSmoothingEnabled = false;
  }

  const safePrefix = settings.prefix.trim() || 'sprite';
  const multiClipMode = settings.packScope === 'all-clips' && clips.length > 1;

  const rects = normalized.map((entry, i) => {
    const place = geometry.placements[i];
    if (sCtx && place) {
      sCtx.drawImage(entry.canvas, place.x, place.y);
    }
    const baseKey = multiClipMode ? `${safePrefix}_${entry.clipName}` : safePrefix;
    const hold = entry.meta.hold > 0 ? entry.meta.hold : 1;
    const durationMs = Math.round((1000 * hold) / Math.max(1, entry.clipFps));
    return {
      key: `${baseKey}_${String(entry.frameIndexInClip).padStart(2, '0')}`,
      clipName: entry.clipName,
      sourceName: entry.meta.name,
      x: place.x,
      y: place.y,
      w: cellWidth,
      h: cellHeight,
      hold,
      durationMs,
    };
  });

  const atlasData = buildAtlasJson({
    rects,
    sheetWidth: geometry.sheetWidth,
    sheetHeight: geometry.sheetHeight,
    cellWidth,
    cellHeight,
    cols: geometry.cols,
    rows: geometry.rows,
    padding: settings.padding,
    fps,
    prefix: safePrefix,
    autoTrim: settings.autoTrim,
    atlasFormat: settings.atlasFormat,
  });

  const activeEntries = normalized.filter((entry) => entry.clipId === activeClipId);
  const activeClipProcessedFrames = activeEntries.map((entry) => entry.canvas);
  const activeClipHolds = activeEntries.map((entry) =>
    entry.meta.hold > 0 ? entry.meta.hold : 1
  );

  return {
    activeClipProcessedFrames,
    activeClipHolds,
    processedFrames: normalized.map((x) => x.canvas),
    sheetCanvas,
    sheetWidth: geometry.sheetWidth,
    sheetHeight: geometry.sheetHeight,
    cellWidth,
    cellHeight,
    placements: geometry.placements,
    atlasData,
  };
}

export function exportFramesToGifBlob(
  frames: HTMLCanvasElement[],
  options: {
    fps: number;
    zoom: number;
    pingPong: boolean;
    scaling: ScalingMode;
    backdrop: BackdropMode;
    holds?: number[];
  }
): Blob {
  if (frames.length === 0) {
    throw new Error('No frames to export');
  }

  const holds = frames.map((_, i) => options.holds?.[i] ?? 1);
  const indexedSeq = frames.map((canvas, i) => ({ canvas, hold: holds[i] }));
  const sequence =
    options.pingPong && indexedSeq.length > 2
      ? [...indexedSeq, ...indexedSeq.slice(1, -1).reverse()]
      : indexedSeq;

  const scale = Math.max(1, Math.round(options.zoom));
  const w = Math.max(1, sequence[0].canvas.width * scale);
  const h = Math.max(1, sequence[0].canvas.height * scale);

  const scratch = document.createElement('canvas');
  scratch.width = w;
  scratch.height = h;
  const ctx = scratch.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D context unavailable');

  const baseDelayCs = 100 / Math.max(1, options.fps);

  const gifInputs: GifFrameInput[] = sequence.map(({ canvas: frame, hold }) => {
    ctx.clearRect(0, 0, w, h);
    if (options.backdrop === 'dark') {
      ctx.fillStyle = '#0b0e14';
      ctx.fillRect(0, 0, w, h);
    } else if (options.backdrop === 'light') {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.imageSmoothingEnabled = options.scaling === 'smooth';
    ctx.drawImage(frame, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    return {
      width: w,
      height: h,
      rgba: imgData.data,
      delayCs: Math.max(2, Math.round(baseDelayCs * Math.max(0.25, hold))),
    };
  });

  const bytes = encodeAnimatedGif(gifInputs, options.fps);
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'image/gif' });
}

export async function exportFramesToWebmBlob(
  frames: HTMLCanvasElement[],
  options: {
    fps: number;
    zoom: number;
    pingPong: boolean;
    scaling: ScalingMode;
    backdrop: BackdropMode;
    holds?: number[];
    audioUrl?: string;
  }
): Promise<Blob> {
  if (frames.length === 0) {
    throw new Error('No frames to export');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('WebM recording is not supported in this browser');
  }

  const holds = frames.map((_, i) => options.holds?.[i] ?? 1);
  const indexedSeq = frames.map((canvas, i) => ({ canvas, hold: holds[i] }));
  const sequence =
    options.pingPong && indexedSeq.length > 2
      ? [...indexedSeq, ...indexedSeq.slice(1, -1).reverse()]
      : indexedSeq;

  const scale = Math.max(1, Math.round(options.zoom));
  const w = Math.max(2, sequence[0].canvas.width * scale);
  const h = Math.max(2, sequence[0].canvas.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D context unavailable');

  const videoStream = canvas.captureStream(Math.max(1, options.fps));
  let combinedStream: MediaStream = videoStream;
  let audioCtx: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;

  if (options.audioUrl) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const res = await fetch(options.audioUrl);
        const buf = await res.arrayBuffer();
        audioCtx = new AudioCtx();
        const decoded = await audioCtx.decodeAudioData(buf);
        const dest = audioCtx.createMediaStreamDestination();
        audioSource = audioCtx.createBufferSource();
        audioSource.buffer = decoded;
        audioSource.loop = true;
        audioSource.connect(dest);
        combinedStream = new MediaStream([
          ...videoStream.getVideoTracks(),
          ...dest.stream.getAudioTracks(),
        ]);
      }
    } catch {
      combinedStream = videoStream;
    }
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, { mimeType });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      try {
        audioSource?.stop();
      } catch {
        // already stopped
      }
      audioCtx?.close().catch(() => {});
      resolve(new Blob(chunks, { type: 'video/webm' }));
    };
    recorder.onerror = () => {
      audioCtx?.close().catch(() => {});
      reject(new Error('WebM recording failed'));
    };
  });

  recorder.start();
  if (audioSource) {
    try {
      audioSource.start(0);
    } catch {
      // fallback without audio start
    }
  }
  const baseFrameMs = 1000 / Math.max(1, options.fps);
  const totalLoops = options.audioUrl ? 1 : 2;
  for (let loop = 0; loop < totalLoops; loop++) {
    for (const { canvas: frame, hold } of sequence) {
      ctx.fillStyle = options.backdrop === 'light' ? '#e2e8f0' : '#0b0e14';
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = options.scaling === 'smooth';
      ctx.drawImage(frame, 0, 0, w, h);
      const waitMs = Math.max(33, Math.round(baseFrameMs * Math.max(0.25, hold)));
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
  recorder.stop();
  return done;
}

function sanitizeSvgMarkup(rawSvg: string): string {
  return rawSvg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '');
}

export async function renderBlueprintToCanvas(
  blueprint: TextSpriteBlueprint
): Promise<HTMLCanvasElement> {
  if (blueprint.kind === 'pixel') {
    const scale = blueprint.width >= 24 ? 3 : 4;
    return createPixelArtCanvas(blueprint.rows, blueprint.palette, scale);
  }

  if (blueprint.kind === 'image') {
    return new Promise<HTMLCanvasElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const targetSize = blueprint.width || 128;
        const canvas = document.createElement('canvas');
        canvas.width = targetSize;
        canvas.height = targetSize;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          const scale = Math.min(targetSize / img.width, targetSize / img.height);
          const dw = Math.round(img.width * scale);
          const dh = Math.round(img.height * scale);
          const dx = Math.floor((targetSize - dw) / 2);
          const dy = Math.floor((targetSize - dh) / 2);
          ctx.drawImage(img, dx, dy, dw, dh);
        }
        resolve(canvas);
      };
      img.onerror = () => reject(new Error('Could not decode generated image sprite'));
      img.src = blueprint.dataUrl;
    });
  }

  const safeSvg = sanitizeSvgMarkup(blueprint.svgMarkup);
  const blob = new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  return new Promise<HTMLCanvasElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = blueprint.width || 128;
      canvas.height = blueprint.height || 128;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not rasterize vector sprite SVG'));
    };
    img.src = url;
  });
}

export async function materializeTextToVideoClips(
  plan: TextToVideoPlan,
  scaling: ScalingMode,
  nextId: () => number
): Promise<{
  clips: AnimationClip[];
  clipIdMap: Map<string, string>;
}> {
  const actorCanvases = new Map<string, HTMLCanvasElement>();
  for (const actor of plan.actors) {
    const canvas = await renderBlueprintToCanvas(actor.blueprint);
    actorCanvases.set(actor.id, canvas);
  }

  const stamp = Date.now();
  const baseMotion = createDefaultMotionConfig();
  const clips: AnimationClip[] = [];
  const clipIdMap = new Map<string, string>();

  plan.clipPlans.forEach((cp, idx) => {
    const actorCanvas = actorCanvases.get(cp.actorId);
    if (!actorCanvas) return;
    const synth = synthesizeMotionClipFrames(
      actorCanvas,
      {
        ...baseMotion,
        preset: cp.motionPreset,
        styleId: plan.animationStyle,
        frameCount: cp.frameCount,
      },
      scaling,
      cp.clipName,
      nextId
    );
    const runtimeClipId = `ttv_${stamp}_${idx}_${cp.clipName}`;
    clipIdMap.set(cp.clipId, runtimeClipId);
    clips.push({
      id: runtimeClipId,
      name: cp.clipName,
      fps: cp.fps,
      pingPong: false,
      frames: synth.frames,
    });
  });

  return { clips, clipIdMap };
}
