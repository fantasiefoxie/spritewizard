import type {
  AnchorMode,
  AtlasFormat,
  CellSizeMode,
  MotionPresetId,
  MotionSynthesisConfig,
  PackingLayout,
  ScalingMode,
} from '../types/sprite';
import type { AnimationStyleId } from './animationStyles';
import { findTrimBoundsFromRgba } from './imageProcessing';
import {
  createDefaultMotionConfig,
  evaluateMotionPose,
  type MotionPose,
} from './motionSynthesizer';
import {
  buildAtlasJson,
  computeFramePlacement,
  computePackingGeometry,
  resolveCellDimensions,
} from './spritePacking';
import type { GeneratedPixelBlueprint, TextSpriteBlueprint } from './textToSprite';

export interface RgbaImage {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

export function hexToRgba(hex: string): [number, number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) || 0;
    const g = parseInt(clean[1] + clean[1], 16) || 0;
    const b = parseInt(clean[2] + clean[2], 16) || 0;
    return [r, g, b, 255];
  }
  if (clean.length >= 6) {
    const r = parseInt(clean.slice(0, 2), 16) || 0;
    const g = parseInt(clean.slice(2, 4), 16) || 0;
    const b = parseInt(clean.slice(4, 6), 16) || 0;
    const a = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) || 255 : 255;
    return [r, g, b, a];
  }
  return [0, 0, 0, 255];
}

export function upscaleRgbaNearest(src: RgbaImage, scale: number): RgbaImage {
  const factor = Math.max(1, Math.min(8, Math.round(scale)));
  if (factor === 1) {
    return { width: src.width, height: src.height, rgba: new Uint8ClampedArray(src.rgba) };
  }
  const w = src.width * factor;
  const h = src.height * factor;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = Math.floor(y / factor);
    for (let x = 0; x < w; x++) {
      const sx = Math.floor(x / factor);
      const si = (sy * src.width + sx) * 4;
      const di = (y * w + x) * 4;
      out[di] = src.rgba[si];
      out[di + 1] = src.rgba[si + 1];
      out[di + 2] = src.rgba[si + 2];
      out[di + 3] = src.rgba[si + 3];
    }
  }
  return { width: w, height: h, rgba: out };
}

export function trimRgbaImage(img: RgbaImage): RgbaImage {
  const bounds = findTrimBoundsFromRgba(img.rgba, img.width, img.height);
  if (!bounds) {
    return { width: img.width, height: img.height, rgba: new Uint8ClampedArray(img.rgba) };
  }
  const out = new Uint8ClampedArray(bounds.width * bounds.height * 4);
  for (let y = 0; y < bounds.height; y++) {
    const srcStart = ((bounds.y + y) * img.width + bounds.x) * 4;
    const dstStart = y * bounds.width * 4;
    out.set(img.rgba.subarray(srcStart, srcStart + bounds.width * 4), dstStart);
  }
  return { width: bounds.width, height: bounds.height, rgba: out };
}

export function rasterizePixelBlueprint(
  blueprint: GeneratedPixelBlueprint,
  scale = 2
): RgbaImage {
  const w = Math.max(1, blueprint.width);
  const h = Math.max(1, blueprint.height);
  const base = new Uint8ClampedArray(w * h * 4);
  const colorCache = new Map<string, [number, number, number, number]>();

  for (const [sym, hex] of Object.entries(blueprint.palette)) {
    colorCache.set(sym, hexToRgba(hex));
  }

  for (let y = 0; y < h; y++) {
    const row = blueprint.rows[y] ?? '';
    for (let x = 0; x < w; x++) {
      const ch = row[x] ?? '.';
      if (ch === '.' || ch === ' ') continue;
      const rgba = colorCache.get(ch);
      if (!rgba) continue;
      const idx = (y * w + x) * 4;
      base[idx] = rgba[0];
      base[idx + 1] = rgba[1];
      base[idx + 2] = rgba[2];
      base[idx + 3] = rgba[3];
    }
  }

  return upscaleRgbaNearest({ width: w, height: h, rgba: base }, scale);
}

/**
 * Software rasterizer for vector SVG blueprints when operating headlessly without a browser DOM.
 * Extracts circle/ellipse/rect/path bounding shapes cleanly so vector prompts also yield valid PNG sprites in CLI/MCP.
 */
