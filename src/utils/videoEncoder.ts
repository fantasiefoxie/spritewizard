import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4ArrayBufferTarget } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmArrayBufferTarget } from 'webm-muxer';
import type { AnimationClip, ScalingMode } from '../types/sprite';
import {
  evaluateActorEntrance,
  generateStageParticles,
  getAnimationStyleProfile,
  type AnimationStyleId,
  type StageParticleMode,
} from './animationStyles';
import { encodeMonoFloatToWavBlob } from './audioIngester';
import type {
  MasterVideoFrame,
  SubtitleStyle,
  VideoBackdropPreset,
} from './videoSequencer';

export interface RenderMasterSceneOptions {
  backdrop: VideoBackdropPreset;
  scaling: ScalingMode;
  showSubtitles: boolean;
  subtitleStyle: SubtitleStyle;
  animationStyle?: AnimationStyleId;
  particleMode?: StageParticleMode;
  letterboxBars?: boolean;
}

function drawParallaxBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  preset: VideoBackdropPreset,
  parallaxOffset: number
): void {
  const floorY = Math.round(h * 0.78);

  if (preset === 'solid-dark') {
    ctx.fillStyle = '#0b0e14';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, floorY, w, h - floorY);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(w, floorY);
    ctx.stroke();
    return;
  }

  if (preset === 'solid-light') {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, floorY, w, h - floorY);
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(w, floorY);
    ctx.stroke();
    return;
  }

  if (preset === 'neon-city') {
    const sky = ctx.createLinearGradient(0, 0, 0, floorY);
    sky.addColorStop(0, '#070b19');
    sky.addColorStop(0.6, '#131836');
    sky.addColorStop(1, '#261447');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, floorY);

    // Distant synth moon/glow
    ctx.fillStyle = 'rgba(244, 114, 182, 0.18)';
    ctx.beginPath();
    ctx.arc(w * 0.72, floorY * 0.42, Math.min(w, h) * 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Far parallax skyscrapers
    const buildingW = Math.max(44, Math.round(w * 0.08));
    const shiftFar = (parallaxOffset * 0.28) % buildingW;
    ctx.fillStyle = '#11162b';
    for (let x = -buildingW; x < w + buildingW; x += buildingW) {
      const idx = Math.round((x + shiftFar) / buildingW);
      const bh = ((Math.abs(idx * 37) % 5) + 2) * (h * 0.065);
      const bx = x - shiftFar;
      ctx.fillRect(bx, floorY - bh, buildingW - 4, bh);
      // Neon window stripe
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(34, 211, 238, 0.28)' : 'rgba(244, 114, 182, 0.22)';
      ctx.fillRect(bx + 6, floorY - bh + 10, buildingW - 16, 4);
      ctx.fillStyle = '#11162b';
    }

    // Wet neon street floor + scrolling perspective markers
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
    floorGrad.addColorStop(0, '#0f172a');
    floorGrad.addColorStop(1, '#060913');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, w, h - floorY);

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(w, floorY);
    ctx.stroke();

    const step = Math.max(48, Math.round(w * 0.1));
    const shiftFloor = (parallaxOffset * 1.1) % step;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.lineWidth = 1.5;
    for (let x = -step; x < w + step; x += step) {
      const rx = x - shiftFloor;
      ctx.beginPath();
      ctx.moveTo(rx, floorY);
      ctx.lineTo(rx - w * 0.08, h);
      ctx.stroke();
    }
    return;
  }

  if (preset === 'pixel-meadow') {
    const sky = ctx.createLinearGradient(0, 0, 0, floorY);
    sky.addColorStop(0, '#1e3a8a');
    sky.addColorStop(1, '#38bdf8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, floorY);

    // Drifting clouds
    const cloudSpan = Math.max(140, w * 0.28);
    const cloudShift = (parallaxOffset * 0.2) % cloudSpan;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    for (let x = -cloudSpan; x < w + cloudSpan; x += cloudSpan) {
      const cx = x - cloudShift;
      ctx.fillRect(cx + 16, h * 0.16, 68, 18);
      ctx.fillRect(cx + 28, h * 0.12, 44, 14);
    }

    // Parallax hills
    const hillSpan = Math.max(180, w * 0.35);
    const hillShift = (parallaxOffset * 0.45) % hillSpan;
    ctx.fillStyle = '#15803d';
    for (let x = -hillSpan; x < w + hillSpan; x += hillSpan) {
      ctx.beginPath();
      ctx.arc(x - hillShift + hillSpan * 0.5, floorY + 20, hillSpan * 0.55, Math.PI, 0);
      ctx.fill();
    }

    // Grassy ground + dirt edge
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(0, floorY, w, 14);
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, floorY + 14, w, h - floorY - 14);
    return;
  }

  // astral-void
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#090617');
  bg.addColorStop(0.7, '#1b1138');
  bg.addColorStop(1, '#0c081a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const starSpan = 90;
  const starShift = (parallaxOffset * 0.25) % starSpan;
  ctx.fillStyle = 'rgba(224, 231, 255, 0.65)';
  for (let i = 0; i < 28; i++) {
    const sx = ((i * 173 - starShift) % w + w) % w;
    const sy = (i * 89) % (floorY - 20);
    ctx.fillRect(sx, sy, i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2);
  }

  ctx.fillStyle = '#1e1b4b';
  ctx.fillRect(0, floorY, w, h - floorY);
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(w, floorY);
  ctx.stroke();
}

