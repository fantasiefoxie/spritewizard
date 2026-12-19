import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, Sparkles, X, Check, Layers } from 'lucide-react';
import type {
  BackdropMode,
  MotionCategory,
  MotionEasing,
  MotionSynthesisConfig,
  ScalingMode,
  SpriteFrame,
} from '../types/sprite';
import { ANIMATION_STYLES, type AnimationStyleId } from '../utils/animationStyles';
import {
  cloneCanvas,
  renderMotionPoseToCanvas,
  synthesizeMotionClipFrames,
  trimCanvas,
} from '../utils/canvasPipeline';
import {
  createDefaultMotionConfig,
  evaluateMotionPose,
  MOTION_CATEGORIES,
  MOTION_PRESETS,
  type MotionPose,
} from '../utils/motionSynthesizer';

interface MotionLabModalProps {
  isOpen: boolean;
  frames: SpriteFrame[];
  selectedFrameIndex: number | null;
  clipFps: number;
  scaling: ScalingMode;
  backdrop: BackdropMode;
  nextFrameId: () => number;
  onClose: () => void;
  onApplyFrames: (frames: SpriteFrame[], mode: 'replace' | 'append', presetLabel: string) => void;
}

export function MotionLabModal({
  isOpen,
  frames,
  selectedFrameIndex,
  clipFps,
  scaling,
  backdrop,
  nextFrameId,
  onClose,
  onApplyFrames,
}: MotionLabModalProps) {
  const [config, setConfig] = useState<MotionSynthesisConfig>(() => ({
    ...createDefaultMotionConfig(),
    sourceFrameIndex: selectedFrameIndex ?? 0,
  }));
  const [playing, setPlaying] = useState(true);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<'all' | MotionCategory>('all');
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setConfig((prev) => ({
      ...prev,
      sourceFrameIndex:
        selectedFrameIndex !== null && frames[selectedFrameIndex]
          ? selectedFrameIndex
          : Math.min(prev.sourceFrameIndex, Math.max(0, frames.length - 1)),
    }));
    setPreviewIdx(0);
    setPlaying(true);
  }, [isOpen, selectedFrameIndex, frames.length]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const sourceFrame = frames[config.sourceFrameIndex] ?? frames[0] ?? null;

  const synthesizedPreview = useMemo(() => {
    if (!isOpen || !sourceFrame) return null;
    const count = Math.max(4, Math.min(24, Math.round(config.frameCount || 12)));
    const trimmedSource = trimCanvas(cloneCanvas(sourceFrame.canvas));
    const poses: MotionPose[] = [];
    const canvases: HTMLCanvasElement[] = [];

    for (let i = 0; i < count; i++) {
      const pose = evaluateMotionPose(i, count, config);
      poses.push(pose);
      canvases.push(
        renderMotionPoseToCanvas(trimmedSource, pose, {
          scaling,
          groundShadow: config.groundShadow,
          preTrimmed: true,
        })
      );
    }
    return { poses, canvases };
  }, [isOpen, sourceFrame, config, scaling]);

  useEffect(() => {
    if (!isOpen || !playing || !synthesizedPreview || synthesizedPreview.canvases.length <= 1) {
      return;
    }

    const poses = synthesizedPreview.poses;
    const baseMs = 1000 / Math.max(1, clipFps);
    const currHold = poses[previewIdx % poses.length]?.hold ?? 1;
    const delayMs = Math.max(16, Math.round(baseMs * currHold));

    const timerId = window.setTimeout(() => {
      setPreviewIdx((prev) => (prev + 1) % poses.length);
    }, delayMs);

    return () => window.clearTimeout(timerId);
  }, [isOpen, playing, synthesizedPreview, clipFps, previewIdx]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !synthesizedPreview || synthesizedPreview.canvases.length === 0) return;
    const idx = previewIdx % synthesizedPreview.canvases.length;
    const src = synthesizedPreview.canvases[idx];
    const scale = Math.max(1, Math.min(4, Math.floor(180 / Math.max(src.width, src.height))));
    canvas.width = src.width * scale;
    canvas.height = src.height * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = scaling === 'smooth';
      ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    }
  }, [synthesizedPreview, previewIdx, scaling]);

  if (!isOpen || !sourceFrame) return null;

  const activePose =
    synthesizedPreview?.poses[previewIdx % (synthesizedPreview.poses.length || 1)] ?? null;
  const activePresetMeta = MOTION_PRESETS.find((p) => p.id === config.preset);

  const stageBgClass =
    backdrop === 'dark'
      ? 'bg-slate-950'
      : backdrop === 'light'
      ? 'bg-slate-200'
      : 'checkerboard';

  const commitSynthesis = (mode: 'replace' | 'append') => {
    const baseName = sourceFrame.name.replace(/_\d+$/, '') || 'sprite';
    const { frames: generated } = synthesizeMotionClipFrames(
      sourceFrame.canvas,
      config,
      scaling,
      baseName,
      nextFrameId
    );
    onApplyFrames(generated, mode, activePresetMeta?.label || config.preset);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="motion-lab-title"
        className="w-full max-w-4xl bg-[#111622] border border-slate-700/90 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="motion-lab-title" className="text-sm font-semibold text-white">
                Motion Lab · Sprite-to-Animation Synthesizer
              </h2>
              <p className="text-[11px] text-slate-400">
                Volume-preserving squash &amp; stretch, anticipation, smear trails, and contact shadows
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Motion Lab"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Controls Column */}
          <div className="lg:col-span-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <label className="block">
                <span className="text-[11px] text-slate-400">Source Sprite Frame</span>
                <select
                  aria-label="Source frame for Motion Lab"
                  value={config.sourceFrameIndex}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      sourceFrameIndex: parseInt(e.target.value, 10) || 0,
                    }))
                  }
                  className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                >
                  {frames.map((f, idx) => (
                    <option key={f.id} value={idx}>
                      #{idx + 1} · {f.name} ({f.canvas.width}×{f.canvas.height})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-[11px] text-slate-400">Animation Style</span>
                <select
                  aria-label="Motion animation style"
                  value={config.styleId ?? 'pixar-3d'}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      styleId: e.target.value as AnimationStyleId,
                    }))
                  }
                  className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                >
                  {ANIMATION_STYLES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-[11px] text-slate-400">Easing Curve</span>
                <select
                  aria-label="Motion easing curve"
                  value={config.easing}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      easing: e.target.value as MotionEasing,
                    }))
                  }
                  className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="smooth">Smooth In/Out</option>
                  <option value="elastic">Elastic Overshoot</option>
                  <option value="snappy">Snappy Launch</option>
                  <option value="linear">Linear</option>
                </select>
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] text-slate-400">
                  Sprite Activity ({selectedCategory === 'all' ? `${MOTION_PRESETS.length} actions` : `${MOTION_PRESETS.filter((p) => p.category === selectedCategory).length} in category`})
                </span>
              </div>

              <div
                className="flex flex-wrap gap-1 mb-2"
                role="group"
                aria-label="Motion activity categories"
              >
                <button
                  type="button"
                  aria-pressed={selectedCategory === 'all'}
                  onClick={() => setSelectedCategory('all')}
                  className={`px-2 py-1 rounded text-[10px] font-medium border transition ${
                    selectedCategory === 'all'
                      ? 'bg-indigo-600/25 border-indigo-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  All ({MOTION_PRESETS.length})
                </button>
                {MOTION_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`px-2 py-1 rounded text-[10px] font-medium border transition ${
                        active
                          ? 'bg-indigo-600/25 border-indigo-500 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                {MOTION_PRESETS.filter(
                  (preset) => selectedCategory === 'all' || preset.category === selectedCategory
                ).map((preset) => {
                  const active = config.preset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          preset: preset.id,
                          frameCount: preset.defaultFrames,
                        }))
                      }
                      className={`text-left px-2.5 py-2 rounded-lg border transition ${
                        active
                          ? 'bg-indigo-600/20 border-indigo-500 text-white'
                          : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-medium">{preset.label}</div>
                      <div className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">
                        {preset.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <label htmlFor="motion-frames-slider">Output Frames</label>
                  <span className="font-mono-code text-slate-200">{config.frameCount}</span>
                </div>
                <input
                  id="motion-frames-slider"
                  type="range"
                  min={4}
                  max={24}
                  value={config.frameCount}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      frameCount: parseInt(e.target.value, 10) || 12,
                    }))
                  }
                  className="w-full accent-indigo-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <label htmlFor="motion-intensity-slider">Motion Energy</label>
                  <span className="font-mono-code text-slate-200">
                    {Math.round(config.intensity * 100)}%
                  </span>
                </div>
                <input
                  id="motion-intensity-slider"
                  type="range"
                  min={0.3}
                  max={1.8}
                  step={0.05}
                  value={config.intensity}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      intensity: parseFloat(e.target.value) || 1,
                    }))
                  }
                  className="w-full accent-indigo-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <label htmlFor="motion-squash-slider">Squash &amp; Stretch</label>
                  <span className="font-mono-code text-slate-200">
                    {Math.round(config.squashStretch * 100)}%
                  </span>
                </div>
                <input
                  id="motion-squash-slider"
                  type="range"
                  min={0}
                  max={1.4}
                  step={0.05}
                  value={config.squashStretch}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      squashStretch: parseFloat(e.target.value) || 0,
                    }))
                  }
                  className="w-full accent-cyan-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <label htmlFor="motion-tilt-slider">Follow-Through Tilt</label>
                  <span className="font-mono-code text-slate-200">
                    {Math.round(config.secondaryTilt * 100)}%
                  </span>
                </div>
                <input
                  id="motion-tilt-slider"
                  type="range"
                  min={0}
                  max={1.4}
                  step={0.05}
                  value={config.secondaryTilt}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      secondaryTilt: parseFloat(e.target.value) || 0,
                    }))
                  }
                  className="w-full accent-cyan-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
              <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.smearFrames}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, smearFrames: e.target.checked }))
                  }
                  className="rounded bg-slate-800 border-slate-600 text-indigo-500"
                />
                <span>Velocity Smear Trails</span>
              </label>
              <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.groundShadow}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, groundShadow: e.target.checked }))
                  }
                  className="rounded bg-slate-800 border-slate-600 text-indigo-500"
                />
                <span>Dynamic Contact Shadow</span>
              </label>
            </div>
          </div>

          {/* Live Rig Preview & Beat Timeline Column */}
          <div className="lg:col-span-6 flex flex-col space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">Live Rig Preview</span>
              {activePose && (
                <span
                  data-testid="motion-beat-readout"
                  className="font-mono-code text-[11px] text-cyan-300"
                >
                  #{previewIdx + 1} · {activePose.phaseLabel}
                  {activePose.hold !== 1 ? ` · ${activePose.hold}× hold` : ''}
                </span>
              )}
            </div>

            <div
              className={`${stageBgClass} rounded-xl border border-slate-800 h-60 flex items-center justify-center relative overflow-hidden`}
            >
              <canvas
                ref={previewCanvasRef}
                data-testid="motion-preview-canvas"
                className={`${scaling === 'pixel' ? 'pixelated' : ''} max-w-full max-h-full`}
              />
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                aria-label={playing ? 'Pause motion preview' : 'Play motion preview'}
                className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-md bg-slate-950/90 hover:bg-slate-900 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5"
              >
                {playing ? (
                  <>
                    <Pause className="w-3 h-3" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" aria-hidden="true" />
                    <span>Play</span>
                  </>
                )}
              </button>
            </div>

            {/* Keyframe Beat Scrubber */}
            {synthesizedPreview && (
              <div>
                <div className="text-[11px] text-slate-400 mb-1.5">
                  Synthesized Beat Sheet (click frame to inspect pose)
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {synthesizedPreview.poses.map((pose, idx) => {
                    const isCurrent = idx === previewIdx % synthesizedPreview.poses.length;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setPlaying(false);
                          setPreviewIdx(idx);
                        }}
                        className={`px-2 py-1.5 rounded border text-left transition ${
                          isCurrent
                            ? 'bg-indigo-600/25 border-indigo-500 text-white'
                            : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between font-mono-code text-[10px]">
                          <span>#{idx + 1}</span>
                          {pose.hold !== 1 && (
                            <span className="text-amber-300">{pose.hold}×</span>
                          )}
                        </div>
                        <div className="text-[10px] truncate mt-0.5 text-slate-300">
                          {pose.phaseLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-800 bg-slate-950/50 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            Generating {config.frameCount} volume-preserved poses from “{sourceFrame.name}”
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => commitSynthesis('append')}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              <span>Append to Clip</span>
            </button>
            <button
              type="button"
              onClick={() => commitSynthesis('replace')}
              className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Apply to Clip ({config.frameCount} Frames)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