export function rasterizeVectorFallbackRgba(svgMarkup: string, targetSize = 64): RgbaImage {
  const size = Math.max(24, Math.min(256, Math.round(targetSize)));
  const out = new Uint8ClampedArray(size * size * 4);
  const scale = size / 128;

  const paintPixel = (x: number, y: number, col: [number, number, number, number]) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    const srcA = col[3] / 255;
    if (srcA <= 0) return;
    const dstA = out[i + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0) return;
    out[i] = Math.round((col[0] * srcA + out[i] * dstA * (1 - srcA)) / outA);
    out[i + 1] = Math.round((col[1] * srcA + out[i + 1] * dstA * (1 - srcA)) / outA);
    out[i + 2] = Math.round((col[2] * srcA + out[i + 2] * dstA * (1 - srcA)) / outA);
    out[i + 3] = Math.round(outA * 255);
  };

  const getAttr = (tag: string, name: string): string | null => {
    const m = tag.match(new RegExp(`${name}=["']([^"']+)["']`, 'i'));
    return m ? m[1] : null;
  };

  const tags = svgMarkup.match(/<(circle|ellipse|rect)\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const fill = getAttr(tag, 'fill');
    const stroke = getAttr(tag, 'stroke');
    const strokeW = parseFloat(getAttr(tag, 'stroke-width') ?? '0') * scale;
    const fillCol = fill && fill !== 'none' ? hexToRgba(fill) : null;
    const strokeCol = stroke && stroke !== 'none' ? hexToRgba(stroke) : null;

    if (/^<circle/i.test(tag)) {
      const cx = parseFloat(getAttr(tag, 'cx') ?? '64') * scale;
      const cy = parseFloat(getAttr(tag, 'cy') ?? '64') * scale;
      const r = parseFloat(getAttr(tag, 'r') ?? '20') * scale;
      const outer = r + strokeW * 0.5;
      const inner = Math.max(0, r - strokeW * 0.5);
      for (let y = Math.floor(cy - outer - 1); y <= Math.ceil(cy + outer + 1); y++) {
        for (let x = Math.floor(cx - outer - 1); x <= Math.ceil(cx + outer + 1); x++) {
          const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (strokeCol && strokeW > 0 && dist <= outer && dist >= inner) {
            paintPixel(x, y, strokeCol);
          } else if (fillCol && dist <= r) {
            paintPixel(x, y, fillCol);
          }
        }
      }
    } else if (/^<ellipse/i.test(tag)) {
      const cx = parseFloat(getAttr(tag, 'cx') ?? '64') * scale;
      const cy = parseFloat(getAttr(tag, 'cy') ?? '64') * scale;
      const rx = Math.max(1, parseFloat(getAttr(tag, 'rx') ?? '24') * scale);
      const ry = Math.max(1, parseFloat(getAttr(tag, 'ry') ?? '20') * scale);
      const outerRx = rx + strokeW * 0.5;
      const outerRy = ry + strokeW * 0.5;
      const innerRx = Math.max(0.5, rx - strokeW * 0.5);
      const innerRy = Math.max(0.5, ry - strokeW * 0.5);
      for (let y = Math.floor(cy - outerRy - 1); y <= Math.ceil(cy + outerRy + 1); y++) {
        for (let x = Math.floor(cx - outerRx - 1); x <= Math.ceil(cx + outerRx + 1); x++) {
          const dx = x + 0.5 - cx;
          const dy = y + 0.5 - cy;
          const normOuter = (dx * dx) / (outerRx * outerRx) + (dy * dy) / (outerRy * outerRy);
          const normBase = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
          const normInner = (dx * dx) / (innerRx * innerRx) + (dy * dy) / (innerRy * innerRy);
          if (strokeCol && strokeW > 0 && normOuter <= 1 && normInner >= 1) {
            paintPixel(x, y, strokeCol);
          } else if (fillCol && normBase <= 1) {
            paintPixel(x, y, fillCol);
          }
        }
      }
    } else if (/^<rect/i.test(tag)) {
      const rx0 = parseFloat(getAttr(tag, 'x') ?? '40') * scale;
      const ry0 = parseFloat(getAttr(tag, 'y') ?? '40') * scale;
      const rw = parseFloat(getAttr(tag, 'width') ?? '32') * scale;
      const rh = parseFloat(getAttr(tag, 'height') ?? '32') * scale;
      const halfS = strokeW * 0.5;
      for (let y = Math.floor(ry0 - halfS); y <= Math.ceil(ry0 + rh + halfS); y++) {
        for (let x = Math.floor(rx0 - halfS); x <= Math.ceil(rx0 + rw + halfS); x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          const inOuter = px >= rx0 - halfS && px <= rx0 + rw + halfS && py >= ry0 - halfS && py <= ry0 + rh + halfS;
          const inInner = px >= rx0 + halfS && px <= rx0 + rw - halfS && py >= ry0 + halfS && py <= ry0 + rh - halfS;
          const inBase = px >= rx0 && px <= rx0 + rw && py >= ry0 && py <= ry0 + rh;
          if (strokeCol && strokeW > 0 && inOuter && !inInner) {
            paintPixel(x, y, strokeCol);
          } else if (fillCol && inBase) {
            paintPixel(x, y, fillCol);
          }
        }
      }
    }
  }

  return trimRgbaImage({ width: size, height: size, rgba: out });
}