function drawBurnedSubtitles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  speaker: string | undefined,
  text: string,
  style: SubtitleStyle
): void {
  const safeText = text.trim();
  if (!safeText) return;

  const fontSize = Math.max(15, Math.round(Math.min(w, h) * 0.032));
  ctx.save();
  ctx.font = `600 ${fontSize}px ui-sans-serif, system-ui, -apple-system, sans-serif`;

  const boxW = Math.round(w * 0.86);
  const boxX = Math.round((w - boxW) / 2);
  const padX = Math.round(fontSize * 1.1);
  const maxLineW = boxW - padX * 2;

  // Word-wrap into up to 2 crisp lines
  const words = safeText.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxLineW && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  const displayLines = lines.slice(0, 2);

  const lineH = Math.round(fontSize * 1.38);
  const boxH = displayLines.length * lineH + Math.round(fontSize * (style === 'rpg' ? 1.5 : 1.0));
  const boxY = Math.round(h * 0.95 - boxH);

  if (style === 'rpg') {
    ctx.fillStyle = 'rgba(11, 15, 25, 0.92)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2;
    ctx.strokeRect(boxX + 1, boxY + 1, boxW - 2, boxH - 2);

    if (speaker) {
      const spFont = Math.max(12, Math.round(fontSize * 0.78));
      ctx.font = `700 ${spFont}px ui-monospace, monospace`;
      const spW = ctx.measureText(speaker).width + 20;
      ctx.fillStyle = '#4f46e5';
      ctx.fillRect(boxX + 14, boxY - spFont - 6, spW, spFont + 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(speaker, boxX + 24, boxY - 6);
    }

    ctx.font = `600 ${fontSize}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    displayLines.forEach((line, idx) => {
      ctx.fillText(line, boxX + padX, boxY + Math.round(fontSize * 1.25) + idx * lineH);
    });
  } else {
    ctx.fillStyle = 'rgba(5, 8, 15, 0.76)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    displayLines.forEach((line, idx) => {
      const prefix = idx === 0 && speaker ? `${speaker}: ` : '';
      ctx.fillText(`${prefix}${line}`, w / 2, boxY + Math.round(fontSize * 1.15) + idx * lineH);
    });
  }

  ctx.restore();
}

export function renderMasterVideoFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: MasterVideoFrame,
  clipsById: Map<string, AnimationClip>,
  options: RenderMasterSceneOptions
): void {
  const styleId: AnimationStyleId = options.animationStyle ?? 'pixar-3d';
  const styleProfile = getAnimationStyleProfile(styleId);
  const particleMode: StageParticleMode = options.particleMode ?? 'auto';
  const tTrans = frame.transitionProgress ?? 1;

  ctx.clearRect(0, 0, width, height);

  // Classic Iris Wipe clip during opening transition window
  ctx.save();
  if (frame.transitionType === 'iris-wipe' && tTrans < 1) {
    const maxR = Math.hypot(width / 2, height / 2);
    const radius = Math.max(12, maxR * (0.12 + 0.88 * tTrans));
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, width, height);
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, radius, 0, Math.PI * 2);
    ctx.clip();
  }

  // Optional whip-pan offset during transition entry
  const whipOffsetX =
    frame.transitionType === 'whip-pan' && tTrans < 1
      ? Math.pow(1 - tTrans, 2.2) * width * 0.42
      : 0;

  ctx.save();

  // Camera transform around center
  const { zoom, panXRatio, panYRatio, shakeXRatio, shakeYRatio } = frame.camera;
  ctx.translate(
    width / 2 + (panXRatio + shakeXRatio) * width + whipOffsetX,
    height / 2 + (panYRatio + shakeYRatio) * height
  );
  ctx.scale(zoom, zoom);
  ctx.translate(-width / 2, -height / 2);

  drawParallaxBackdrop(ctx, width, height, options.backdrop, frame.parallaxOffset);

  const floorY = Math.round(height * 0.78);
  const primaryClip = clipsById.get(frame.primaryClipId);
  const secondaryClip = frame.secondaryClipId ? clipsById.get(frame.secondaryClipId) : undefined;
  const primaryFrame = primaryClip?.frames.filter((f) => f.enabled)[frame.primaryFrameIdx];
  const secondaryFrame = secondaryClip?.frames.filter((f) => f.enabled)[frame.secondaryFrameIdx];

  // Sakuga / Comic Speedlines on action impact peaks
  if (
    (styleId === 'anime-sakuga' || styleId === 'spider-verse') &&
    frame.impactBurst > 0.22
  ) {
    ctx.save();
    const rayCount = 22;
    const cx = width / 2;
    const cy = height * 0.52;
    const innerR = Math.min(width, height) * 0.28;
    const outerR = Math.max(width, height) * 0.82;
    ctx.strokeStyle =
      styleId === 'anime-sakuga'
        ? `rgba(224, 242, 254, ${0.28 * frame.impactBurst})`
        : `rgba(244, 63, 94, ${0.24 * frame.impactBurst})`;
    ctx.lineWidth = styleId === 'spider-verse' ? 3 : 2;
    for (let i = 0; i < rayCount; i++) {
      const ang = (i / rayCount) * Math.PI * 2 + frame.globalFrameIdx * 0.13;
      const r0 = innerR + ((i % 3) * 18);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Atmospheric Spotlight Cone on active stage focus (Noir & Pixar 3D)
  if (styleId === 'cinematic-noir' || styleId === 'pixar-3d') {
    const spotX =
      secondaryFrame && frame.activeSpeaker === 'right'
        ? width * 0.67
        : secondaryFrame && frame.activeSpeaker === 'left'
        ? width * 0.33
        : width * 0.5;
    const spot = ctx.createRadialGradient(
      spotX,
      floorY - height * 0.22,
      10,
      spotX,
      floorY - height * 0.12,
      Math.min(width, height) * 0.45
    );
    spot.addColorStop(
      0,
      styleId === 'cinematic-noir' ? 'rgba(226, 232, 240, 0.18)' : styleProfile.rimColor.replace(/[\d.]+\)$/, '0.16)')
    );
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, width, height);
  }

  const drawActor = (
    canvas: HTMLCanvasElement,
    centerX: number,
    flipX: boolean,
    dimmed: boolean,
    side: 'left' | 'right'
  ) => {
    const ent = evaluateActorEntrance(frame.entrance, frame.shotLocalProgress, side);
    const targetH = Math.round(Math.min(width, height) * 0.38);
    const scale = targetH / Math.max(1, canvas.height);
    const drawW = Math.max(16, Math.round(canvas.width * scale));
    const drawH = Math.max(16, Math.round(canvas.height * scale));
    const actorX = centerX + ent.offsetXRatio * width;
    const actorY = floorY + ent.offsetYRatio * height;
    const liftRatio = Math.max(0, -ent.offsetYRatio);

    // Contact shadow shrinks smoothly when actor drops from mid-air
    ctx.save();
    ctx.fillStyle = dimmed ? 'rgba(2, 6, 23, 0.25)' : 'rgba(2, 6, 23, 0.45)';
    ctx.beginPath();
    ctx.ellipse(
      actorX,
      floorY + 2,
      drawW * 0.36 * Math.max(0.4, 1 - liftRatio),
      Math.max(4, drawH * 0.08 * Math.max(0.45, 1 - liftRatio)),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Subtle style rim halo behind speaking/lead actor
    if (!dimmed && styleProfile.rimIntensity > 0.3) {
      const halo = ctx.createRadialGradient(
        actorX,
        actorY - drawH * 0.55,
        drawW * 0.1,
        actorX,
        actorY - drawH * 0.55,
        drawH * 0.8
      );
      halo.addColorStop(0, styleProfile.rimColor);
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(actorX - drawH, actorY - drawH * 1.4, drawH * 2, drawH * 1.5);
    }

    ctx.globalAlpha = (dimmed ? 0.62 : 1.0) * ent.alpha;
    ctx.imageSmoothingEnabled = options.scaling === 'smooth';

    // Chromatic smear echo on Sakuga / Comic impacts
    if (styleProfile.chromaticSplitPx > 0 && frame.impactBurst > 0.18 && !dimmed) {
      const split = styleProfile.chromaticSplitPx * (1 + frame.impactBurst);
      ctx.save();
      ctx.globalAlpha *= 0.38 * frame.impactBurst;
      ctx.translate(actorX - split, actorY);
      ctx.scale((flipX ? -1 : 1) * ent.scaleX, ent.scaleY);
      ctx.drawImage(canvas, -drawW / 2, -drawH, drawW, drawH);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha *= 0.34 * frame.impactBurst;
      ctx.translate(actorX + split, actorY);
      ctx.scale((flipX ? -1 : 1) * ent.scaleX, ent.scaleY);
      ctx.drawImage(canvas, -drawW / 2, -drawH, drawW, drawH);
      ctx.restore();
    }

    ctx.translate(actorX, actorY);
    if (flipX) ctx.scale(-1, 1);
    ctx.scale(ent.scaleX, ent.scaleY);
    ctx.drawImage(canvas, -drawW / 2, -drawH, drawW, drawH);
    ctx.restore();
  };

  const hasCoActor = Boolean(secondaryFrame);
  if (primaryFrame) {
    const leftX = hasCoActor ? width * 0.33 : width * 0.5;
    const isDimmed = hasCoActor && frame.activeSpeaker === 'right';
    drawActor(primaryFrame.canvas, leftX, false, isDimmed, 'left');
  }
  if (secondaryFrame) {
    const rightX = width * 0.67;
    const isDimmed = frame.activeSpeaker === 'left';
    drawActor(secondaryFrame.canvas, rightX, true, isDimmed, 'right');
  }

  // Deterministic stage particle FX (sparks / petals / embers / dust)
  const particles = generateStageParticles(
    particleMode,
    styleId,
    width,
    height,
    frame.timeSec,
    24
  );
  if (particles.length > 0) {
    ctx.save();
    for (const p of particles) {
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.hueColor;
      if (p.vx !== 0) {
        ctx.strokeStyle = p.hueColor;
        ctx.lineWidth = Math.max(1.5, p.size * 0.7);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + p.vx, p.y + p.vy);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.75);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  ctx.restore(); // End camera transform

  // Fast composite monochrome / inkwell sepia grade (avoids per-primitive ctx.filter overhead)
  if (styleProfile.monochromeWeight > 0.35) {
    ctx.save();
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle =
      styleProfile.monochromeWeight > 0.75 ? 'rgba(128, 128, 128, 0.88)' : 'rgba(128, 128, 128, 0.62)';
    ctx.fillRect(0, 0, width, height);
    if (styleProfile.monochromeWeight > 0.75) {
      ctx.globalCompositeOperation = 'color';
      ctx.fillStyle = 'rgba(176, 146, 108, 0.24)';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  // Post-process overlays (CRT scanlines, Comic halftone, Vignette, Transition flashes)
  if (styleProfile.scanlines) {
    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.22)';
    for (let y = 0; y < height; y += 4) {
      ctx.fillRect(0, y, width, 1.5);
    }
    ctx.restore();
  }

  if (styleProfile.halftone) {
    ctx.save();
    ctx.fillStyle = 'rgba(244, 63, 94, 0.08)';
    const step = 18;
    for (let y = 6; y < height * 0.35; y += step) {
      for (let x = 6; x < width; x += step) {
        ctx.fillRect(x, y, 2.5, 2.5);
      }
    }
    ctx.restore();
  }

  if (styleProfile.vignetteStrength > 0.1) {
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.34,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(2, 4, 10, ${styleProfile.vignetteStrength})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  // Transition overlays (Crossfade & Flash-Cut)
  if (tTrans < 1) {
    if (frame.transitionType === 'crossfade') {
      ctx.fillStyle = `rgba(6, 9, 16, ${(1 - tTrans) * 0.75})`;
      ctx.fillRect(0, 0, width, height);
    } else if (frame.transitionType === 'flash-cut') {
      ctx.fillStyle = `rgba(248, 250, 252, ${Math.pow(1 - tTrans, 1.6) * 0.88})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  // Optional 2.39:1 Anamorphic Cinema Bars
  if (options.letterboxBars) {
    const barH = Math.max(16, Math.round(height * 0.085));
    ctx.fillStyle = '#030508';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }

  ctx.restore(); // End Iris clip

  // Burned-in subtitles outside camera shake & letterbox mask
  if (options.showSubtitles && frame.subtitleText) {
    drawBurnedSubtitles(
      ctx,
      width,
      height,
      frame.subtitleSpeaker,
      frame.subtitleText,
      options.subtitleStyle
    );
  }
}

export interface ExportMasterVideoParams {
  masterFrames: MasterVideoFrame[];
  clipsById: Map<string, AnimationClip>;
  width: number;
  height: number;
  fps: number;
  formatPref: 'mp4' | 'webm';
  renderOptions: RenderMasterSceneOptions;
  mixedAudioPcm: Float32Array;
  sampleRate: number;
  onProgress?: (completed: number, total: number) => void;
}

async function pickWebCodecsVideoConfig(
  formatPref: 'mp4' | 'webm',
  width: number,
  height: number,
  fps: number
): Promise<
  | { container: 'mp4'; codec: string; muxerCodec: 'avc' }
  | { container: 'webm'; codec: string; muxerCodec: string }
  | null
> {
  if (typeof VideoEncoder === 'undefined') return null;
  const bitrate = Math.max(1_200_000, Math.round(width * height * 3.5));

  if (formatPref === 'mp4') {
    for (const codec of ['avc1.4d0028', 'avc1.42001f', 'avc1.640028']) {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec,
          width,
          height,
          bitrate,
          framerate: fps,
        });
        if (res.supported) return { container: 'mp4', codec, muxerCodec: 'avc' };
      } catch {
        // try next
      }
    }
  }

  for (const cand of [
    { codec: 'vp09.00.10.08', muxerCodec: 'V_VP9' },
    { codec: 'vp8', muxerCodec: 'V_VP8' },
  ]) {
    try {
      const res = await VideoEncoder.isConfigSupported({
        codec: cand.codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });
      if (res.supported) return { container: 'webm', codec: cand.codec, muxerCodec: cand.muxerCodec };
    } catch {
      // try next
    }
  }

  return null;
}

