import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioWaveform,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  FileText,
  Layers,
  Loader2,
  Music2,
  Palette,
  Pause,
  Play,
  RefreshCw,
  SkipBack,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import type {
  BackdropMode,
  ClipAudioTrack,
  MotionPresetId,
  ScalingMode,
  SpriteFrame,
} from '../types/sprite';
import {
  analyzeAudioSamples,
  decodeAudioBlobToMonoSamples,
  DEMO_AUDIO_PRESETS,
  encodeMonoFloatToWavBlob,
  synthesizeDemoAudioSamples,
  type AnalyzedAudioTrack,
} from '../utils/audioIngester';
import {
  cloneCanvas,
  extractPaletteFromCanvas,
  renderMotionPoseToCanvas,
  synthesizeDirectorClipFrames,
  synthesizeTurnaroundFrames,
  trimCanvas,
} from '../utils/canvasPipeline';
import {
  BUILTIN_AI_ENDPOINTS,
  loadCustomEndpointsFromStorage,
} from '../utils/aiEndpoints';
import {
  choreographStoryPromptOffline,
  getPresetRgbPalette,
  normalizeFountainNewlines,
  PALETTE_PRESETS,
  type PalettePresetId,
  type RgbColor,
} from '../utils/spriteCookAi';
import { MOTION_CATEGORIES, MOTION_PRESETS } from '../utils/motionSynthesizer';
import {
  buildDirectorTimelineSchedule,
  parseScreenplayScript,
  SCREENPLAY_STARTERS,
  storyProseToFountain,
  type BeatAccentFx,
  type BeatOverride,
  type ScreenplayBeat,
} from '../utils/screenplayIngester';
import { StudioTimelineCanvas } from './StudioTimelineCanvas';

interface DirectorStudioProps {
  frames: SpriteFrame[];
  scaling: ScalingMode;
  backdrop: BackdropMode;
  nextFrameId: () => number;
  scriptText?: string;
  onScriptTextChange?: (next: string) => void;
  onGenerateDirectorClip: (options: {
    clipName: string;
    mode: 'new-clip' | 'replace-active';
    fps: number;
    frames: SpriteFrame[];
    audioTrack?: ClipAudioTrack;
  }) => void;
}

type SyncMode = 'combined' | 'script-only' | 'audio-only';