export function rasterizeBlueprintToRgba(
  blueprint: TextSpriteBlueprint,
  pixelScale = 2
): RgbaImage {
  if (blueprint.kind === 'pixel') {
    return trimRgbaImage(rasterizePixelBlueprint(blueprint, pixelScale));
  }
  if (blueprint.kind === 'vector') {
    return rasterizeVectorFallbackRgba(blueprint.svgMarkup, 32 * pixelScale);
  }
  // Empty 16x16 fallback if an unknown image blueprint cannot be decoded offline
  return { width: 16, height: 16, rgba: new Uint8ClampedArray(16 * 16 * 4) };
}

function sampleRgbaNearestOrBilinear(
  src: RgbaImage,
  fx: number,
  fy: number,
  smooth: boolean
): [number, number, number, number] {
  if (!smooth) {
    const ix = Math.round(fx);
    const iy = Math.round(fy);
    if (ix < 0 || iy < 0 || ix >= src.width || iy >= src.height) return [0, 0, 0, 0];
    const i = (iy * src.width + ix) * 4;
    return [src.rgba[i], src.rgba[i + 1], src.rgba[i + 2], src.rgba[i + 3]];
  }

  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fx - x0;
  const ty = fy - y0;
  const get = (cx: number, cy: number): [number, number, number, number] => {
    if (cx < 0 || cy < 0 || cx >= src.width || cy >= src.height) return [0, 0, 0, 0];
    const idx = (cy * src.width + cx) * 4;
    return [src.rgba[idx], src.rgba[idx + 1], src.rgba[idx + 2], src.rgba[idx + 3]];
  };

  const c00 = get(x0, y0);
  const c10 = get(x0 + 1, y0);
  const c01 = get(x0, y0 + 1);
  const c11 = get(x0 + 1, y0 + 1);

  const w00 = (1 - tx) * (1 - ty);
  const w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty;
  const w11 = tx * ty;

  const a = c00[3] * w00 + c10[3] * w10 + c01[3] * w01 + c11[3] * w11;
  if (a < 1) return [0, 0, 0, 0];
  const r =
    (c00[0] * c00[3] * w00 +
      c10[0] * c10[3] * w10 +
      c01[0] * c01[3] * w01 +
      c11[0] * c11[3] * w11) /
    a;
  const g =
    (c00[1] * c00[3] * w00 +
      c10[1] * c10[3] * w10 +
      c01[1] * c01[3] * w01 +
      c11[1] * c11[3] * w11) /
    a;
  const b =
    (c00[2] * c00[3] * w00 +
      c10[2] * c10[3] * w10 +
      c01[2] * c01[3] * w01 +
      c11[2] * c11[3] * w11) /
    a;

  return [Math.round(r), Math.round(g), Math.round(b), Math.round(a)];
}

