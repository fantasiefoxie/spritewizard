import { useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CopyPlus,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Sparkles,
  Square,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { AnimationClip, SpriteFrame } from '../types/sprite';

interface FrameThumbProps {
  frame: SpriteFrame;
  index: number;
  total: number;
  isSelected: boolean;
  onSelect: () => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onDuplicate: () => void;
  onToggleEnabled: () => void;
  onDelete: () => void;
}

function FrameThumbCard({
  frame,
  index,
  total,
  isSelected,
  onSelect,
  onMoveLeft,
  onMoveRight,
  onDuplicate,
  onToggleEnabled,
  onDelete,
}: FrameThumbProps) {
  const thumbRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = thumbRef.current;
    if (!c) return;
    c.width = frame.canvas.width;
    c.height = frame.canvas.height;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(frame.canvas, 0, 0);
    }
  }, [frame.canvas]);

  const hasOffset = frame.offsetX !== 0 || frame.offsetY !== 0;
  const hold = frame.hold ?? 1;

  return (
    <div
      data-testid={`frame-card-${index}`}
      className={`shrink-0 w-32 rounded-lg border p-2 flex flex-col gap-1.5 transition ${
        isSelected
          ? 'bg-slate-900 border-indigo-500 ring-1 ring-indigo-500/50'
          : frame.enabled
          ? 'bg-slate-900/90 border-slate-700/90'
          : 'bg-slate-950/60 border-slate-800/60 opacity-55'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-label={`Select frame ${index + 1} for timing and transforms`}
        aria-pressed={isSelected}
        className="checkerboard rounded h-16 w-full flex items-center justify-center overflow-hidden relative cursor-pointer focus-visible:outline-2 focus-visible:outline-indigo-400"
      >
        <canvas ref={thumbRef} className="pixelated max-w-full max-h-full" />
        <span className="absolute top-1 left-1 px-1 rounded bg-slate-950/85 text-[10px] font-mono-code text-slate-300">
          #{index + 1}
        </span>
        {hold !== 1 && (
          <span
            data-testid={`frame-hold-badge-${index}`}
            className="absolute top-1 right-1 px-1 rounded bg-amber-950/90 border border-amber-500/40 text-[9px] font-mono-code text-amber-200"
          >
            {hold}×
          </span>
        )}
        {hasOffset && (
          <span className="absolute bottom-1 right-1 px-1 rounded bg-indigo-950/90 border border-indigo-500/40 text-[9px] font-mono-code text-indigo-200">
            {frame.offsetX >= 0 ? `+${frame.offsetX}` : frame.offsetX},
            {frame.offsetY >= 0 ? `+${frame.offsetY}` : frame.offsetY}
          </span>
        )}
        {/* Proportional beat exposure bar along bottom */}
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-0.5 bg-indigo-400/80 transition-all"
          style={{ width: `${Math.min(100, Math.round(hold * 33.3))}%` }}
        />
      </button>

      <div className="flex items-center justify-between gap-0.5">
        <button
          type="button"
          onClick={onMoveLeft}
          disabled={index === 0}
          aria-label={`Move frame ${index + 1} left`}
          className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed text-slate-200 transition"
        >
          <ChevronLeft className="w-3 h-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onMoveRight}
          disabled={index === total - 1}
          aria-label={`Move frame ${index + 1} right`}
          className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed text-slate-200 transition"
        >
          <ChevronRight className="w-3 h-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onDuplicate}
          aria-label={`Duplicate frame ${index + 1}`}
          title="Duplicate frame"
          className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 transition"
        >
          <CopyPlus className="w-3 h-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onToggleEnabled}
          aria-label={`${frame.enabled ? 'Disable' : 'Enable'} frame ${index + 1}`}
          aria-pressed={frame.enabled}
          className={`px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-800 hover:bg-slate-700 transition ${
            frame.enabled ? 'text-emerald-300' : 'text-slate-400'
          }`}
        >
          {frame.enabled ? 'On' : 'Off'}
        </button>
        <button
          type="button"
          onClick={onDelete}
          aria-label={`Delete frame ${index + 1}`}
          className="p-1 rounded bg-slate-800 hover:bg-rose-700 text-rose-300 transition"
        >
          <X className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

const HOLD_OPTIONS = [0.5, 1, 1.5, 2, 3, 4];

export type FrameTransformAction =
  | 'flip-h'
  | 'flip-v'
  | 'rotate-90'
  | 'hit-flash'
  | 'outline'
  | 'insert-tween';

interface FrameStripProps {
  clips: AnimationClip[];
  activeClipId: string;
  clipFps: number;
  onSelectClip: (clipId: string) => void;
  onAddClip: () => void;
  onRenameClip: (clipId: string, name: string) => void;
  onDeleteClip: (clipId: string) => void;
  frames: SpriteFrame[];
  selectedFrameIndex: number | null;
  onSelectFrame: (index: number | null) => void;
  onNudgeFrame: (index: number, dx: number, dy: number) => void;
  onResetFrameOffset: (index: number) => void;
  onSetFrameHold: (index: number, hold: number) => void;
  onTransformFrame: (index: number, action: FrameTransformAction) => void;
  onMoveFrame: (index: number, delta: -1 | 1) => void;
  onDuplicateFrame: (index: number) => void;
  onToggleFrame: (index: number) => void;
  onDeleteFrame: (index: number) => void;
  onReverseFrames: () => void;
  onClearFrames: () => void;
  onOpenMotionLab: () => void;
  onOpenTextToSprite: () => void;
  onLoadDemoRunner: () => void;
  onLoadDemoSlime: () => void;
}

export function FrameStrip({
  clips,
  activeClipId,
  clipFps,
  onSelectClip,
  onAddClip,
  onRenameClip,
  onDeleteClip,
  frames,
  selectedFrameIndex,
  onSelectFrame,
  onNudgeFrame,
  onResetFrameOffset,
  onSetFrameHold,
  onTransformFrame,
  onMoveFrame,
  onDuplicateFrame,
  onToggleFrame,
  onDeleteFrame,
  onReverseFrames,
  onClearFrames,
  onOpenMotionLab,
  onOpenTextToSprite,
  onLoadDemoRunner,
  onLoadDemoSlime,
}: FrameStripProps) {
  const activeClip = clips.find((c) => c.id === activeClipId) ?? clips[0];
  const activeCount = frames.filter((f) => f.enabled).length;
  const selectedFrame =
    selectedFrameIndex !== null && frames[selectedFrameIndex] ? frames[selectedFrameIndex] : null;
  const totalDurationMs = Math.round(
    frames
      .filter((f) => f.enabled)
      .reduce((acc, f) => acc + (1000 * (f.hold ?? 1)) / Math.max(1, clipFps), 0)
  );

  return (
    <div className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 space-y-3">
      {/* Multi-Clip Animation Tags Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Animation clips"
        >
          {clips.map((clip) => {
            const isActive = clip.id === activeClipId;
            return (
              <button
                key={clip.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectClip(clip.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap ${
                  isActive
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <span>{clip.name}</span>
                <span className="font-mono-code text-[10px] opacity-80">
                  {clip.frames.length}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onAddClip}
            className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-medium transition flex items-center gap-1 whitespace-nowrap"
          >
            <Plus className="w-3 h-3" aria-hidden="true" />
            <span>Add Clip</span>
          </button>
        </div>

        {activeClip && (
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <span>Clip Tag</span>
              <input
                type="text"
                aria-label="Active clip name"
                value={activeClip.name}
                onChange={(e) => onRenameClip(activeClip.id, e.target.value)}
                className="w-28 rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
              />
            </label>
            {clips.length > 1 && (
              <button
                type="button"
                onClick={() => onDeleteClip(activeClip.id)}
                aria-label={`Delete clip ${activeClip.name}`}
                className="p-1.5 rounded bg-slate-800 hover:bg-rose-700 text-rose-300 transition"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Frame Count & Timeline Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold tracking-wide text-slate-200 flex items-center gap-1.5">
          <Film className="w-3.5 h-3.5 text-indigo-400" aria-hidden="true" />
          <span>Frames</span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span data-testid="frame-count-readout" className="font-mono-code text-slate-400 font-normal">
            {activeCount} active / {frames.length}
          </span>
          {activeCount > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="font-mono-code text-[11px] text-slate-400 font-normal">
                {totalDurationMs}ms loop
              </span>
            </>
          )}
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenTextToSprite}
            className="px-2.5 py-1 rounded-md bg-emerald-700/80 hover:bg-emerald-600 text-white text-[11px] font-medium transition flex items-center gap-1.5 whitespace-nowrap"
          >
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>Text to Sprite</span>
          </button>
          <button
            type="button"
            onClick={onOpenMotionLab}
            disabled={frames.length === 0}
            className="px-2.5 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-[11px] font-medium transition flex items-center gap-1.5 whitespace-nowrap"
          >
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>Motion Lab</span>
          </button>
          <button
            type="button"
            onClick={onReverseFrames}
            disabled={frames.length < 2}
            className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 text-[11px] font-medium transition whitespace-nowrap"
          >
            Reverse Order
          </button>
          <button
            type="button"
            onClick={onClearFrames}
            disabled={frames.length === 0}
            className="px-2.5 py-1 rounded-md bg-rose-950/60 hover:bg-rose-900/70 disabled:opacity-40 disabled:cursor-not-allowed border border-rose-800/50 text-rose-300 text-[11px] font-medium transition whitespace-nowrap"
          >
            Clear All
          </button>
        </div>
      </div>

      {/* Selected Frame Inspector: Offset + Hold Weight + Pixel Transforms + Tween */}
      {selectedFrame && selectedFrameIndex !== null && (
        <div
          data-testid="frame-offset-bar"
          className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-900/90 border border-slate-800 rounded-lg px-3 py-2 text-[11px]"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-indigo-300 font-medium">
              Frame #{selectedFrameIndex + 1}
            </span>

            {/* Offset Nudgers */}
            <div className="flex items-center gap-1">
              <span className="text-slate-400">X</span>
              <button
                type="button"
                aria-label="Nudge X left"
                onClick={() => onNudgeFrame(selectedFrameIndex, -1, 0)}
                className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                <Minus className="w-3 h-3" aria-hidden="true" />
              </button>
              <span data-testid="offset-x-val" className="w-7 text-center font-mono-code text-white">
                {selectedFrame.offsetX}
              </span>
              <button
                type="button"
                aria-label="Nudge X right"
                onClick={() => onNudgeFrame(selectedFrameIndex, 1, 0)}
                className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center gap-1">
              <span className="text-slate-400">Y</span>
              <button
                type="button"
                aria-label="Nudge Y up"
                onClick={() => onNudgeFrame(selectedFrameIndex, 0, -1)}
                className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                <Minus className="w-3 h-3" aria-hidden="true" />
              </button>
              <span data-testid="offset-y-val" className="w-7 text-center font-mono-code text-white">
                {selectedFrame.offsetY}
              </span>
              <button
                type="button"
                aria-label="Nudge Y down"
                onClick={() => onNudgeFrame(selectedFrameIndex, 0, 1)}
                className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              aria-label="Reset frame offset"
              onClick={() => onResetFrameOffset(selectedFrameIndex)}
              className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center gap-1"
            >
              <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Reset</span>
            </button>

            <span aria-hidden="true" className="text-slate-700">
              |
            </span>

            {/* Beat Timing / Hold Multiplier */}
            <label className="flex items-center gap-1.5 text-slate-400">
              <span>Hold</span>
              <select
                aria-label="Frame hold multiplier"
                value={selectedFrame.hold ?? 1}
                onChange={(e) =>
                  onSetFrameHold(selectedFrameIndex, parseFloat(e.target.value) || 1)
                }
                className="rounded bg-slate-800 border border-slate-700 px-1.5 py-0.5 text-[11px] font-mono-code text-amber-300 focus:border-indigo-500 focus:outline-none"
              >
                {HOLD_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}× ({Math.round((1000 * opt) / Math.max(1, clipFps))}ms)
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Pixel & Motion Transforms */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onTransformFrame(selectedFrameIndex, 'flip-h')}
              aria-label="Flip frame horizontally"
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1"
            >
              <FlipHorizontal2 className="w-3 h-3 text-cyan-400" aria-hidden="true" />
              <span>Flip H</span>
            </button>
            <button
              type="button"
              onClick={() => onTransformFrame(selectedFrameIndex, 'flip-v')}
              aria-label="Flip frame vertically"
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1"
            >
              <FlipVertical2 className="w-3 h-3 text-cyan-400" aria-hidden="true" />
              <span>Flip V</span>
            </button>
            <button
              type="button"
              onClick={() => onTransformFrame(selectedFrameIndex, 'rotate-90')}
              aria-label="Rotate frame 90 degrees"
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1"
            >
              <RotateCw className="w-3 h-3 text-cyan-400" aria-hidden="true" />
              <span>90°</span>
            </button>
            <button
              type="button"
              onClick={() => onTransformFrame(selectedFrameIndex, 'hit-flash')}
              aria-label="Apply white hit flash"
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-200 flex items-center gap-1"
            >
              <Zap className="w-3 h-3 text-amber-400" aria-hidden="true" />
              <span>Hit Flash</span>
            </button>
            <button
              type="button"
              onClick={() => onTransformFrame(selectedFrameIndex, 'outline')}
              aria-label="Add 1px pixel outline"
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1"
            >
              <Square className="w-3 h-3 text-indigo-400" aria-hidden="true" />
              <span>Outline</span>
            </button>
            <button
              type="button"
              onClick={() => onTransformFrame(selectedFrameIndex, 'insert-tween')}
              disabled={frames.length < 2}
              aria-label="Insert in-between tween frame"
              className="px-2 py-1 rounded bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-600/50 disabled:opacity-40 text-indigo-200 flex items-center gap-1"
            >
              <Layers className="w-3 h-3 text-indigo-300" aria-hidden="true" />
              <span>+ Tween</span>
            </button>
          </div>
        </div>
      )}

      <div
        data-testid="frame-strip"
        className="flex gap-2.5 overflow-x-auto pb-2 min-h-[120px]"
      >
        {frames.length === 0 ? (
          <div className="w-full flex flex-col items-center justify-center py-6 text-slate-400 text-xs gap-2.5">
            <p>No frames in this clip yet. Drop images, generate from text, or load a starter sprite.</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenTextToSprite}
                className="px-3 py-1.5 rounded-md bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-medium transition"
              >
                Text to Sprite
              </button>
              <button
                type="button"
                onClick={onLoadDemoRunner}
                className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
              >
                Load Runner Demo
              </button>
              <button
                type="button"
                onClick={onLoadDemoSlime}
                className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition"
              >
                Load Slime Demo
              </button>
            </div>
          </div>
        ) : (
          frames.map((frame, idx) => (
            <FrameThumbCard
              key={frame.id}
              frame={frame}
              index={idx}
              total={frames.length}
              isSelected={selectedFrameIndex === idx}
              onSelect={() => onSelectFrame(selectedFrameIndex === idx ? null : idx)}
              onMoveLeft={() => onMoveFrame(idx, -1)}
              onMoveRight={() => onMoveFrame(idx, 1)}
              onDuplicate={() => onDuplicateFrame(idx)}
              onToggleEnabled={() => onToggleFrame(idx)}
              onDelete={() => onDeleteFrame(idx)}
            />
          ))
        )}
      </div>
    </div>
  );
}
