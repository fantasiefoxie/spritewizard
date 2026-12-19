import { useEffect, useRef } from 'react';
import { Film, Pause, Play, PlayCircle, SkipBack, SkipForward, Video, Volume2, VolumeX } from 'lucide-react';
import type { BackdropMode, ClipAudioTrack, PlayerSettings, ScalingMode } from '../types/sprite';

interface AnimationPreviewProps {
  processedFrames: HTMLCanvasElement[];
  activeClipHolds: number[];
  animIndex: number;
  scaling: ScalingMode;
  player: PlayerSettings;
  isExportingWebm: boolean;
  audioTrack?: ClipAudioTrack;
  audioMuted?: boolean;
  onToggleAudioMute?: () => void;
  onUpdatePlayer: (patch: Partial<PlayerSettings>) => void;
  onStepFrame: (direction: 1 | -1) => void;
  onExportGif: () => void;
  onExportWebm: () => void;
}

function createTintedFrame(
  src: HTMLCanvasElement,
  tintColor: string
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = tintColor;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  return c;
}

export function AnimationPreview({
  processedFrames,
  activeClipHolds,
  animIndex,
  scaling,
  player,
  isExportingWebm,
  audioTrack,
  audioMuted,
  onToggleAudioMute,
  onUpdatePlayer,
  onStepFrame,
  onExportGif,
  onExportWebm,
}: AnimationPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (processedFrames.length === 0) {
      canvas.width = 64;
      canvas.height = 64;
      ctx.clearRect(0, 0, 64, 64);
      return;
    }

    const idx = Math.max(0, Math.min(animIndex, processedFrames.length - 1));
    const curr = processedFrames[idx];
    const scale = player.zoom;
    const w = Math.max(1, Math.round(curr.width * scale));
    const h = Math.max(1, Math.round(curr.height * scale));

    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = scaling === 'smooth';

    if (player.onionSkin && processedFrames.length > 1) {
      const prevIdx = (idx - 1 + processedFrames.length) % processedFrames.length;
      const nextIdx = (idx + 1) % processedFrames.length;

      // Animator light-table: previous pose warm rose, next pose cool cyan
      const prevGhost = createTintedFrame(processedFrames[prevIdx], 'rgba(244, 63, 94, 0.55)');
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.drawImage(prevGhost, 0, 0, w, h);
      ctx.restore();

      if (nextIdx !== prevIdx) {
        const nextGhost = createTintedFrame(processedFrames[nextIdx], 'rgba(34, 211, 238, 0.5)');
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.drawImage(nextGhost, 0, 0, w, h);
        ctx.restore();
      }
    }

    ctx.drawImage(curr, 0, 0, w, h);

    if (player.floorGuide) {
      ctx.save();
      ctx.strokeStyle =
        player.backdrop === 'light' ? 'rgba(99, 102, 241, 0.65)' : 'rgba(34, 211, 238, 0.55)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      // Center vertical pivot axis
      ctx.beginPath();
      ctx.moveTo(Math.round(w / 2) + 0.5, 0);
      ctx.lineTo(Math.round(w / 2) + 0.5, h);
      ctx.stroke();
      // Floor baseline
      ctx.beginPath();
      ctx.moveTo(0, h - 1.5);
      ctx.lineTo(w, h - 1.5);
      ctx.stroke();
      ctx.restore();
    }
  }, [processedFrames, animIndex, player.zoom, player.onionSkin, player.floorGuide, player.backdrop, scaling]);

  const stageBgClass =
    player.backdrop === 'dark'
      ? 'bg-slate-950'
      : player.backdrop === 'light'
      ? 'bg-slate-200'
      : 'checkerboard';

  const safeIdx = Math.min(animIndex, Math.max(0, processedFrames.length - 1));
  const currentHold = activeClipHolds[safeIdx] ?? 1;
  const frameLabel =
    processedFrames.length === 0
      ? 'No frames'
      : `Frame ${safeIdx + 1} / ${processedFrames.length}${
          currentHold !== 1 ? ` · ${currentHold}×` : ''
        }`;

  return (
    <div className="xl:col-span-5 bg-[#111622] border border-slate-800/90 rounded-xl p-4 flex flex-col">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-xs font-semibold tracking-wide text-slate-200 flex items-center gap-1.5">
          <PlayCircle className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          <span>Animation Preview</span>
        </h2>
        <div className="flex items-center gap-1.5" role="group" aria-label="Preview backdrop">
          {(
            [
              { id: 'check', label: 'Checkerboard backdrop', cls: 'checkerboard' },
              { id: 'dark', label: 'Dark backdrop', cls: 'bg-slate-950' },
              { id: 'light', label: 'Light backdrop', cls: 'bg-slate-200' },
            ] as Array<{ id: BackdropMode; label: string; cls: string }>
          ).map((bg) => (
            <button
              key={bg.id}
              type="button"
              aria-label={bg.label}
              aria-pressed={player.backdrop === bg.id}
              onClick={() => onUpdatePlayer({ backdrop: bg.id })}
              className={`w-5 h-5 rounded border transition ${bg.cls} ${
                player.backdrop === bg.id ? 'border-indigo-400 ring-1 ring-indigo-400' : 'border-slate-700'
              }`}
            />
          ))}
        </div>
      </div>

      <div
        data-testid="anim-stage"
        className={`${stageBgClass} rounded-lg border border-slate-800 h-56 flex items-center justify-center relative overflow-hidden`}
      >
        <canvas
          ref={canvasRef}
          data-testid="anim-canvas"
          className={`${scaling === 'pixel' ? 'pixelated' : ''} max-w-full max-h-full`}
        />
        <div
          data-testid="anim-frame-badge"
          className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-950/85 border border-slate-800 text-[11px] font-mono-code text-slate-200"
        >
          {frameLabel}
        </div>
      </div>

      <div className="mt-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label="Previous frame"
              onClick={() => {
                onUpdatePlayer({ playing: false });
                onStepFrame(-1);
              }}
              className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
            >
              <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onUpdatePlayer({ playing: !player.playing })}
              className="px-3 py-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap"
            >
              {player.playing ? (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Play</span>
                </>
              )}
            </button>
            <button
              type="button"
              aria-label="Next frame"
              onClick={() => {
                onUpdatePlayer({ playing: false });
                onStepFrame(1);
              }}
              className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
            >
              <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-2.5 text-[11px]">
            <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={player.pingPong}
                onChange={(e) => onUpdatePlayer({ pingPong: e.target.checked })}
                className="rounded bg-slate-800 border-slate-600 text-indigo-500"
              />
              <span>Ping-Pong</span>
            </label>
            <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={player.onionSkin}
                onChange={(e) => onUpdatePlayer({ onionSkin: e.target.checked })}
                className="rounded bg-slate-800 border-slate-600 text-indigo-500"
              />
              <span>Onion</span>
            </label>
            <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={player.floorGuide}
                onChange={(e) => onUpdatePlayer({ floorGuide: e.target.checked })}
                className="rounded bg-slate-800 border-slate-600 text-indigo-500"
              />
              <span>Axis</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="flex justify-between text-[11px] text-slate-400 mb-0.5">
              <label htmlFor="fps-slider">Speed</label>
              <span className="font-mono-code text-slate-200">{player.fps} FPS</span>
            </div>
            <input
              id="fps-slider"
              type="range"
              min={1}
              max={30}
              value={player.fps}
              onChange={(e) =>
                onUpdatePlayer({ fps: Math.max(1, parseInt(e.target.value, 10) || 8) })
              }
              className="w-full accent-indigo-500"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px] text-slate-400 mb-0.5">
              <label htmlFor="zoom-slider">Zoom</label>
              <span className="font-mono-code text-slate-200">{player.zoom}×</span>
            </div>
            <input
              id="zoom-slider"
              type="range"
              min={1}
              max={6}
              step={0.5}
              value={player.zoom}
              onChange={(e) =>
                onUpdatePlayer({ zoom: Math.max(1, parseFloat(e.target.value) || 3) })
              }
              className="w-full accent-cyan-500"
            />
          </div>
        </div>

        {/* Animated GIF / WebM Export Bar */}
        <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] text-slate-400 min-w-0">
            <span>Export Clip</span>
            {audioTrack && onToggleAudioMute && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onToggleAudioMute}
                  aria-label={audioMuted ? 'Unmute clip audio' : 'Mute clip audio'}
                  aria-pressed={!audioMuted}
                  className="text-[11px] font-medium text-cyan-300 hover:text-cyan-200 flex items-center gap-1 whitespace-nowrap"
                >
                  {audioMuted ? (
                    <VolumeX className="w-3 h-3 text-slate-400" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3 h-3 text-cyan-400" aria-hidden="true" />
                  )}
                  <span className="truncate max-w-[110px]">{audioTrack.name}</span>
                </button>
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onExportGif}
              disabled={processedFrames.length === 0}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 text-slate-200 text-[11px] font-medium transition flex items-center gap-1 whitespace-nowrap"
            >
              <Film className="w-3 h-3 text-emerald-400" aria-hidden="true" />
              <span>Export GIF</span>
            </button>
            <button
              type="button"
              onClick={onExportWebm}
              disabled={processedFrames.length === 0 || isExportingWebm}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed border border-slate-700 text-slate-200 text-[11px] font-medium transition flex items-center gap-1 whitespace-nowrap"
            >
              <Video className="w-3 h-3 text-cyan-400" aria-hidden="true" />
              <span>
                {isExportingWebm
                  ? 'Recording...'
                  : audioTrack
                  ? 'Export WebM + Audio'
                  : 'Export WebM'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