export function renderMotionPoseToRgba(
  trimmedSource: RgbaImage,
  pose: MotionPose,
  options: {
    scaling?: ScalingMode;
    groundShadow?: boolean;
  } = {}
): RgbaImage {
  const sw = trimmedSource.width;
  const sh = trimmedSource.height;
  const marginX = Math.max(8, Math.round(sw * 0.52));
  const marginTop = Math.max(10, Math.round(sh * 0.55));
  const marginBottom = Math.max(6, Math.round(sh * 0.25));
  const outW = sw + marginX * 2;
  const outH = sh + marginTop + marginBottom;
  const out = new Uint8ClampedArray(outW * outH * 4);

  const smooth = options.scaling === 'smooth';
  const baselineY = marginTop + sh;
  const baseCenterX = marginX + sw * 0.5;

  const blendOver = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    if (x < 0 || y < 0 || x >= outW || y >= outH || a <= 0) return;
    const i = (y * outW + x) * 4;
    const sa = a / 255;
    const da = out[i + 3] / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) return;
    out[i] = Math.round((r * sa + out[i] * da * (1 - sa)) / oa);
    out[i + 1] = Math.round((g * sa + out[i + 1] * da * (1 - sa)) / oa);
    out[i + 2] = Math.round((b * sa + out[i + 2] * da * (1 - sa)) / oa);
    out[i + 3] = Math.round(oa * 255);
  };

  if (options.groundShadow !== false && pose.shadowAlpha > 0.01) {
    const shCenterX = baseCenterX + pose.txRatio * sw;
    const shCenterY = baselineY + 2;
    const rx = Math.max(3, sw * 0.44 * pose.shadowScaleX);
    const ry = Math.max(1.5, Math.max(2, sh * 0.09) * pose.shadowScaleX);
    const alphaByte = Math.round(Math.min(1, Math.max(0, pose.shadowAlpha * 0.48)) * 255);
    for (let y = Math.floor(shCenterY - ry - 1); y <= Math.ceil(shCenterY + ry + 1); y++) {
      for (let x = Math.floor(shCenterX - rx - 1); x <= Math.ceil(shCenterX + rx + 1); x++) {
        const dx = (x + 0.5 - shCenterX) / rx;
        const dy = (y + 0.5 - shCenterY) / ry;
        if (dx * dx + dy * dy <= 1) {
          blendOver(x, y, 8, 12, 22, alphaByte);
        }
      }
    }
  }

  const drawTransformedPass = (
    offsetX: number,
    offsetY: number,
    alphaMul: number,
    flashAmt: number
  ) => {
    const anchorX = baseCenterX + pose.txRatio * sw + offsetX;
    const anchorY =
      marginTop + sh * pose.pivotYRatio + pose.tyRatio * sh + offsetY;
    const rad = (pose.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const skewTan = Math.tan((pose.skewXDeg * Math.PI) / 180);
    const sxSafe = Math.abs(pose.sx) < 0.05 ? (pose.sx < 0 ? -0.05 : 0.05) : pose.sx;
    const sySafe = Math.abs(pose.sy) < 0.05 ? 0.05 : pose.sy;

    for (let py = 0; py < outH; py++) {
      for (let px = 0; px < outW; px++) {
        const dx = px + 0.5 - anchorX;
        const dy = py + 0.5 - anchorY;
        // Inverse rotation
        const rx = dx * cos + dy * sin;
        const ry = -dx * sin + dy * cos;
        // Inverse skew (x' = x + skew * y)
        const unskewX = rx - skewTan * ry;
        // Inverse scale + pivot back to source coords
        const srcX = unskewX / sxSafe + sw * 0.5 - 0.5;
        const srcY = ry / sySafe + sh * pose.pivotYRatio - 0.5;
        if (srcX < -0.5 || srcY < -0.5 || srcX > sw - 0.5 || srcY > sh - 0.5) continue;

        const [r0, g0, b0, a0] = sampleRgbaNearestOrBilinear(trimmedSource, srcX, srcY, smooth);
        if (a0 === 0) continue;

        const r = flashAmt > 0 ? Math.round(r0 + (255 - r0) * flashAmt) : r0;
        const g = flashAmt > 0 ? Math.round(g0 + (255 - g0) * flashAmt) : g0;
        const b = flashAmt > 0 ? Math.round(b0 + (255 - b0) * flashAmt) : b0;
        const a = Math.round(a0 * alphaMul);
        blendOver(px, py, r, g, b, a);
      }
    }
  };

  if (Math.abs(pose.smearDeltaXRatio) > 0.015 || Math.abs(pose.smearDeltaYRatio) > 0.015) {
    drawTransformedPass(-pose.smearDeltaXRatio * sw * 0.9, -pose.smearDeltaYRatio * sh * 0.9, 0.22, 0);
    drawTransformedPass(-pose.smearDeltaXRatio * sw * 0.45, -pose.smearDeltaYRatio * sh * 0.45, 0.36, 0);
  }

  drawTransformedPass(0, 0, 1, pose.flashAmount);

  return { width: outW, height: outH, rgba: out };
}

