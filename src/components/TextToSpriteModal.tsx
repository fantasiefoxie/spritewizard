import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Cpu,
  Dices,
  Film,
  Plus,
  Wand2,
  X,
} from 'lucide-react';
import type {
  BackdropMode,
  MotionPresetId,
  ScalingMode,
  SpriteFrame,
} from '../types/sprite';
import {
  BUILTIN_AI_ENDPOINTS,
  extractJsonObjectFromLlmText,
  loadCustomEndpointsFromStorage,
  saveCustomEndpointsToStorage,
  validateLocalLoopbackUrl,
  type AiEndpointConfig,
  type SecretEnvSlot,
} from '../utils/aiEndpoints';
import {
  cloneCanvas,
  renderBlueprintToCanvas,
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
import {
  generateProceduralSpriteFromText,
  normalizeAiSpriteJson,
  type TextSpriteBlueprint,
  type TextSpriteStyle,
} from '../utils/textToSprite';
import { AiEndpointPanel } from './AiEndpointPanel';

type EngineMode = 'local' | 'endpoint';

interface PromptChip {
  label: string;
  prompt: string;
  style: TextSpriteStyle;
}

const PROMPT_CHIPS: PromptChip[] = [
  {
    label: 'Cyber Knight',
    prompt: 'cyberpunk knight with glowing visor and katana',
    style: 'pixel-16',
  },
  {
    label: 'Royal Slime',
    prompt: 'emerald crystal slime with gold crown',
    style: 'pixel-16',
  },
  {
    label: 'Crimson Phoenix',
    prompt: 'crimson fire phoenix dragon with glowing wings',
    style: 'pixel-24',
  },
  {
    label: 'Shadow Wizard',
    prompt: 'arcane purple wizard mage with cape and staff',
    style: 'vector-cel',
  },
  {
    label: 'Frost Wolf',
    prompt: 'glacial blue wolf beast with glowing eyes',
    style: 'pixel-24',
  },
  {
    label: 'Golden Katana',
    prompt: 'golden glowing katana sword relic',
    style: 'pixel-16',
  },
];

interface TextToSpriteModalProps {
  isOpen: boolean;
  hasExistingFrames: boolean;
  clipFps: number;
  scaling: ScalingMode;
  backdrop: BackdropMode;
  nextFrameId: () => number;
  onClose: () => void;
  onApplySpriteFrames: (
    frames: SpriteFrame[],
    mode: 'replace' | 'append',
    spritePrefix: string,
    summaryLabel: string
  ) => void;
}

export function TextToSpriteModal({
  isOpen,
  hasExistingFrames,
  clipFps,
  scaling,
  backdrop,
  nextFrameId,
  onClose,
  onApplySpriteFrames,
}: TextToSpriteModalProps) {
  const [prompt, setPrompt] = useState('emerald crystal slime with gold crown');
  const [style, setStyle] = useState<TextSpriteStyle>('pixel-16');
  const [engine, setEngine] = useState<EngineMode>('local');
  const [seedOffset, setSeedOffset] = useState(0);

  const [aiBlueprint, setAiBlueprint] = useState<TextSpriteBlueprint | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [customEndpoints, setCustomEndpoints] = useState<AiEndpointConfig[]>(() =>
    loadCustomEndpointsFromStorage()
  );
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>('gemini-helium');
  const [configuredSecrets, setConfiguredSecrets] = useState<SecretEnvSlot[]>(['NONE']);

  const allEndpoints = useMemo(
    () => [...BUILTIN_AI_ENDPOINTS, ...customEndpoints],
    [customEndpoints]
  );
  const selectedEndpoint = useMemo(
    () => allEndpoints.find((ep) => ep.id === selectedEndpointId) ?? allEndpoints[0],
    [allEndpoints, selectedEndpointId]
  );

  const [autoAnimate, setAutoAnimate] = useState(true);
  const [motionPreset, setMotionPreset] = useState<MotionPresetId>('jump-bounce');
  const [hasManualPreset, setHasManualPreset] = useState(false);
  const [frameCount, setFrameCount] = useState(10);
  const [applyMode, setApplyMode] = useState<'replace' | 'append'>(
    hasExistingFrames ? 'append' : 'replace'
  );

  const [baseCanvas, setBaseCanvas] = useState<HTMLCanvasElement | null>(null);
  const [previewIdx, setPreviewIdx] = useState(0);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setApplyMode(hasExistingFrames ? 'append' : 'replace');
    setPreviewIdx(0);
    let cancelled = false;
    fetch('/api/ai-endpoints/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.configuredSecrets)) {
          setConfiguredSecrets(data.configuredSecrets);
        }
      })
      .catch(() => {
        // Status pill remains accurate with default ['NONE'] when offline
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, hasExistingFrames]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const localBlueprint = useMemo(
    () => generateProceduralSpriteFromText(prompt, style, seedOffset),
    [prompt, style, seedOffset]
  );

  const activeBlueprint: TextSpriteBlueprint =
    engine === 'endpoint' && aiBlueprint ? aiBlueprint : localBlueprint;

  useEffect(() => {
    if (!hasManualPreset && activeBlueprint?.recommendedMotion) {
      setMotionPreset(activeBlueprint.recommendedMotion);
    }
  }, [activeBlueprint?.recommendedMotion, hasManualPreset]);

  // Rasterize active blueprint into HTMLCanvasElement
  useEffect(() => {
    if (!isOpen || !activeBlueprint) return;
    let cancelled = false;
    renderBlueprintToCanvas(activeBlueprint)
      .then((canvas) => {
        if (!cancelled) {
          setBaseCanvas(canvas);
          setPreviewIdx(0);
        }
      })
      .catch(() => {
        if (!cancelled) setBaseCanvas(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, activeBlueprint]);

  // Synthesize Pixar preview loop when Auto-Animate is active
  const animatedPreview = useMemo(() => {
    if (!isOpen || !baseCanvas || !autoAnimate) return null;
    const motionConfig = {
      ...createDefaultMotionConfig(),
      preset: motionPreset,
      frameCount,
      groundShadow: true,
    };
    const trimmed = trimCanvas(cloneCanvas(baseCanvas));
    const poses: MotionPose[] = [];
    const canvases: HTMLCanvasElement[] = [];
    const effectiveScaling: ScalingMode =
      activeBlueprint.kind !== 'pixel' ? 'smooth' : scaling;

    for (let i = 0; i < frameCount; i++) {
      const pose = evaluateMotionPose(i, frameCount, motionConfig);
      poses.push(pose);
      canvases.push(
        renderMotionPoseToCanvas(trimmed, pose, {
          scaling: effectiveScaling,
          groundShadow: true,
          preTrimmed: true,
        })
      );
    }
    return { poses, canvases, motionConfig, effectiveScaling };
  }, [isOpen, baseCanvas, autoAnimate, motionPreset, frameCount, scaling, activeBlueprint.kind]);

  useEffect(() => {
    if (!isOpen || !autoAnimate || !animatedPreview || animatedPreview.canvases.length <= 1) {
      return;
    }
    const baseMs = 1000 / Math.max(1, clipFps);
    const hold = animatedPreview.poses[previewIdx % animatedPreview.poses.length]?.hold ?? 1;
    const delayMs = Math.max(24, Math.round(baseMs * hold));

    const timer = window.setTimeout(() => {
      setPreviewIdx((prev) => (prev + 1) % animatedPreview.canvases.length);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [isOpen, autoAnimate, animatedPreview, clipFps, previewIdx]);

  // Draw preview frame onto display canvas
  useEffect(() => {
    const target = previewCanvasRef.current;
    if (!target || !baseCanvas) return;

    const frameCanvas =
      autoAnimate && animatedPreview && animatedPreview.canvases.length > 0
        ? animatedPreview.canvases[previewIdx % animatedPreview.canvases.length]
        : baseCanvas;

    const scale = activeBlueprint.kind !== 'pixel' ? 1.5 : 3;
    const w = Math.max(96, Math.round(frameCanvas.width * scale));
    const h = Math.max(96, Math.round(frameCanvas.height * scale));
    target.width = w;
    target.height = h;
    const ctx = target.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    if (backdrop === 'dark') {
      ctx.fillStyle = '#0b0e14';
      ctx.fillRect(0, 0, w, h);
    } else if (backdrop === 'light') {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 0, w, h);
    }

    ctx.imageSmoothingEnabled = activeBlueprint.kind !== 'pixel' || scaling === 'smooth';
    ctx.drawImage(frameCanvas, 0, 0, w, h);
  }, [
    baseCanvas,
    autoAnimate,
    animatedPreview,
    previewIdx,
    activeBlueprint.kind,
    backdrop,
    scaling,
  ]);

  const handleAddEndpoint = useCallback((endpoint: AiEndpointConfig) => {
    setCustomEndpoints((prev) => {
      const next = [...prev, endpoint];
      saveCustomEndpointsToStorage(next);
      return next;
    });
    setSelectedEndpointId(endpoint.id);
    setAiError(null);
  }, []);

  const handleDeleteEndpoint = useCallback((id: string) => {
    setCustomEndpoints((prev) => {
      const next = prev.filter((ep) => ep.id !== id);
      saveCustomEndpointsToStorage(next);
      return next;
    });
    setSelectedEndpointId((curr) => (curr === id ? 'gemini-helium' : curr));
    setAiError(null);
  }, []);

  const handleRequestEndpoint = useCallback(async () => {
    const clean = prompt.trim();
    if (!clean) {
      setAiError('Please enter a prompt describing the sprite first.');
      return;
    }

    setIsAiLoading(true);
    setAiError(null);

    try {
      if (selectedEndpoint.protocol === 'gemini') {
        const res = await fetch('/api/text-to-sprite', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: clean, style }),
          signal: AbortSignal.timeout(15000),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Server error (${res.status})`);
        }
        if (!data?.blueprint) {
          throw new Error('Gemini returned an empty sprite blueprint.');
        }
        setAiBlueprint(data.blueprint);
        setHasManualPreset(false);
        return;
      }

      if (selectedEndpoint.protocol === 'ollama-local') {
        const urlCheck = validateLocalLoopbackUrl(selectedEndpoint.url);
        if (!urlCheck.ok) {
          throw new Error(urlCheck.error);
        }
        const gridSize = style === 'pixel-24' ? 24 : 16;
        const instruction =
          style === 'vector-cel'
            ? 'Return ONLY valid JSON with keys: name, recommendedMotion, summary, svgMarkup (128x128 transparent <svg>).'
            : `Return ONLY valid JSON with keys: name, recommendedMotion, summary, palette ([{symbol, hex}]), rows (${gridSize} strings of length ${gridSize} using "." for transparent pixels).`;
        const res = await fetch(urlCheck.url.toString(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: selectedEndpoint.model,
            prompt: `${instruction}\nDesign a 2D game sprite for: "${clean}"`,
            format: 'json',
            stream: false,
          }),
          signal: AbortSignal.timeout(20000),
        });
        if (!res.ok) {
          throw new Error(`Local model endpoint returned HTTP ${res.status}.`);
        }
        const data = (await res.json()) as { response?: string; message?: { content?: string } };
        const rawText = data.response ?? data.message?.content ?? '';
        if (!rawText) {
          throw new Error('Local model returned an empty response.');
        }
        const parsed = extractJsonObjectFromLlmText(rawText);
        const blueprint = normalizeAiSpriteJson(parsed);
        setAiBlueprint(blueprint);
        setHasManualPreset(false);
        return;
      }

      const res = await fetch('/api/custom-sprite-endpoint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: clean,
          style,
          protocol: selectedEndpoint.protocol,
          url: selectedEndpoint.url,
          model: selectedEndpoint.model,
          secretEnvName: selectedEndpoint.secretEnvName,
        }),
        signal: AbortSignal.timeout(18000),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Endpoint error (${res.status})`);
      }
      if (!data?.blueprint) {
        throw new Error(`${selectedEndpoint.name} returned an empty sprite blueprint.`);
      }
      setAiBlueprint(data.blueprint);
      setHasManualPreset(false);
    } catch (err) {
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        setAiError(
          `${selectedEndpoint.name} timed out. Use Local Forge (Instant) for immediate sprite generation.`
        );
      } else if (
        selectedEndpoint.protocol === 'ollama-local' &&
        err instanceof TypeError
      ) {
        setAiError(
          `Could not reach ${selectedEndpoint.url} from your browser. Make sure Ollama is running locally with OLLAMA_ORIGINS="*" enabled, or switch to Local Forge.`
        );
      } else {
        setAiError(err instanceof Error ? err.message : `Could not reach ${selectedEndpoint.name}.`);
      }
    } finally {
      setIsAiLoading(false);
    }
  }, [prompt, style, selectedEndpoint]);

  const handleAddSingleFrame = () => {
    if (!baseCanvas) return;
    const frame: SpriteFrame = {
      id: nextFrameId(),
      name: `${activeBlueprint.name}_01`,
      canvas: cloneCanvas(baseCanvas),
      enabled: true,
      offsetX: 0,
      offsetY: 0,
      hold: 1,
    };
    onApplySpriteFrames([frame], 'append', activeBlueprint.name, `Generated "${activeBlueprint.name}"`);
  };

  const handleGenerateAnimatedClip = () => {
    if (!baseCanvas) return;
    if (!autoAnimate) {
      handleAddSingleFrame();
      return;
    }
    const motionConfig = {
      ...createDefaultMotionConfig(),
      preset: motionPreset,
      frameCount,
      groundShadow: true,
    };
    const effectiveScaling: ScalingMode =
      activeBlueprint.kind !== 'pixel' ? 'smooth' : scaling;
    const { frames } = synthesizeMotionClipFrames(
      baseCanvas,
      motionConfig,
      effectiveScaling,
      activeBlueprint.name,
      nextFrameId
    );
    const presetMeta = MOTION_PRESETS.find((p) => p.id === motionPreset);
    onApplySpriteFrames(
      frames,
      applyMode,
      activeBlueprint.name,
      `${activeBlueprint.name} · ${presetMeta?.label ?? motionPreset}`
    );
  };

  if (!isOpen) return null;

  const paletteSwatches =
    activeBlueprint.kind === 'pixel'
      ? Object.entries(activeBlueprint.palette).slice(0, 7)
      : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="text-to-sprite-title"
    >
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col bg-[#111622] border border-slate-700/90 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#0d1118]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300">
              <Wand2 className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="text-to-sprite-title" className="text-sm font-semibold text-white">
                Text to Sprite Forge
              </h2>
              <p className="text-[11px] text-slate-400">
                Type any hero, creature, or relic — generate crisp sprite art &amp; Pixar motion loops
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Text to Sprite Forge"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Main Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Prompt + Engine + Preview */}
          <div className="lg:col-span-6 space-y-4">
            {/* Engine Switch */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-slate-400 block">
                Generation Engine
              </span>
              <div
                role="group"
                aria-label="Text to sprite engine"
                className="grid grid-cols-2 gap-1.5 bg-slate-900 p-1 rounded-lg border border-slate-800 text-xs"
              >
                <button
                  type="button"
                  aria-pressed={engine === 'local'}
                  onClick={() => {
                    setEngine('local');
                    setAiError(null);
                  }}
                  className={`py-1.5 px-2.5 rounded-md font-medium flex items-center justify-center gap-1.5 transition ${
                    engine === 'local'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Local Forge (Instant)</span>
                </button>
                <button
                  type="button"
                  aria-pressed={engine === 'endpoint'}
                  onClick={() => {
                    setEngine('endpoint');
                    setAiError(null);
                  }}
                  className={`py-1.5 px-2.5 rounded-md font-medium flex items-center justify-center gap-1.5 transition ${
                    engine === 'endpoint'
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>AI Endpoints</span>
                </button>
              </div>
            </div>

            {/* Prompt Input */}
            <div className="space-y-2">
              <label htmlFor="text-to-sprite-prompt" className="text-xs font-medium text-slate-200 block">
                Describe Your Sprite
              </label>
              <textarea
                id="text-to-sprite-prompt"
                rows={2}
                value={prompt}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  setHasManualPreset(false);
                }}
                placeholder="e.g. emerald crystal slime with gold crown, fire phoenix with glowing wings..."
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none resize-none"
              />

              {/* Prompt Inspiration Chips */}
              <div className="flex flex-wrap gap-1.5">
                {PROMPT_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => {
                      setPrompt(chip.prompt);
                      setStyle(chip.style);
                      setHasManualPreset(false);
                      setAiBlueprint(null);
                    }}
                    className="px-2 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[11px] text-slate-300 hover:text-white transition"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Art Style Selector + Variation / Gemini Request */}
            <div className="space-y-2">
              <span className="text-[11px] font-medium text-slate-400 block">
                Sprite Art Style
              </span>
              <div
                role="group"
                aria-label="Sprite style"
                className="grid grid-cols-3 gap-1.5 text-[11px]"
              >
                {(
                  [
                    { id: 'pixel-16', label: '16×16 Pixel' },
                    { id: 'pixel-24', label: '24×24 Pixel' },
                    { id: 'vector-cel', label: 'Cel-Vector SVG' },
                  ] as Array<{ id: TextSpriteStyle; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={style === opt.id}
                    onClick={() => setStyle(opt.id)}
                    className={`py-1.5 px-2 rounded-lg border font-medium transition ${
                      style === opt.id
                        ? 'bg-cyan-950/70 border-cyan-500 text-cyan-200'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {engine === 'local' ? (
                <button
                  type="button"
                  onClick={() => setSeedOffset((s) => s + 1)}
                  className="w-full py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center justify-center gap-1.5 transition"
                >
                  <Dices className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span>New Color Variation</span>
                </button>
              ) : (
                <AiEndpointPanel
                  endpoints={allEndpoints}
                  selectedEndpointId={selectedEndpoint.id}
                  configuredSecrets={configuredSecrets}
                  isLoading={isAiLoading}
                  error={aiError}
                  onSelectEndpoint={(id) => {
                    setSelectedEndpointId(id);
                    setAiError(null);
                  }}
                  onAddEndpoint={handleAddEndpoint}
                  onDeleteEndpoint={handleDeleteEndpoint}
                  onGenerateWithEndpoint={handleRequestEndpoint}
                  onSwitchToLocalForge={() => {
                    setEngine('local');
                    setAiError(null);
                  }}
                />
              )}
            </div>
          </div>

          {/* Right Column: Live Preview & Pixar Motion Animation Settings */}
          <div className="lg:col-span-6 space-y-4">
            {/* Preview Stage */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Live Sprite Preview</span>
                <span className="font-mono-code text-slate-300">
                  {activeBlueprint.name} · {activeBlueprint.width}×{activeBlueprint.height}
                </span>
              </div>
              <div
                className={`rounded-xl border border-slate-800 h-52 flex items-center justify-center relative overflow-hidden ${
                  backdrop === 'check'
                    ? 'checkerboard'
                    : backdrop === 'light'
                    ? 'bg-slate-200'
                    : 'bg-[#0b0e14]'
                }`}
              >
                <canvas
                  ref={previewCanvasRef}
                  data-testid="text-to-sprite-preview-canvas"
                  className={`max-h-full max-w-full ${
                    activeBlueprint.kind !== 'pixel' ? '' : 'pixelated'
                  }`}
                />
                <span className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded bg-slate-950/85 border border-slate-800 text-[10px] font-mono-code text-slate-300">
                  {autoAnimate
                    ? `Animated · Frame ${(previewIdx % frameCount) + 1}/${frameCount}`
                    : 'Static Pose'}
                </span>
                {paletteSwatches.length > 0 && (
                  <div className="absolute bottom-2 right-2.5 flex items-center gap-1 bg-slate-950/85 border border-slate-800 rounded px-1.5 py-1">
                    {paletteSwatches.map(([sym, hex]) => (
                      <span
                        key={sym}
                        title={`${sym}: ${hex}`}
                        className="w-2.5 h-2.5 rounded-xs border border-white/20"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-400">{activeBlueprint.summary}</p>
            </div>

            {/* Auto-Animate Pixar Motion Box */}
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3.5 space-y-3">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-indigo-400" aria-hidden="true" />
                  <span>Auto-Animate Pixar Motion Loop</span>
                </span>
                <input
                  type="checkbox"
                  checked={autoAnimate}
                  onChange={(e) => setAutoAnimate(e.target.checked)}
                  className="rounded bg-slate-800 border-slate-600 text-indigo-500"
                />
              </label>

              {autoAnimate && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-800/80">
                  <label className="block sm:col-span-2">
                    <span className="text-[11px] text-slate-400">Motion Style</span>
                    <select
                      aria-label="Auto-animate motion style"
                      value={motionPreset}
                      onChange={(e) => {
                        setMotionPreset(e.target.value as MotionPresetId);
                        setHasManualPreset(true);
                      }}
                      className="mt-1 w-full rounded-md bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    >
                      {MOTION_CATEGORIES.map((cat) => (
                        <optgroup key={cat.id} label={cat.label}>
                          {MOTION_PRESETS.filter((p) => p.category === cat.id).map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[11px] text-slate-400">Frames</span>
                    <select
                      aria-label="Generated frame count"
                      value={frameCount}
                      onChange={(e) => setFrameCount(parseInt(e.target.value, 10) || 10)}
                      className="mt-1 w-full rounded-md bg-slate-950 border border-slate-700 px-2 py-1.5 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
                    >
                      <option value={6}>6 frames</option>
                      <option value={10}>10 frames</option>
                      <option value={12}>12 frames</option>
                      <option value={16}>16 frames</option>
                    </select>
                  </label>
                </div>
              )}

              {hasExistingFrames && autoAnimate && (
                <div
                  role="group"
                  aria-label="Clip insertion mode"
                  className="grid grid-cols-2 gap-1.5 bg-slate-950 p-1 rounded-lg border border-slate-800 text-[11px]"
                >
                  <button
                    type="button"
                    aria-pressed={applyMode === 'append'}
                    onClick={() => setApplyMode('append')}
                    className={`py-1 rounded font-medium transition ${
                      applyMode === 'append'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Append to Clip
                  </button>
                  <button
                    type="button"
                    aria-pressed={applyMode === 'replace'}
                    onClick={() => setApplyMode('replace')}
                    className={`py-1 rounded font-medium transition ${
                      applyMode === 'replace'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Replace Clip
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-slate-800 bg-[#0d1118] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition"
          >
            Cancel
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddSingleFrame}
              disabled={!baseCanvas}
              className="px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-xs font-medium text-cyan-300 flex items-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Single Frame</span>
            </button>
            <button
              type="button"
              onClick={handleGenerateAnimatedClip}
              disabled={!baseCanvas}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white flex items-center gap-1.5 transition"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {autoAnimate
                  ? `Generate Animated Clip (${frameCount}f)`
                  : 'Add Sprite to Clip'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
