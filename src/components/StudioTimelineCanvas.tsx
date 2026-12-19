import { useEffect, useRef, useState } from 'react';
import type { AnalyzedAudioTrack } from '../utils/audioIngester';
import type { DirectorFramePose, ScreenplayBeat } from '../utils/screenplayIngester';

interface StudioTimelineCanvasProps {
  beats: ScreenplayBeat[];
  totalScriptDurationSec: number;
  analyzedAudio: AnalyzedAudioTrack | null;
  schedule: DirectorFramePose[];
  syncMode: 'combined' | 'script-only' | 'audio-only';
  fps: number;
  previewIdx: number;
  selectedBeatId: string | null;
  onSeekFrame: (frameIndex: number) => void;
  onSelectBeat: (beatId: string) => void;
}

export function StudioTimelineCanvas({
  beats,
  totalScriptDurationSec,
  analyzedAudio,
  schedule,
  syncMode,
  fps,
  previewIdx,
  selectedBeatId,
  onSeekFrame,
  onSelectBeat,
}: StudioTimelineCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Base studio canvas fill
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, w, h);

    // Lane geometry (152px total height)
    const rulerTop = 0;
    const rulerH = 20;
    const scriptTop = 21;
    const scriptH = 26;
    const curveTop = 49;
    const curveH = 44;
    const waveTop = 96;
    const waveH = 54;

    // Lane dividers
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    [scriptTop, curveTop, waveTop].forEach((y) => {
      ctx.beginPath();
      ctx.moveTo(0, y - 0.5);
      ctx.lineTo(w, y - 0.5);
      ctx.stroke();
    });

    // Lane 1: Timecode & Frame Ruler
    ctx.fillStyle = '#0d121c';
    ctx.fillRect(0, rulerTop, w, rulerH);
    const totalFrames = Math.max(1, schedule.length);
    const totalSec = totalFrames / Math.max(1, fps);
    const tickStep = totalSec > 4 ? 1.0 : 0.5;
    ctx.font = '10px ui-monospace, monospace';
    for (let t = 0; t <= totalSec + 0.001; t += tickStep) {
      const x = Math.min(w - 28, Math.round((t / Math.max(0.1, totalSec)) * (w - 4)) + 2);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.beginPath();
      ctx.moveTo(x, rulerH - 6);
      ctx.lineTo(x, rulerH);
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`${t.toFixed(1)}s`, x + 3, 13);
    }

    // Lane 2: Storyboard Beat Blocks
    if (syncMode !== 'audio-only' && beats.length > 0) {
      const totalDur = totalScriptDurationSec || 1;
      beats.forEach((beat, idx) => {
        const x0 = Math.round((beat.startTimeSec / totalDur) * w);
        const bw = Math.max(3, Math.round(((beat.endTimeSec - beat.startTimeSec) / totalDur) * w) - 1);
        const isSelected = beat.id === selectedBeatId;

        let fill = 'rgba(99, 102, 241, 0.24)';
        let stroke = 'rgba(129, 140, 248, 0.55)';
        if (beat.kind === 'dialogue') {
          fill = 'rgba(16, 185, 129, 0.22)';
          stroke = 'rgba(52, 211, 153, 0.6)';
        } else if (beat.kind === 'sfx') {
          fill = 'rgba(245, 158, 11, 0.24)';
          stroke = 'rgba(251, 191, 36, 0.65)';
        } else if (beat.kind === 'scene') {
          fill = 'rgba(56, 189, 248, 0.16)';
          stroke = 'rgba(56, 189, 248, 0.45)';
        }

        ctx.fillStyle = fill;
        ctx.fillRect(x0, scriptTop + 2, bw, scriptH - 4);
        ctx.strokeStyle = isSelected ? '#ffffff' : stroke;
        ctx.lineWidth = isSelected ? 1.5 : 1;
        ctx.strokeRect(x0 + 0.5, scriptTop + 2.5, bw - 1, scriptH - 5);

        if (bw > 34) {
          ctx.fillStyle = '#e2e8f0';
          ctx.fillText(`#${idx + 1} ${beat.kind}`, x0 + 5, scriptTop + 17);
        }
      });
    } else {
      ctx.fillStyle = '#64748b';
      ctx.fillText('Audio-Only Mode (Screenplay Track Bypassed)', 8, scriptTop + 16);
    }

    // Lane 3: Motion Spline Curves (Y-Lift Arc & Squash/Stretch Sy + Onset Keyframe Diamonds)
    const curveMidY = curveTop + curveH * 0.54;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.beginPath();
    ctx.moveTo(0, curveMidY);
    ctx.lineTo(w, curveMidY);
    ctx.stroke();

    if (schedule.length > 1) {
      // Draw Y-Lift arc curve (cyan)
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      schedule.forEach((p, idx) => {
        const x = (idx / Math.max(1, schedule.length - 1)) * (w - 4) + 2;
        const y = curveMidY + p.tyRatio * 42;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Draw Squash/Stretch SY curve (violet)
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      schedule.forEach((p, idx) => {
        const x = (idx / Math.max(1, schedule.length - 1)) * (w - 4) + 2;
        const y = curveMidY - (p.sy - 1) * 32;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Keyframe diamond markers for audio onsets & SFX accents
      schedule.forEach((p, idx) => {
        if (!p.isAudioOnset && p.accentStrength <= 0.35) return;
        const x = (idx / Math.max(1, schedule.length - 1)) * (w - 4) + 2;
        const y = curveTop + 9;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = p.isAudioOnset ? '#f59e0b' : '#34d399';
        ctx.fillRect(-3, -3, 6, 6);
        ctx.restore();
      });
    }

    ctx.fillStyle = 'rgba(9, 13, 20, 0.78)';
    ctx.fillRect(w - 138, curveTop + 2, 134, 13);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.fillText('Y-Arc · Squash Curve', w - 134, curveTop + 12);

    // Lane 4: Mirrored Audio Waveform & Energy Envelope
    const waveMidY = waveTop + waveH / 2;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, waveMidY);
    ctx.lineTo(w, waveMidY);
    ctx.stroke();

    const bars = analyzedAudio?.waveformBars;
    const barCount = bars ? bars.length : Math.max(24, schedule.length);
    const barW = Math.max(2, w / barCount - 1);

    for (let i = 0; i < barCount; i++) {
      const x = (i / barCount) * w;
      const val = bars
        ? bars[i]
        : Math.min(
            1,
            Math.abs(schedule[i % totalFrames]?.tyRatio ?? 0) * 2.1 +
              Math.abs((schedule[i % totalFrames]?.sy ?? 1) - 1) * 2.2 +
              0.12
          );
      const halfH = Math.max(2, val * (waveH * 0.44));
      const schIdx = Math.min(totalFrames - 1, Math.floor((i / barCount) * totalFrames));
      const isOnset = Boolean(schedule[schIdx]?.isAudioOnset);

      ctx.fillStyle = isOnset
        ? '#f59e0b'
        : bars
        ? 'rgba(56, 189, 248, 0.78)'
        : 'rgba(129, 140, 248, 0.42)';
      ctx.fillRect(x, waveMidY - halfH, barW, halfH * 2);
    }

    // Smooth RMS energy contour line over waveform
    if (schedule.length > 1 && analyzedAudio) {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.8)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      schedule.forEach((p, idx) => {
        const x = (idx / Math.max(1, schedule.length - 1)) * (w - 4) + 2;
        const y = waveMidY - p.audioRms * (waveH * 0.42);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    // Live vertical playhead + scrubber diamond
    if (schedule.length > 0) {
      const px = ((previewIdx % totalFrames) / Math.max(1, totalFrames - 1)) * (w - 6) + 3;
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();

      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px + 5, 6);
      ctx.lineTo(px, 12);
      ctx.lineTo(px - 5, 6);
      ctx.closePath();
      ctx.fill();
    }
  }, [
    beats,
    totalScriptDurationSec,
    analyzedAudio,
    schedule,
    syncMode,
    fps,
    previewIdx,
    selectedBeatId,
  ]);

  const handlePointerInteract = (clientX: number, clientY: number, rect: DOMRect, allowBeatPick: boolean) => {
    if (rect.width <= 0 || schedule.length === 0) return;
    const xRatio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const yRatio = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));

    // Clicking inside Lane 2 (storyboard lane) selects the clicked screenplay beat as well as seeking
    if (allowBeatPick && yRatio >= 0.13 && yRatio <= 0.33 && syncMode !== 'audio-only' && beats.length > 0) {
      const clickSec = xRatio * (totalScriptDurationSec || 1);
      const hit = beats.find((b) => clickSec >= b.startTimeSec && clickSec <= b.endTimeSec);
      if (hit) onSelectBeat(hit.id);
    }

    const idx = Math.min(schedule.length - 1, Math.floor(xRatio * schedule.length));
    onSeekFrame(idx);
  };

  return (
    <canvas
      ref={canvasRef}
      data-testid="director-waveform-canvas"
      width={640}
      height={152}
      onPointerDown={(e) => {
        setIsScrubbing(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        handlePointerInteract(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), true);
      }}
      onPointerMove={(e) => {
        if (!isScrubbing) return;
        handlePointerInteract(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect(), false);
      }}
      onPointerUp={(e) => {
        setIsScrubbing(false);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      className="w-full h-36 rounded-lg border border-slate-800 cursor-ew-resize block touch-none"
    />
  );
}