export interface HeadlessMotionSheetResult {
  preset: MotionPresetId;
  styleId: AnimationStyleId;
  frameCount: number;
  fps: number;
  frameWidth: number;
  frameHeight: number;
  sheetWidth: number;
  sheetHeight: number;
  sheetRgba: Uint8ClampedArray;
  frames: Array<{
    name: string;
    hold: number;
    phaseLabel: string;
    image: RgbaImage;
  }>;
  atlasJson: Record<string, unknown>;
}

export function synthesizeHeadlessMotionSheet(options: {
  sourceImage: RgbaImage;
  clipName: string;
  prefix?: string;
  preset?: MotionPresetId;
  styleId?: AnimationStyleId;
  frameCount?: number;
  fps?: number;
  padding?: number;
  layout?: PackingLayout;
  packCols?: number;
  cellSizeMode?: CellSizeMode;
  anchor?: AnchorMode;
  scaling?: ScalingMode;
  atlasFormat?: AtlasFormat;
}): HeadlessMotionSheetResult {
  const baseCfg = createDefaultMotionConfig();
  const preset = options.preset ?? baseCfg.preset;
  const styleId = options.styleId ?? baseCfg.styleId ?? 'pixar-3d';
  const frameCount = Math.max(2, Math.min(32, Math.round(options.frameCount ?? baseCfg.frameCount)));
  const fps = Math.max(1, Math.min(60, Math.round(options.fps ?? 12)));
  const padding = Math.max(0, Math.min(32, Math.round(options.padding ?? 2)));
  const layout: PackingLayout = options.layout ?? 'row';
  const packCols = Math.max(1, Math.min(16, Math.round(options.packCols ?? 4)));
  const anchor: AnchorMode = options.anchor ?? 'bottom-center';
  const scaling: ScalingMode = options.scaling ?? 'pixel';
  const atlasFormat: AtlasFormat = options.atlasFormat ?? 'hash';
  const prefix = (options.prefix || options.clipName || 'sprite').trim();

  const config: MotionSynthesisConfig = {
    ...baseCfg,
    preset,
    styleId,
    frameCount,
  };

  const trimmedSource = trimRgbaImage(options.sourceImage);
  const renderedFrames: Array<{
    name: string;
    hold: number;
    phaseLabel: string;
    image: RgbaImage;
  }> = [];

  for (let i = 0; i < frameCount; i++) {
    const pose = evaluateMotionPose(i, frameCount, config);
    const img = renderMotionPoseToRgba(trimmedSource, pose, {
      scaling,
      groundShadow: true,
    });
    renderedFrames.push({
      name: `${prefix}_${String(i + 1).padStart(2, '0')}`,
      hold: pose.hold,
      phaseLabel: pose.phaseLabel,
      image: img,
    });
  }

  return packHeadlessRgbaFrames({
    frames: renderedFrames.map((f) => ({
      name: f.name,
      hold: f.hold,
      phaseLabel: f.phaseLabel,
      image: f.image,
    })),
    clipName: options.clipName || preset,
    prefix,
    preset,
    styleId,
    fps,
    padding,
    layout,
    packCols,
    cellSizeMode: options.cellSizeMode ?? 'auto',
    anchor,
    atlasFormat,
  });
}