function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`;
}

export function DirectorStudio({
  frames,
  scaling,
  backdrop,
  nextFrameId,
  scriptText: controlledScriptText,
  onScriptTextChange,
  onGenerateDirectorClip,
}: DirectorStudioProps) {
  const scriptFileRef = useRef<HTMLInputElement | null>(null);
  const audioFileRef = useRef<HTMLInputElement | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const [uncontrolledScriptText, setUncontrolledScriptText] = useState(
    SCREENPLAY_STARTERS[0].script
  );
  const scriptText = controlledScriptText ?? uncontrolledScriptText;
  const setScriptText = useCallback(
    (nextOrUpdater: string | ((prev: string) => string)) => {
      if (onScriptTextChange) {
        const resolved =
          typeof nextOrUpdater === 'function' ? nextOrUpdater(scriptText) : nextOrUpdater;
        onScriptTextChange(resolved);
      } else {
        setUncontrolledScriptText(nextOrUpdater);
      }
    },
    [onScriptTextChange, scriptText]
  );
  const [beatOverrides, setBeatOverrides] = useState<Record<string, BeatOverride>>({});
  const [selectedBeatId, setSelectedBeatId] = useState<string | null>(null);

  const [targetFps, setTargetFps] = useState(12);
  const [syncMode, setSyncMode] = useState<SyncMode>('combined');
  const [reactivity, setReactivity] = useState(1.1);
  const [squashAmount, setSquashAmount] = useState(1.0);
  const [flashOnPeak, setFlashOnPeak] = useState(true);
  const [enableActingFx, setEnableActingFx] = useState(true);
  const [enableCameraShake, setEnableCameraShake] = useState(true);
  const [sourceFrameIdx, setSourceFrameIdx] = useState(0);

  // Stage studio & SpriteCook AI / @asynkimo 3D stack controls
  const [palettePreset, setPalettePreset] = useState<PalettePresetId>('none');
  const [stackDepth, setStackDepth] = useState<number>(0);
  const [isAiDirecting, setIsAiDirecting] = useState(false);
  const [aiDirectNote, setAiDirectNote] = useState<string | null>(null);
  const [showMotionArc, setShowMotionArc] = useState(true);
  const [showOnionSkin, setShowOnionSkin] = useState(false);
  const [showSafeGuides, setShowSafeGuides] = useState(true);
  const [stageBackdrop, setStageBackdrop] = useState<BackdropMode>(backdrop);
  const [stageMuted, setStageMuted] = useState(false);

  const [rawAudioSamples, setRawAudioSamples] = useState<{
    name: string;
    samples: Float32Array;
    sampleRate: number;
    blob: Blob;
    objectUrl: string;
  } | null>(null);
  const [isDecodingAudio, setIsDecodingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [previewIdx, setPreviewIdx] = useState(0);

  const [clipName, setClipName] = useState('director_cut');
  const [outputMode, setOutputMode] = useState<'new-clip' | 'replace-active'>('new-clip');

  useEffect(() => {
    const url = rawAudioSamples?.objectUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [rawAudioSamples?.objectUrl]);

  const parsedScript = useMemo(
    () => parseScreenplayScript(scriptText, targetFps),
    [scriptText, targetFps]
  );

  const effectiveBeats: ScreenplayBeat[] = useMemo(
    () =>
      parsedScript.beats.map((b) => {
        const ov = beatOverrides[b.id];
        if (!ov) return b;
        return {
          ...b,
          motionPreset: ov.motionPreset ?? b.motionPreset,
          intensity: ov.intensityMultiplier ? b.intensity * ov.intensityMultiplier : b.intensity,
          cameraShake: ov.cameraShake ?? b.cameraShake,
          accentFx: ov.accentFx ?? b.accentFx,
        };
      }),
    [parsedScript.beats, beatOverrides]
  );

  const activeSelectedBeat = useMemo(
    () => effectiveBeats.find((b) => b.id === selectedBeatId) ?? effectiveBeats[0] ?? null,
    [effectiveBeats, selectedBeatId]
  );

  const analyzedAudio: AnalyzedAudioTrack | null = useMemo(() => {
    if (!rawAudioSamples) return null;
    return analyzeAudioSamples(
      rawAudioSamples.samples,
      rawAudioSamples.sampleRate,
      targetFps,
      rawAudioSamples.name
    );
  }, [rawAudioSamples, targetFps]);

  const schedule = useMemo(
    () =>
      buildDirectorTimelineSchedule({
        beats: effectiveBeats,
        audioFrames: analyzedAudio?.frames ?? [],
        fps: targetFps,
        maxFrames: 72,
        mode: syncMode,
        reactivity,
        squashAmount,
        flashOnPeak,
        enableActingFx,
        enableCameraShake,
      }),
    [
      effectiveBeats,
      analyzedAudio,
      targetFps,
      syncMode,
      reactivity,
      squashAmount,
      flashOnPeak,
      enableActingFx,
      enableCameraShake,
    ]
  );

  const sourceFrame = frames[sourceFrameIdx] ?? frames[0] ?? null;

  const activePaletteRgb: RgbColor[] | undefined = useMemo(() => {
    if (palettePreset === 'none') return undefined;
    if (palettePreset === 'source-lock') {
      return sourceFrame ? extractPaletteFromCanvas(sourceFrame.canvas, 20) : undefined;
    }
    return getPresetRgbPalette(palettePreset);
  }, [palettePreset, sourceFrame]);

  const stageCanvases = useMemo(() => {
    if (!sourceFrame || schedule.length === 0) return [];
    const trimmed = trimCanvas(cloneCanvas(sourceFrame.canvas));
    return schedule.map((pose) =>
      renderMotionPoseToCanvas(trimmed, pose, {
        scaling,
        groundShadow: true,
        preTrimmed: true,
        stackDepth,
        paletteLock: activePaletteRgb,
      })
    );
  }, [sourceFrame, schedule, scaling, stackDepth, activePaletteRgb]);

  useEffect(() => {
    if (previewIdx >= schedule.length) {
      setPreviewIdx(0);
    }
  }, [schedule.length, previewIdx]);

  // Keyboard shortcuts when not focused inside text inputs/selects
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        setPreviewIdx((p) => (p - 1 + Math.max(1, schedule.length)) % Math.max(1, schedule.length));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        setPreviewIdx((p) => (p + 1) % Math.max(1, schedule.length));
      } else if (e.key.toLowerCase() === 'm') {
        setStageMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [schedule.length]);

  // Frame-accurate playback synced with audio element clock
  useEffect(() => {
    if (!isPlaying || schedule.length <= 1) return;

    const audioEl = audioElRef.current;
    const hasAudio = Boolean(rawAudioSamples && syncMode !== 'script-only' && audioEl);

    if (hasAudio && audioEl) {
      audioEl.muted = stageMuted;
      audioEl.currentTime =
        (previewIdx / Math.max(1, targetFps)) % Math.max(0.1, audioEl.duration || 3);
      audioEl.play().catch(() => {});
    }

    const intervalMs = Math.max(32, Math.round(1000 / Math.max(1, targetFps)));
    const timer = window.setInterval(() => {
      if (
        hasAudio &&
        audioEl &&
        !audioEl.paused &&
        Number.isFinite(audioEl.duration) &&
        audioEl.duration > 0
      ) {
        const syncedIdx =
          Math.floor((audioEl.currentTime % audioEl.duration) * targetFps) % schedule.length;
        setPreviewIdx(syncedIdx);
      } else {
        setPreviewIdx((prev) => (prev + 1) % schedule.length);
      }
    }, intervalMs);

    return () => {
      window.clearInterval(timer);
      if (audioEl && !audioEl.paused) {
        audioEl.pause();
      }
    };
  }, [isPlaying, schedule.length, targetFps, rawAudioSamples, syncMode, stageMuted]);

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.muted = stageMuted;
    }
  }, [stageMuted]);

  // Paint active sprite + optional Onion Skin, Motion Arc Spline Trail & Safe Guides onto Director Stage
  useEffect(() => {
    const canvas = stageCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (stageCanvases.length === 0) {
      canvas.width = 96;
      canvas.height = 96;
      ctx.clearRect(0, 0, 96, 96);
      return;
    }

    const safeIdx = previewIdx % stageCanvases.length;
    const src = stageCanvases[safeIdx];
    const scale = Math.max(1, Math.min(4, Math.floor(172 / Math.max(src.width, src.height))));
    const w = src.width * scale;
    const h = src.height * scale;
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = scaling === 'smooth';

    // Onion skinning (previous 2 frames in warm rose, next frame in cool cyan)
    if (showOnionSkin && stageCanvases.length > 2) {
      const prevIdx = (safeIdx - 1 + stageCanvases.length) % stageCanvases.length;
      const nextIdx = (safeIdx + 1) % stageCanvases.length;
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.drawImage(stageCanvases[prevIdx], 0, 0, w, h);
      ctx.globalAlpha = 0.16;
      ctx.drawImage(stageCanvases[nextIdx], 0, 0, w, h);
      ctx.restore();
    }

    ctx.drawImage(src, 0, 0, w, h);

    // Pixar Motion Arc Trajectory Trail across active beat / neighborhood
    if (showMotionArc && schedule.length > 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      const spanStart = Math.max(0, safeIdx - 8);
      const spanEnd = Math.min(schedule.length - 1, safeIdx + 8);
      for (let i = spanStart; i <= spanEnd; i++) {
        const p = schedule[i];
        const px = w * (0.5 + p.txRatio * 0.4);
        const py = h * (0.56 + p.tyRatio * 0.55);
        if (i === spanStart) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      for (let i = spanStart; i <= spanEnd; i++) {
        const p = schedule[i];
        const px = w * (0.5 + p.txRatio * 0.4);
        const py = h * (0.56 + p.tyRatio * 0.55);
        ctx.fillStyle = i === safeIdx ? '#34d399' : p.isAudioOnset ? '#f59e0b' : '#22d3ee';
        ctx.beginPath();
        ctx.arc(px, py, i === safeIdx ? 3.5 : 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Broadcast Action Safe & Baseline Guides
    if (showSafeGuides) {
      ctx.save();
      ctx.strokeStyle =
        stageBackdrop === 'light' ? 'rgba(79, 70, 229, 0.4)' : 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(w * 0.08) + 0.5, Math.round(h * 0.08) + 0.5, Math.round(w * 0.84), Math.round(h * 0.84));
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(Math.round(w * 0.5) + 0.5, 0);
      ctx.lineTo(Math.round(w * 0.5) + 0.5, h);
      ctx.stroke();
      ctx.restore();
    }
  }, [
    stageCanvases,
    previewIdx,
    scaling,
    showOnionSkin,
    showMotionArc,
    showSafeGuides,
    stageBackdrop,
    schedule,
  ]);

  const handleLoadScriptFile = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      setScriptText(text);
      setBeatOverrides({});
      setSelectedBeatId(null);
      setPreviewIdx(0);
    } catch {
      // ignore unreadable file
    }
  }, []);

  const handleFormatStoryProse = useCallback(() => {
    setScriptText((curr) => storyProseToFountain(curr));
    setBeatOverrides({});
    setSelectedBeatId(null);
    setAiDirectNote(null);
    setPreviewIdx(0);
  }, []);

  const handleAiDirect = useCallback(async () => {
    setIsAiDirecting(true);
    setAiDirectNote(null);
    const concept = scriptText.trim() || 'Hero leaps and unleashes a sweeping slash!';
    try {
      const savedCustom = loadCustomEndpointsFromStorage();
      const firstCustomChat = savedCustom.find((e) => e.protocol === 'openai-chat');
      const endpoint = firstCustomChat ?? BUILTIN_AI_ENDPOINTS[0];

      const res = await fetch('/api/ai-direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          concept,
          protocol: endpoint.protocol,
          url: endpoint.url,
          model: endpoint.model,
          secretEnvName: endpoint.secretEnvName,
        }),
      });
      if (!res.ok) throw new Error('AI Direct unavailable');
      const data = (await res.json()) as {
        package?: {
          script: string;
          suggestedPalette: PalettePresetId;
          suggestedStackDepth: number;
          notes: string;
        };
        source?: string;
      };
      const pkg = data.package ?? choreographStoryPromptOffline(concept);
      setScriptText(normalizeFountainNewlines(pkg.script));
      setPalettePreset(pkg.suggestedPalette);
      if (pkg.suggestedStackDepth > 0) {
        setStackDepth(pkg.suggestedStackDepth);
      }
      setBeatOverrides({});
      setSelectedBeatId(null);
      setPreviewIdx(0);
      setAiDirectNote(`${pkg.notes}${data.source ? ` (${data.source})` : ''}`);
    } catch {
      const pkg = choreographStoryPromptOffline(concept);
      setScriptText(pkg.script);
      setPalettePreset(pkg.suggestedPalette);
      if (pkg.suggestedStackDepth > 0) setStackDepth(pkg.suggestedStackDepth);
      setBeatOverrides({});
      setSelectedBeatId(null);
      setPreviewIdx(0);
      setAiDirectNote(pkg.notes);
    } finally {
      setIsAiDirecting(false);
    }
  }, [scriptText]);

  const handleLoadAudioFile = useCallback(async (file: File) => {
    setIsDecodingAudio(true);
    setAudioError(null);
    setIsPlaying(false);
    try {
      const decoded = await decodeAudioBlobToMonoSamples(file);
      const objectUrl = URL.createObjectURL(file);
      setRawAudioSamples({
        name: file.name.replace(/\.[^.]+$/, '') || 'audio_track',
        samples: decoded.samples,
        sampleRate: decoded.sampleRate,
        blob: file,
        objectUrl,
      });
      setSyncMode((curr) => (curr === 'script-only' ? 'combined' : curr));
      setPreviewIdx(0);
    } catch (err) {
      setAudioError(
        err instanceof Error
          ? err.message
          : 'Could not decode that audio file. Try WAV, MP3, OGG, or a built-in reference track.'
      );
    } finally {
      setIsDecodingAudio(false);
    }
  }, []);

  const handleLoadDemoAudio = useCallback((presetId: 'battle-drums' | 'dialogue-cadence') => {
    setIsPlaying(false);
    setAudioError(null);
    const sampleRate = 22050;
    const samples = synthesizeDemoAudioSamples(presetId, sampleRate);
    const wavBlob = encodeMonoFloatToWavBlob(samples, sampleRate);
    const objectUrl = URL.createObjectURL(wavBlob);
    setRawAudioSamples({
      name: presetId,
      samples,
      sampleRate,
      blob: wavBlob,
      objectUrl,
    });
    setSyncMode((curr) => (curr === 'script-only' ? 'combined' : curr));
    setPreviewIdx(0);
  }, []);

  const seekToFrame = useCallback(
    (idx: number) => {
      setPreviewIdx(idx);
      if (audioElRef.current && analyzedAudio) {
        audioElRef.current.currentTime =
          (idx / Math.max(1, targetFps)) % Math.max(0.1, analyzedAudio.durationSec);
      }
    },
    [analyzedAudio, targetFps]
  );

  const handleCommitToEditor = () => {
    if (!sourceFrame || schedule.length === 0) return;
    setIsPlaying(false);
    const baseName = sourceFrame.name.replace(/_\d+$/, '') || 'sprite';
    const generated = synthesizeDirectorClipFrames(
      sourceFrame.canvas,
      schedule,
      scaling,
      baseName,
      nextFrameId,
      true,
      {
        stackDepth,
        paletteLock: activePaletteRgb,
      }
    );

    const attachedAudio: ClipAudioTrack | undefined =
      rawAudioSamples && analyzedAudio && syncMode !== 'script-only'
        ? {
            name: rawAudioSamples.name,
            objectUrl: URL.createObjectURL(rawAudioSamples.blob),
            durationSec: analyzedAudio.durationSec,
          }
        : undefined;

    onGenerateDirectorClip({
      clipName: clipName.trim() || 'director_cut',
      mode: outputMode,
      fps: targetFps,
      frames: generated,
      audioTrack: attachedAudio,
    });
  };

  const handleBakeTurnaround = () => {
    if (!sourceFrame) return;
    setIsPlaying(false);
    const baseName = sourceFrame.name.replace(/_\d+$/, '') || 'sprite';
    const frames8 = synthesizeTurnaroundFrames(
      sourceFrame.canvas,
      8,
      Math.max(8, stackDepth),
      scaling,
      baseName,
      nextFrameId,
      activePaletteRgb
    );
    onGenerateDirectorClip({
      clipName: `${baseName}_8dir`,
      mode: 'new-clip',
      fps: 10,
      frames: frames8,
    });
  };

  const activePose = schedule[previewIdx % Math.max(1, schedule.length)] ?? null;
  const currentSec = previewIdx / Math.max(1, targetFps);
  const totalSec = schedule.length / Math.max(1, targetFps);
  const vuLevel = Math.round((activePose?.audioRms ?? 0) * 100);
  const stageBgClass =
    stageBackdrop === 'dark'
      ? 'bg-slate-950'
      : stageBackdrop === 'light'
      ? 'bg-slate-200'
      : 'checkerboard';

  return (
    <div className="space-y-4">
      <audio ref={audioElRef} src={rawAudioSamples?.objectUrl} loop preload="auto" className="hidden" />

      {/* Top Broadcast Timecode & Telemetry Strip */}
      <div className="bg-[#111622] border border-slate-800/90 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold text-white flex items-center gap-2">
            <Clapperboard className="w-4 h-4 text-indigo-400 shrink-0" aria-hidden="true" />
            <span>Screenplay &amp; Audio Animation Director</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Direct sprite performances from Fountain scripts, vocal cadence, beat transients, shockwave accents &amp; WebM audio export.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 tabular-nums font-mono-code">
          <span data-testid="director-timecode" className="text-emerald-300">
            {formatTimecode(currentSec)} / {formatTimecode(totalSec)}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>
            f{String((previewIdx % Math.max(1, schedule.length)) + 1).padStart(2, '0')}/{schedule.length}
          </span>
          {analyzedAudio && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>{analyzedAudio.tempoBpm} BPM</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <div className="flex items-center gap-1.5" title="Live frame audio RMS level">
                <span className="text-[10px] text-slate-400">VU</span>
                <div
                  role="meter"
                  aria-label="Audio level meter"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={vuLevel}
                  className="w-16 h-2 rounded-xs bg-slate-900 border border-slate-700 overflow-hidden"
                >
                  <div
                    className={`h-full transition-all ${
                      vuLevel > 78 ? 'bg-amber-400' : 'bg-cyan-400'
                    }`}
                    style={{ width: `${vuLevel}%` }}
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column: Screenplay & Storyboard Beat Inspector + Audio DSP */}
        <div className="lg:col-span-6 space-y-4">
          {/* 1. Screenplay Ingester */}
          <section
            aria-label="Screenplay Ingester"
            className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold tracking-wide text-slate-200 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Screenplay Ingester</span>
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {SCREENPLAY_STARTERS.map((starter) => (
                  <button
                    key={starter.id}
                    type="button"
                    onClick={() => {
                      setScriptText(starter.script);
                      setBeatOverrides({});
                      setSelectedBeatId(null);
                      setPreviewIdx(0);
                    }}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200 transition whitespace-nowrap"
                  >
                    {starter.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleFormatStoryProse}
                  title="Convert casual story text into formatted screenplay cues"
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200 flex items-center gap-1 transition whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>Format Story</span>
                </button>
                <button
                  type="button"
                  onClick={handleAiDirect}
                  disabled={isAiDirecting}
                  title="Auto-direct Fountain beats, SFX cues, Palette Lock, and 3D Stack from a prompt or story"
                  className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-55 text-[11px] font-semibold text-white flex items-center gap-1 transition whitespace-nowrap"
                >
                  {isAiDirecting ? (
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                  ) : (
                    <Wand2 className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>{isAiDirecting ? 'Directing...' : 'AI Direct'}</span>
                </button>
                <input
                  ref={scriptFileRef}
                  type="file"
                  accept=".txt,.fountain,.md,.fdx"
                  className="hidden"
                  aria-label="Upload screenplay file"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleLoadScriptFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => scriptFileRef.current?.click()}
                  className="px-2.5 py-1 rounded bg-emerald-700/85 hover:bg-emerald-600 text-[11px] font-medium text-white flex items-center gap-1 transition whitespace-nowrap"
                >
                  <Upload className="w-3 h-3" aria-hidden="true" />
                  <span>Upload</span>
                </button>
              </div>
            </div>

            {aiDirectNote && (
              <div
                data-testid="ai-direct-note"
                className="text-[11px] text-indigo-300 font-mono-code truncate"
              >
                {aiDirectNote}
              </div>
            )}

            <label className="block">
              <span className="sr-only">Screenplay or story text</span>
              <textarea
                aria-label="Screenplay text"
                rows={5}
                value={scriptText}
                onChange={(e) => {
                  setScriptText(e.target.value);
                  setBeatOverrides({});
                }}
                placeholder="Paste Fountain/FDX script or casual prose (then click Format Story)..."
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs font-mono-code text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
            </label>

            {/* Parsed Beats Storyboard Table */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>
                  Script: <strong className="text-slate-200 font-medium">{parsedScript.title}</strong>
                </span>
                <span className="font-mono-code tabular-nums">
                  {parsedScript.scenesCount} scene{parsedScript.scenesCount === 1 ? '' : 's'} ·{' '}
                  {parsedScript.speakers.length} speaker{parsedScript.speakers.length === 1 ? '' : 's'} ·{' '}
                  {parsedScript.totalDurationSec}s
                </span>
              </div>

              <div
                data-testid="screenplay-beats-list"
                className="max-h-44 overflow-y-auto divide-y divide-slate-800/80 border border-slate-800 rounded-lg bg-slate-950/60"
              >
                {effectiveBeats.length === 0 ? (
                  <div className="p-3 text-xs text-slate-400">
                    Add action lines, dialogue, or [SFX: ...] cues above to generate storyboard beats.
                  </div>
                ) : (
                  effectiveBeats.map((beat, idx) => {
                    const isSelected = activeSelectedBeat?.id === beat.id;
                    return (
                      <div
                        key={beat.id}
                        className={`px-2.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs transition ${
                          isSelected ? 'bg-indigo-950/35' : 'hover:bg-slate-900/70'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBeatId(beat.id);
                            const matchedIdx = schedule.findIndex((p) => p.beatId === beat.id);
                            if (matchedIdx >= 0) seekToFrame(matchedIdx);
                          }}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400 font-mono-code">
                            <span>#{idx + 1}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-cyan-300">{beat.kind}</span>
                            {beat.speaker && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-300">{beat.speaker}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{beat.durationSec.toFixed(1)}s</span>
                          </div>
                          <p className="text-slate-200 truncate text-xs mt-0.5">{beat.text}</p>
                        </button>

                        <select
                          aria-label={`Motion preset for beat ${idx + 1}`}
                          value={beat.motionPreset}
                          onChange={(e) => {
                            setSelectedBeatId(beat.id);
                            setBeatOverrides((prev) => ({
                              ...prev,
                              [beat.id]: {
                                ...prev[beat.id],
                                motionPreset: e.target.value as MotionPresetId,
                              },
                            }));
                          }}
                          className="w-full sm:w-36 shrink-0 rounded bg-slate-900 border border-slate-700 px-2 py-1 text-[11px] text-slate-200 focus:border-indigo-500 focus:outline-none"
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
                      </div>
                    );
                  })
                )}
              </div>

              {/* Selected Beat Director Tuning Bar */}
              {activeSelectedBeat && (
                <div
                  data-testid="beat-director-inspector"
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-800/80 text-[11px]"
                >
                  <label className="block">
                    <span className="text-slate-400">Beat #{activeSelectedBeat.index + 1} Accent FX</span>
                    <select
                      aria-label="Selected beat accent FX"
                      value={activeSelectedBeat.accentFx}
                      onChange={(e) =>
                        setBeatOverrides((prev) => ({
                          ...prev,
                          [activeSelectedBeat.id]: {
                            ...prev[activeSelectedBeat.id],
                            accentFx: e.target.value as BeatAccentFx,
                          },
                        }))
                      }
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="none">None</option>
                      <option value="shockwave">Impact Shockwave</option>
                      <option value="aura">Spark Aura</option>
                      <option value="speech-bubble">Voice Wave</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-slate-400">Beat Energy</span>
                    <select
                      aria-label="Selected beat energy multiplier"
                      value={beatOverrides[activeSelectedBeat.id]?.intensityMultiplier ?? 1}
                      onChange={(e) =>
                        setBeatOverrides((prev) => ({
                          ...prev,
                          [activeSelectedBeat.id]: {
                            ...prev[activeSelectedBeat.id],
                            intensityMultiplier: parseFloat(e.target.value) || 1,
                          },
                        }))
                      }
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
                    >
                      <option value={0.6}>Subtle (0.6×)</option>
                      <option value={1}>Standard (1.0×)</option>
                      <option value={1.35}>Dynamic (1.35×)</option>
                      <option value={1.65}>Extreme (1.65×)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-slate-400">Impact Shake</span>
                    <select
                      aria-label="Selected beat camera shake"
                      value={activeSelectedBeat.cameraShake}
                      onChange={(e) =>
                        setBeatOverrides((prev) => ({
                          ...prev,
                          [activeSelectedBeat.id]: {
                            ...prev[activeSelectedBeat.id],
                            cameraShake: parseFloat(e.target.value) || 0,
                          },
                        }))
                      }
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
                    >
                      <option value={0}>Off (0%)</option>
                      <option value={0.35}>Light (35%)</option>
                      <option value={0.7}>Heavy (70%)</option>
                      <option value={1}>Seismic (100%)</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
          </section>

          {/* 2. Audio Ingester */}
          <section
            aria-label="Audio Ingester"
            className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold tracking-wide text-slate-200 flex items-center gap-1.5">
                <AudioWaveform className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                <span>Audio Ingester</span>
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {DEMO_AUDIO_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleLoadDemoAudio(preset.id)}
                    className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-cyan-200 transition whitespace-nowrap"
                  >
                    {preset.label}
                  </button>
                ))}
                <input
                  ref={audioFileRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  aria-label="Upload audio track"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleLoadAudioFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => audioFileRef.current?.click()}
                  disabled={isDecodingAudio}
                  className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-[11px] font-medium text-white flex items-center gap-1 transition whitespace-nowrap"
                >
                  <Music2 className="w-3 h-3" aria-hidden="true" />
                  <span>{isDecodingAudio ? 'Decoding...' : 'Upload Audio'}</span>
                </button>
              </div>
            </div>

            {analyzedAudio ? (
              <div
                data-testid="audio-analysis-summary"
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-slate-100 truncate">{analyzedAudio.name}</div>
                  <div className="text-[11px] text-slate-400 font-mono-code tabular-nums">
                    {analyzedAudio.durationSec.toFixed(2)}s · {analyzedAudio.tempoBpm} BPM ·{' '}
                    {analyzedAudio.onsetCount} detected beats
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setRawAudioSamples(null);
                  }}
                  aria-label="Remove audio track"
                  className="p-1.5 rounded bg-slate-800 hover:bg-rose-700 text-rose-300 transition shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="px-3 py-2.5 rounded-lg border border-dashed border-slate-700 bg-slate-900/40 text-xs text-slate-400">
                Load a built-in reference track or upload a WAV, MP3, OGG, or voice track for onset &amp; syllable lip-sync.
              </div>
            )}

            {audioError && (
              <p role="alert" className="text-xs text-rose-300">
                {audioError}
              </p>
            )}

            {/* Director Tuning Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="sm:col-span-2">
                <span className="text-[11px] text-slate-400 block mb-1">Driver Source</span>
                <div
                  role="group"
                  aria-label="Animation driver source"
                  className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-[11px]"
                >
                  {(
                    [
                      { id: 'combined', label: 'Script + Audio' },
                      { id: 'script-only', label: 'Screenplay Only' },
                      { id: 'audio-only', label: 'Audio Only' },
                    ] as Array<{ id: SyncMode; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={syncMode === opt.id}
                      onClick={() => setSyncMode(opt.id)}
                      className={`py-1.5 px-2 rounded font-medium transition whitespace-nowrap ${
                        syncMode === opt.id
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="text-[11px] text-slate-400">Source Sprite Frame</span>
                <select
                  aria-label="Director source sprite frame"
                  value={sourceFrameIdx}
                  onChange={(e) => setSourceFrameIdx(parseInt(e.target.value, 10) || 0)}
                  className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                >
                  {frames.map((f, i) => (
                    <option key={f.id} value={i}>
                      #{i + 1} · {f.name} ({f.canvas.width}×{f.canvas.height})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-[11px] text-slate-400">Playback FPS</span>
                <select
                  aria-label="Director playback FPS"
                  value={targetFps}
                  onChange={(e) => setTargetFps(parseInt(e.target.value, 10) || 12)}
                  className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value={8}>8 FPS</option>
                  <option value={12}>12 FPS</option>
                  <option value={16}>16 FPS</option>
                  <option value={24}>24 FPS</option>
                </select>
              </label>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <label htmlFor="director-react-slider">Audio / Motion Energy</label>
                  <span className="font-mono-code tabular-nums text-slate-200">
                    {Math.round(reactivity * 100)}%
                  </span>
                </div>
                <input
                  id="director-react-slider"
                  type="range"
                  min={0.3}
                  max={1.8}
                  step={0.05}
                  value={reactivity}
                  onChange={(e) => setReactivity(parseFloat(e.target.value) || 1)}
                  className="w-full accent-indigo-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <label htmlFor="director-squash-slider">Squash &amp; Stretch</label>
                  <span className="font-mono-code tabular-nums text-slate-200">
                    {Math.round(squashAmount * 100)}%
                  </span>
                </div>
                <input
                  id="director-squash-slider"
                  type="range"
                  min={0}
                  max={1.4}
                  step={0.05}
                  value={squashAmount}
                  onChange={(e) => setSquashAmount(parseFloat(e.target.value) || 0)}
                  className="w-full accent-cyan-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-slate-300">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={flashOnPeak}
                  onChange={(e) => setFlashOnPeak(e.target.checked)}
                  className="rounded bg-slate-800 border-slate-600 text-indigo-500"
                />
                <span>Peak Hit-Flash</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableActingFx}
                  onChange={(e) => setEnableActingFx(e.target.checked)}
                  className="rounded bg-slate-800 border-slate-600 text-indigo-500"
                />
                <span>Shockwave, Aura &amp; Blink FX</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableCameraShake}
                  onChange={(e) => setEnableCameraShake(e.target.checked)}
                  className="rounded bg-slate-800 border-slate-600 text-indigo-500"
                />
                <span>Impact Camera Shake</span>
              </label>
            </div>

            {/* SpriteCook Palette Lock & @asynkimo 3D Sprite Stacking */}
            <div className="pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Palette className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                    <span>Palette Lock</span>
                  </span>
                  <select
                    aria-label="Director palette lock"
                    value={palettePreset}
                    onChange={(e) => setPalettePreset(e.target.value as PalettePresetId)}
                    className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-emerald-500 focus:outline-none"
                  >
                    {PALETTE_PRESETS.map((pal) => (
                      <option key={pal.id} value={pal.id}>
                        {pal.label}
                      </option>
                    ))}
                  </select>
                </label>
                {activePaletteRgb && activePaletteRgb.length > 0 && (
                  <div
                    data-testid="palette-lock-swatches"
                    className="flex flex-wrap gap-1 mt-1.5"
                    aria-label={`${activePaletteRgb.length} locked colors`}
                  >
                    {activePaletteRgb.slice(0, 12).map((rgb, idx) => (
                      <span
                        key={idx}
                        className="w-2.5 h-2.5 rounded-xs border border-slate-700"
                        style={{ backgroundColor: `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})` }}
                      />
                    ))}
                  </div>
                )}
              </div>

              <label className="block">
                <span className="text-[11px] text-slate-400 flex items-center gap-1">
                  <Layers className="w-3 h-3 text-cyan-400" aria-hidden="true" />
                  <span>3D Sprite Stack</span>
                </span>
                <select
                  aria-label="3D sprite stack layers"
                  value={stackDepth}
                  onChange={(e) => setStackDepth(parseInt(e.target.value, 10) || 0)}
                  className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
                >
                  <option value={0}>Off (Flat 2D)</option>
                  <option value={4}>4-Layer Subtle Stack</option>
                  <option value={8}>8-Layer Voxel Stack</option>
                  <option value={12}>12-Layer Deep Stack</option>
                </select>
              </label>
            </div>
          </section>
        </div>

        {/* Right Column: Broadcast Stage, Multi-Track NLE Timeline & Clip Output */}
        <div className="lg:col-span-6 space-y-4">
          <section
            aria-label="Synchronized Director Stage"
            className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 space-y-3"
          >
            {/* Stage Header + Framing Toggles */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-200">Director Stage</span>
                <div className="flex items-center gap-1" role="group" aria-label="Stage backdrop">
                  {(
                    [
                      { id: 'check', label: 'Checkerboard stage', cls: 'checkerboard' },
                      { id: 'dark', label: 'Dark stage', cls: 'bg-slate-950' },
                      { id: 'light', label: 'Light stage', cls: 'bg-slate-200' },
                    ] as Array<{ id: BackdropMode; label: string; cls: string }>
                  ).map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      aria-label={bg.label}
                      aria-pressed={stageBackdrop === bg.id}
                      onClick={() => setStageBackdrop(bg.id)}
                      className={`w-4 h-4 rounded border transition ${bg.cls} ${
                        stageBackdrop === bg.id
                          ? 'border-indigo-400 ring-1 ring-indigo-400'
                          : 'border-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {activePose && (
                <span className="font-mono-code tabular-nums text-[11px] text-slate-400">
                  {activePose.phaseLabel}
                  {activePose.viseme !== 'rest' ? ` · mouth:${activePose.viseme}` : ''}
                  {activePose.eyeBlink ? ' · blink' : ''}
                </span>
              )}
            </div>

            <div
              className={`${stageBgClass} rounded-xl border border-slate-800 h-60 flex items-center justify-center relative overflow-hidden`}
            >
              {sourceFrame ? (
                <canvas
                  ref={stageCanvasRef}
                  data-testid="director-stage-canvas"
                  className={`${scaling === 'pixel' ? 'pixelated' : ''} max-w-full max-h-full`}
                />
              ) : (
                <p className="text-xs text-slate-400 px-4 text-center">
                  Load or create a sprite in Sheet Editor first to animate it from script &amp; audio.
                </p>
              )}
            </div>

            {/* Stage Guide Overlays & Audio Transport Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    seekToFrame(0);
                  }}
                  aria-label="Restart director preview"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                >
                  <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    seekToFrame((previewIdx - 1 + Math.max(1, schedule.length)) % Math.max(1, schedule.length));
                  }}
                  aria-label="Previous director frame"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  disabled={!sourceFrame || schedule.length === 0}
                  className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-xs font-semibold text-white flex items-center gap-1.5 transition whitespace-nowrap"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pause Synced</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Play Synced</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    seekToFrame((previewIdx + 1) % Math.max(1, schedule.length));
                  }}
                  aria-label="Next director frame"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                >
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {rawAudioSamples && (
                  <button
                    type="button"
                    onClick={() => setStageMuted((m) => !m)}
                    aria-label={stageMuted ? 'Unmute stage audio' : 'Mute stage audio'}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 transition"
                  >
                    {stageMuted ? (
                      <VolumeX className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showMotionArc}
                    onChange={(e) => setShowMotionArc(e.target.checked)}
                    className="rounded bg-slate-800 border-slate-600 text-cyan-500"
                  />
                  <span>Motion Arc</span>
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showOnionSkin}
                    onChange={(e) => setShowOnionSkin(e.target.checked)}
                    className="rounded bg-slate-800 border-slate-600 text-indigo-500"
                  />
                  <span>Onion</span>
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showSafeGuides}
                    onChange={(e) => setShowSafeGuides(e.target.checked)}
                    className="rounded bg-slate-800 border-slate-600 text-indigo-500"
                  />
                  <span>Guides</span>
                </label>
              </div>
            </div>

            {/* 4-Lane Multi-Track NLE Timeline & Curve Graph */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Multi-Track Dope Sheet · Curves · Audio (drag to scrub)</span>
                <span className="hidden sm:inline font-mono-code">Space Play · ←/→ Step</span>
              </div>
              <StudioTimelineCanvas
                beats={effectiveBeats}
                totalScriptDurationSec={parsedScript.totalDurationSec}
                analyzedAudio={analyzedAudio}
                schedule={schedule}
                syncMode={syncMode}
                fps={targetFps}
                previewIdx={previewIdx}
                selectedBeatId={activeSelectedBeat?.id ?? null}
                onSeekFrame={(idx) => {
                  setIsPlaying(false);
                  seekToFrame(idx);
                }}
                onSelectBeat={(id) => setSelectedBeatId(id)}
              />
            </div>
          </section>

          {/* Commit to Sprite Sheet Editor */}
          <section
            aria-label="Export Director Clip to Editor"
            className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[11px] text-slate-400">Output Clip Name</span>
                <input
                  type="text"
                  value={clipName}
                  onChange={(e) => setClipName(e.target.value)}
                  className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-emerald-500 focus:outline-none"
                />
              </label>

              <div>
                <span className="text-[11px] text-slate-400 block mb-1">Clip Destination</span>
                <div
                  role="group"
                  aria-label="Director clip destination"
                  className="grid grid-cols-2 gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-[11px]"
                >
                  <button
                    type="button"
                    aria-pressed={outputMode === 'new-clip'}
                    onClick={() => setOutputMode('new-clip')}
                    className={`py-1 px-2 rounded font-medium transition whitespace-nowrap ${
                      outputMode === 'new-clip'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    New Clip
                  </button>
                  <button
                    type="button"
                    aria-pressed={outputMode === 'replace-active'}
                    onClick={() => setOutputMode('replace-active')}
                    className={`py-1 px-2 rounded font-medium transition whitespace-nowrap ${
                      outputMode === 'replace-active'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Replace Active
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={handleCommitToEditor}
                disabled={!sourceFrame || schedule.length === 0}
                className="flex-1 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-xs font-semibold text-white flex items-center justify-center gap-2 transition whitespace-nowrap"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Generate Synced Animation Clip ({schedule.length} Frames
                  {rawAudioSamples && syncMode !== 'script-only' ? ' + Audio' : ''})
                </span>
              </button>
              <button
                type="button"
                onClick={handleBakeTurnaround}
                disabled={!sourceFrame}
                title="Cook an 8-direction pseudo-3D sprite stack turnaround clip into Sheet Editor"
                className="py-2.5 px-3.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-45 text-xs font-medium text-cyan-300 flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Bake 8-Dir Stack</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