export async function exportMasterVideoBlob(
  params: ExportMasterVideoParams
): Promise<{ blob: Blob; ext: 'mp4' | 'webm'; engineLabel: string }> {
  const {
    masterFrames,
    clipsById,
    width,
    height,
    fps,
    formatPref,
    renderOptions,
    mixedAudioPcm,
    sampleRate,
    onProgress,
  } = params;

  if (masterFrames.length === 0) {
    throw new Error('Add at least one shot before exporting video.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D rendering context unavailable.');

  const videoCfg = await pickWebCodecsVideoConfig(formatPref, width, height, fps);

  if (videoCfg && typeof VideoFrame !== 'undefined') {
    const bitrate = Math.max(1_200_000, Math.round(width * height * 3.5));
    const frameDurationUs = Math.round(1_000_000 / Math.max(1, fps));
    const wantAudioCodec = videoCfg.container === 'mp4' ? 'mp4a.40.2' : 'opus';

    let audioSupported = false;
    if (mixedAudioPcm.length > 0 && typeof AudioEncoder !== 'undefined' && typeof AudioData !== 'undefined') {
      try {
        const aSup = await AudioEncoder.isConfigSupported({
          codec: wantAudioCodec,
          numberOfChannels: 1,
          sampleRate,
          bitrate: 96_000,
        });
        audioSupported = Boolean(aSup.supported);
      } catch {
        audioSupported = false;
      }
    }

    if (videoCfg.container === 'mp4') {
      const target = new Mp4ArrayBufferTarget();
      const muxer = new Mp4Muxer({
        target,
        video: {
          codec: videoCfg.muxerCodec,
          width,
          height,
          frameRate: fps,
        },
        audio: audioSupported
          ? { codec: 'aac', numberOfChannels: 1, sampleRate }
          : undefined,
        fastStart: 'in-memory',
      });

      const vEncoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (e) => console.error(e),
      });
      vEncoder.configure({
        codec: videoCfg.codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });

      let aEncoder: AudioEncoder | null = null;
      if (audioSupported) {
        aEncoder = new AudioEncoder({
          output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          error: (e) => console.error(e),
        });
        aEncoder.configure({
          codec: wantAudioCodec,
          numberOfChannels: 1,
          sampleRate,
          bitrate: 96_000,
        });
      }

      for (let i = 0; i < masterFrames.length; i++) {
        renderMasterVideoFrameToCanvas(ctx, width, height, masterFrames[i], clipsById, renderOptions);
        const vf = new VideoFrame(canvas, {
          timestamp: i * frameDurationUs,
          duration: frameDurationUs,
        });
        vEncoder.encode(vf, { keyFrame: i % Math.max(12, fps) === 0 });
        vf.close();

        while (vEncoder.encodeQueueSize > 8) {
          await new Promise((r) => setTimeout(r, 8));
        }
        if (i % 6 === 0) {
          onProgress?.(i + 1, masterFrames.length);
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      if (aEncoder) {
        const chunkFrames = 4096;
        for (let offset = 0; offset < mixedAudioPcm.length; offset += chunkFrames) {
          const slice = mixedAudioPcm.subarray(
            offset,
            Math.min(mixedAudioPcm.length, offset + chunkFrames)
          );
          const ad = new AudioData({
            format: 'f32-planar',
            sampleRate,
            numberOfFrames: slice.length,
            numberOfChannels: 1,
            timestamp: Math.round((offset / sampleRate) * 1_000_000),
            data: new Float32Array(slice),
          });
          aEncoder.encode(ad);
          ad.close();
        }
        await aEncoder.flush();
        aEncoder.close();
      }

      await vEncoder.flush();
      vEncoder.close();
      muxer.finalize();
      onProgress?.(masterFrames.length, masterFrames.length);
      return {
        blob: new Blob([target.buffer], { type: 'video/mp4' }),
        ext: 'mp4',
        engineLabel: 'WebCodecs MP4',
      };
    }

    // WebCodecs WebM (VP9 / VP8 + Opus)
    const target = new WebmArrayBufferTarget();
    const muxer = new WebmMuxer({
      target,
      video: {
        codec: videoCfg.muxerCodec,
        width,
        height,
        frameRate: fps,
      },
      audio: audioSupported
        ? { codec: 'A_OPUS', numberOfChannels: 1, sampleRate }
        : undefined,
    });

    const vEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => console.error(e),
    });
    vEncoder.configure({
      codec: videoCfg.codec,
      width,
      height,
      bitrate,
      framerate: fps,
    });

    let aEncoder: AudioEncoder | null = null;
    if (audioSupported) {
      aEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (e) => console.error(e),
      });
      aEncoder.configure({
        codec: 'opus',
        numberOfChannels: 1,
        sampleRate,
        bitrate: 96_000,
      });
    }

    for (let i = 0; i < masterFrames.length; i++) {
      renderMasterVideoFrameToCanvas(ctx, width, height, masterFrames[i], clipsById, renderOptions);
      const vf = new VideoFrame(canvas, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });
      vEncoder.encode(vf, { keyFrame: i % Math.max(12, fps) === 0 });
      vf.close();

      while (vEncoder.encodeQueueSize > 8) {
        await new Promise((r) => setTimeout(r, 8));
      }
      if (i % 6 === 0) {
        onProgress?.(i + 1, masterFrames.length);
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (aEncoder) {
      const chunkFrames = 4096;
      for (let offset = 0; offset < mixedAudioPcm.length; offset += chunkFrames) {
        const slice = mixedAudioPcm.subarray(
          offset,
          Math.min(mixedAudioPcm.length, offset + chunkFrames)
        );
        const ad = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: slice.length,
          numberOfChannels: 1,
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: new Float32Array(slice),
        });
        aEncoder.encode(ad);
        ad.close();
      }
      await aEncoder.flush();
      aEncoder.close();
    }

    await vEncoder.flush();
    vEncoder.close();
    muxer.finalize();
    onProgress?.(masterFrames.length, masterFrames.length);
    return {
      blob: new Blob([target.buffer], { type: 'video/webm' }),
      ext: 'webm',
      engineLabel: 'WebCodecs WebM',
    };
  }

  // Fallback for browsers without WebCodecs VideoEncoder: MediaRecorder + WAV audio stream
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Browser video recording is not available in this environment.');
  }
  const stream = canvas.captureStream(fps);
  const wavBlob = encodeMonoFloatToWavBlob(mixedAudioPcm, sampleRate);
  const wavUrl = URL.createObjectURL(wavBlob);
  let audioCtx: AudioContext | null = null;
  let audioSource: AudioBufferSourceNode | null = null;
  let combined: MediaStream = stream;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const buf = await (await fetch(wavUrl)).arrayBuffer();
      audioCtx = new AudioCtx();
      const decoded = await audioCtx.decodeAudioData(buf);
      const dest = audioCtx.createMediaStreamDestination();
      audioSource = audioCtx.createBufferSource();
      audioSource.buffer = decoded;
      audioSource.connect(dest);
      combined = new MediaStream([...stream.getVideoTracks(), ...dest.stream.getAudioTracks()]);
    }
  } catch {
    combined = stream;
  } finally {
    URL.revokeObjectURL(wavUrl);
  }

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  const recorder = new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 3_500_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return await new Promise((resolve, reject) => {
    recorder.onerror = () => reject(new Error('Fallback MediaRecorder failed.'));
    recorder.onstop = () => {
      try {
        audioSource?.stop();
        audioCtx?.close();
      } catch {
        // ignore
      }
      resolve({
        blob: new Blob(chunks, { type: mimeType }),
        ext: 'webm',
        engineLabel: 'MediaRecorder WebM',
      });
    };

    recorder.start();
    audioSource?.start(0);
    const stepMs = Math.round(1000 / Math.max(1, fps));
    let i = 0;
    const tick = () => {
      if (i >= masterFrames.length) {
        recorder.stop();
        return;
      }
      renderMasterVideoFrameToCanvas(ctx, width, height, masterFrames[i], clipsById, renderOptions);
      onProgress?.(i + 1, masterFrames.length);
      i++;
      window.setTimeout(tick, stepMs);
    };
    tick();
  });
}