export function packHeadlessRgbaFrames(options: {
  frames: Array<{ name: string; hold?: number; phaseLabel?: string; image: RgbaImage }>;
  clipName: string;
  prefix?: string;
  preset?: MotionPresetId;
  styleId?: AnimationStyleId;
  fps?: number;
  padding?: number;
  layout?: PackingLayout;
  packCols?: number;
  cellSizeMode?: CellSizeMode;
  anchor?: AnchorMode;
  atlasFormat?: AtlasFormat;
}): HeadlessMotionSheetResult {
  const frames = options.frames;
  const maxW = Math.max(1, ...frames.map((f) => f.image.width));
  const maxH = Math.max(1, ...frames.map((f) => f.image.height));
  const { cellWidth, cellHeight } = resolveCellDimensions(
    frames.map((f) => ({ width: f.image.width, height: f.image.height })),
    options.cellSizeMode ?? 'auto',
    maxW,
    maxH
  );
  const padding = Math.max(0, Math.min(32, Math.round(options.padding ?? 2)));
  const layout: PackingLayout = options.layout ?? 'row';
  const packCols = Math.max(1, Math.min(16, Math.round(options.packCols ?? 4)));
  const anchor: AnchorMode = options.anchor ?? 'bottom-center';
  const fps = Math.max(1, Math.min(60, Math.round(options.fps ?? 12)));
  const atlasFormat: AtlasFormat = options.atlasFormat ?? 'hash';
  const prefix = (options.prefix || options.clipName || 'sprite').trim();

  const geometry = computePackingGeometry(
    frames.length,
    cellWidth,
    cellHeight,
    padding,
    layout,
    packCols
  );
  const sheetRgba = new Uint8ClampedArray(geometry.sheetWidth * geometry.sheetHeight * 4);
  const rects = geometry.placements.map((rect, idx) => {
    const f = frames[idx];
    const placement = computeFramePlacement(
      f.image.width,
      f.image.height,
      cellWidth,
      cellHeight,
      anchor
    );
    const destX0 = Math.round(rect.x + placement.dx);
    const destY0 = Math.round(rect.y + placement.dy);
    const copyW = Math.min(f.image.width, Math.round(placement.dw));
    const copyH = Math.min(f.image.height, Math.round(placement.dh));

    for (let y = 0; y < copyH; y++) {
      const sy = Math.min(f.image.height - 1, Math.floor((y / copyH) * f.image.height));
      const py = destY0 + y;
      if (py < 0 || py >= geometry.sheetHeight) continue;
      for (let x = 0; x < copyW; x++) {
        const sx = Math.min(f.image.width - 1, Math.floor((x / copyW) * f.image.width));
        const px = destX0 + x;
        if (px < 0 || px >= geometry.sheetWidth) continue;
        const si = (sy * f.image.width + sx) * 4;
        const di = (py * geometry.sheetWidth + px) * 4;
        sheetRgba[di] = f.image.rgba[si];
        sheetRgba[di + 1] = f.image.rgba[si + 1];
        sheetRgba[di + 2] = f.image.rgba[si + 2];
        sheetRgba[di + 3] = f.image.rgba[si + 3];
      }
    }

    const hold = f.hold ?? 1;
    return {
      key: `${prefix}_${String(idx + 1).padStart(2, '0')}`,
      clipName: options.clipName || 'clip',
      sourceName: f.name,
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      hold,
      durationMs: Math.max(10, Math.round((1000 / fps) * hold)),
    };
  });

  const atlasJson = buildAtlasJson({
    rects,
    sheetWidth: geometry.sheetWidth,
    sheetHeight: geometry.sheetHeight,
    cellWidth,
    cellHeight,
    cols: geometry.cols,
    rows: geometry.rows,
    padding,
    fps,
    prefix,
    autoTrim: true,
    atlasFormat,
  });

  return {
    preset: options.preset ?? 'idle-breathe',
    styleId: options.styleId ?? 'pixar-3d',
    frameCount: frames.length,
    fps,
    frameWidth: cellWidth,
    frameHeight: cellHeight,
    sheetWidth: geometry.sheetWidth,
    sheetHeight: geometry.sheetHeight,
    sheetRgba,
    frames: frames.map((f, idx) => ({
      name: f.name || `${prefix}_${String(idx + 1).padStart(2, '0')}`,
      hold: f.hold ?? 1,
      phaseLabel: f.phaseLabel ?? 'Frame',
      image: f.image,
    })),
    atlasJson,
  };
}

export function encodeMonoFloatToWavBytes(
  samples: Float32Array,
  sampleRate = 22050
): Uint8Array {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
    offset += 2;
  }

  return new Uint8Array(buf);
}
