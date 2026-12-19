import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Clapperboard,
  Download,
  Film,
  Loader2,
  Music2,
  Pause,
  Play,
  Plus,
  SkipBack,
  ChevronLeft,
  ChevronRight,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AnimationClip, ScalingMode } from '../types/sprite';
import {
  ACTOR_ENTRANCE_OPTIONS,
  ANIMATION_STYLES,
  getAnimationStyleProfile,
  SHOT_TRANSITION_OPTIONS,
  STAGE_PARTICLE_OPTIONS,
  type ActorEntranceStyle,
  type AnimationStyleId,
  type ShotTransitionType,
  type StageParticleMode,
} from '../utils/animationStyles';
import { decodeAudioBlobToMonoSamples, encodeMonoFloatToWavBlob } from '../utils/audioIngester';
import {
  mixVideoAudioBuffer,
  SFX_OPTIONS,
  synthesizeRetroBgmSamples,
  synthesizeSfxMono,
  type SfxKind,
} from '../utils/videoAudioMixer';
import { materializeTextToVideoClips } from '../utils/canvasPipeline';
import {
  buildTextToVideoPlan,
  TEXT_TO_VIDEO_STARTERS,
} from '../utils/textToVideo';
import { exportMasterVideoBlob, renderMasterVideoFrameToCanvas } from '../utils/videoEncoder';
import {
  buildMasterVideoSchedule,
  CAMERA_PRESET_OPTIONS,
  getVideoResolution,
  importScreenplayIntoVideoShots,
  VIDEO_ASPECT_OPTIONS,
  VIDEO_BACKDROP_OPTIONS,
  type ActiveSpeakerSide,
  type SubtitleStyle,
  type VideoAspectPreset,
  type VideoBackdropPreset,
  type VideoCameraPreset,
  type VideoShotItem,
} from '../utils/videoSequencer';

interface VideoStudioProps {
  clips: AnimationClip[];
  activeClipId: string;
  scaling: ScalingMode;
  projectName: string;
  sharedScriptText: string;
  nextFrameId: () => number;
  onApplyTextToVideoScene: (options: {
    newClips: AnimationClip[];
    scriptText: string;
  }) => void;
  onToast: (msg: string) => void;
}

type InspectorTab = 'shots' | 'stage' | 'audio';

function formatTimecode(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(2).padStart(5, '0')}`;
}

export function VideoStudio({
  clips,
  activeClipId,
  scaling,
  projectName,
  sharedScriptText,
  nextFrameId,
  onApplyTextToVideoScene,
  onToast,
}: VideoStudioProps) {
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const voiceFileRef = useRef<HTMLInputElement | null>(null);
  const bgmFileRef = useRef<HTMLInputElement | null>(null);

  const [shots, setShots] = useState<VideoShotItem[]>(() =>
    importScreenplayIntoVideoShots(
      sharedScriptText,
      clips.map((c) => ({
        id: c.id,
        name: c.name,
        frameCount: c.frames.filter((f) => f.enabled).length,
        fps: c.fps || 10,
      }))
    )
  );
  const [selectedShotId, setSelectedShotId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('shots');

  // Stage & Formatting controls
  const [aspect, setAspect] = useState<VideoAspectPreset>('16:9');
  const [backdrop, setBackdrop] = useState<VideoBackdropPreset>('neon-city');
  const [animationStyle, setAnimationStyle] = useState<AnimationStyleId>('pixar-3d');
  const [particleMode, setParticleMode] = useState<StageParticleMode>('auto');
  const [letterboxBars, setLetterboxBars] = useState(false);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>('rpg');
  const [videoFps, setVideoFps] = useState<24 | 30>(24);
  const [exportFormat, setExportFormat] = useState<'mp4' | 'webm'>('mp4');

  // Multi-track audio state
  const [sfxGain, setSfxGain] = useState(1.0);
  const [voiceGain, setVoiceGain] = useState(1.0);
  const [musicGain, setMusicGain] = useState(0.45);
  const [voiceTrack, setVoiceTrack] = useState<{
    name: string;
    samples: Float32Array;
    sampleRate: number;
  } | null>(null);
  const [musicTrack, setMusicTrack] = useState<{
    name: string;
    samples: Float32Array;
    sampleRate: number;
  } | null>(null);

  // Playback & Render state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [frameIdx, setFrameIdx] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(null);

  // Text-to-Video composer state
  const [promptInput, setPromptInput] = useState(TEXT_TO_VIDEO_STARTERS[0].prompt);
  const [promptAspect, setPromptAspect] = useState<VideoAspectPreset | 'auto'>('auto');
  const [promptStyle, setPromptStyle] = useState<AnimationStyleId | 'auto'>('auto');
  const [promptAutoBgm, setPromptAutoBgm] = useState(true);
  const [promptError, setPromptError] = useState<string | null>(null);
  const [isGeneratingScene, setIsGeneratingScene] = useState(false);

  const clipsMeta = useMemo(
    () =>
      clips.map((c) => ({
        id: c.id,
        name: c.name,
        frameCount: c.frames.filter((f) => f.enabled).length,
        fps: c.fps || 10,
      })),
    [clips]
  );

  const clipsById = useMemo(() => new Map(clips.map((c) => [c.id, c])), [clips]);

  const schedule = useMemo(
    () => buildMasterVideoSchedule(shots, clipsMeta, videoFps, animationStyle),
    [shots, clipsMeta, videoFps, animationStyle]
  );

  const activeStyleProfile = useMemo(
    () => getAnimationStyleProfile(animationStyle),
    [animationStyle]
  );

  const resolution = useMemo(() => getVideoResolution(aspect), [aspect]);

  const selectedShot = useMemo(
    () => shots.find((s) => s.id === selectedShotId) ?? shots[0] ?? null,
    [shots, selectedShotId]
  );

  const currentFrame = schedule.frames[frameIdx % Math.max(1, schedule.frames.length)] ?? null;

  // Mixed WAV object URL for stage preview playback
  const previewAudioUrl = useMemo(() => {
    const dur = Math.max(0.5, schedule.totalDurationSec);
    const hasAnyAudio =
      Boolean(voiceTrack && voiceGain > 0.01) ||
      Boolean(musicTrack && musicGain > 0.01) ||
      (schedule.sfxEvents.length > 0 && sfxGain > 0.01);
    if (!hasAnyAudio) return null;

    const pcm = mixVideoAudioBuffer({
      durationSec: dur,
      sampleRate: 22050,
      sfxEvents: schedule.sfxEvents,
      sfxGain,
      voiceSamples: voiceTrack?.samples ?? null,
      voiceSampleRate: voiceTrack?.sampleRate ?? 22050,
      voiceGain,
      musicSamples: musicTrack?.samples ?? null,
      musicSampleRate: musicTrack?.sampleRate ?? 22050,
      musicGain,
    });
    const wav = encodeMonoFloatToWavBlob(pcm, 22050);
    return URL.createObjectURL(wav);
  }, [
    schedule.totalDurationSec,
    schedule.sfxEvents,
    sfxGain,
    voiceTrack,
    voiceGain,
    musicTrack,
    musicGain,
  ]);

  useEffect(() => {
    return () => {
      if (previewAudioUrl) URL.revokeObjectURL(previewAudioUrl);
    };
  }, [previewAudioUrl]);

  useEffect(() => {
    if (frameIdx >= schedule.frames.length) {
      setFrameIdx(0);
    }
  }, [schedule.frames.length, frameIdx]);

  // Render active master frame onto Video Monitor canvas (scaled crisp preview size matching aspect)
  useEffect(() => {
    const canvas = stageCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Render preview at half-HD (e.g. 640x360, 360x640, 480x480) for buttery interactive playback
    const previewW = aspect === '16:9' ? 640 : aspect === '9:16' ? 360 : 480;
    const previewH = aspect === '16:9' ? 360 : aspect === '9:16' ? 640 : 480;
    canvas.width = previewW;
    canvas.height = previewH;

    if (!currentFrame) {
      ctx.fillStyle = '#090d14';
      ctx.fillRect(0, 0, previewW, previewH);
      return;
    }

    renderMasterVideoFrameToCanvas(ctx, previewW, previewH, currentFrame, clipsById, {
      backdrop,
      scaling,
      showSubtitles,
      subtitleStyle,
      animationStyle,
      particleMode,
      letterboxBars,
    });
  }, [
    currentFrame,
    clipsById,
    aspect,
    backdrop,
    scaling,
    showSubtitles,
    subtitleStyle,
    animationStyle,
    particleMode,
    letterboxBars,
  ]);

  // Playback timer synced with mixed preview audio
  useEffect(() => {
    if (!isPlaying || schedule.frames.length <= 1) return;

    const audioEl = audioElRef.current;
    if (audioEl && previewAudioUrl) {
      audioEl.muted = isMuted;
      audioEl.currentTime =
        (frameIdx / Math.max(1, videoFps)) % Math.max(0.1, schedule.totalDurationSec);
      audioEl.play().catch(() => {});
    }

    const intervalMs = Math.max(24, Math.round(1000 / videoFps));
    const timer = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % schedule.frames.length);
    }, intervalMs);

    return () => {
      window.clearInterval(timer);
      if (audioEl && !audioEl.paused) {
        audioEl.pause();
      }
    };
  }, [isPlaying, schedule.frames.length, schedule.totalDurationSec, videoFps, previewAudioUrl, isMuted]);

  useEffect(() => {
    if (audioElRef.current) audioElRef.current.muted = isMuted;
  }, [isMuted]);

  const handleImportFromScript = useCallback(() => {
    setIsPlaying(false);
    const imported = importScreenplayIntoVideoShots(sharedScriptText, clipsMeta);
    setShots(imported);
    setSelectedShotId(imported[0]?.id ?? null);
    setFrameIdx(0);
    onToast(`Loaded ${imported.length} storyboard cuts from screenplay`);
  }, [sharedScriptText, clipsMeta, onToast]);

  const handleGenerateFromText = useCallback(
    async (overridePrompt?: string) => {
      const targetPrompt = (overridePrompt ?? promptInput).trim();
      if (!targetPrompt) {
        setPromptError('Enter a scene prompt describing characters and actions.');
        return;
      }
      setPromptError(null);
      setIsPlaying(false);
      setIsGeneratingScene(true);

      try {
        const plan = buildTextToVideoPlan({
          prompt: targetPrompt,
          aspect: promptAspect,
          animationStyle: promptStyle,
          enableBgm: promptAutoBgm,
        });

        const { clips: materializedClips, clipIdMap } = await materializeTextToVideoClips(
          plan,
          scaling,
          nextFrameId
        );

        const mappedShots: VideoShotItem[] = plan.shots.map((shot) => ({
          ...shot,
          clipId: clipIdMap.get(shot.clipId) ?? materializedClips[0]?.id ?? shot.clipId,
          coActorClipId: shot.coActorClipId
            ? clipIdMap.get(shot.coActorClipId) ?? shot.coActorClipId
            : undefined,
        }));

        onApplyTextToVideoScene({
          newClips: materializedClips,
          scriptText: plan.fountainScript,
        });

        setAspect(plan.aspect);
        setBackdrop(plan.backdrop);
        setAnimationStyle(plan.animationStyle);
        setParticleMode(plan.particleMode);
        setLetterboxBars(plan.letterboxBars);
        setSubtitleStyle(plan.subtitleStyle);
        setShowSubtitles(true);
        setShots(mappedShots);
        setSelectedShotId(mappedShots[0]?.id ?? null);
        setFrameIdx(0);

        if (promptAutoBgm) {
          setMusicTrack({
            name: 'auto_scene_bgm',
            samples: synthesizeRetroBgmSamples(4.0, 22050),
            sampleRate: 22050,
          });
        } else {
          setMusicTrack(null);
        }

        setIsPlaying(true);
        onToast(
          `Generated "${plan.title}" (${plan.actors.length} actor${
            plan.actors.length === 1 ? '' : 's'
          }, ${mappedShots.length} shots)`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Text-to-video generation failed';
        setPromptError(msg);
        onToast(msg);
      } finally {
        setIsGeneratingScene(false);
      }
    },
    [
      promptInput,
      promptAspect,
      promptStyle,
      promptAutoBgm,
      scaling,
      nextFrameId,
      onApplyTextToVideoScene,
      onToast,
    ]
  );

  const handleAddShot = useCallback(() => {
    const fallbackClip = clips.find((c) => c.id === activeClipId) ?? clips[0];
    if (!fallbackClip) return;
    const newShot: VideoShotItem = {
      id: `vshot_${Date.now()}`,
      label: `Shot · ${fallbackClip.name}`,
      clipId: fallbackClip.id,
      activeSpeaker: 'both',
      repeatCount: 2,
      cameraPreset: 'push-in',
      parallaxSpeed: 1,
      sfxCue: 'none',
      transition: 'crossfade',
      entrance: 'on-mark',
    };
    setShots((prev) => [...prev, newShot]);
    setSelectedShotId(newShot.id);
  }, [clips, activeClipId]);

  const updateShot = (id: string, patch: Partial<VideoShotItem>) => {
    setShots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const moveShot = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= shots.length) return;
    setShots((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const deleteShot = (id: string) => {
    setShots((prev) => (prev.length > 1 ? prev.filter((s) => s.id !== id) : prev));
  };

  const handleLoadAudioTrack = async (file: File, target: 'voice' | 'music') => {
    try {
      const decoded = await decodeAudioBlobToMonoSamples(file);
      const entry = {
        name: file.name.replace(/\.[^.]+$/, '') || target,
        samples: decoded.samples,
        sampleRate: decoded.sampleRate,
      };
      if (target === 'voice') setVoiceTrack(entry);
      else setMusicTrack(entry);
      onToast(`Loaded ${target} track: ${entry.name}`);
    } catch {
      onToast('Could not decode audio file — try WAV, MP3, or OGG');
    }
  };

  const handlePreviewSfx = (kind: SfxKind) => {
    if (kind === 'none') return;
    const pcm = synthesizeSfxMono(kind, 22050);
    const wav = encodeMonoFloatToWavBlob(pcm, 22050);
    const url = URL.createObjectURL(wav);
    const a = new Audio(url);
    a.volume = Math.min(1, sfxGain);
    a.onended = () => URL.revokeObjectURL(url);
    a.play().catch(() => URL.revokeObjectURL(url));
  };

  const handleExportVideo = async () => {
    if (schedule.frames.length === 0 || isExporting) return;
    setIsPlaying(false);
    setIsExporting(true);
    setExportProgress({ done: 0, total: schedule.frames.length });

    try {
      const sampleRate = 44100;
      const mixedPcm = mixVideoAudioBuffer({
        durationSec: Math.max(0.5, schedule.totalDurationSec),
        sampleRate,
        sfxEvents: schedule.sfxEvents,
        sfxGain,
        voiceSamples: voiceTrack?.samples ?? null,
        voiceSampleRate: voiceTrack?.sampleRate ?? sampleRate,
        voiceGain,
        musicSamples: musicTrack?.samples ?? null,
        musicSampleRate: musicTrack?.sampleRate ?? sampleRate,
        musicGain,
      });

      const result = await exportMasterVideoBlob({
        masterFrames: schedule.frames,
        clipsById,
        width: resolution.width,
        height: resolution.height,
        fps: videoFps,
        formatPref: exportFormat,
        renderOptions: {
          backdrop,
          scaling,
          showSubtitles,
          subtitleStyle,
          animationStyle,
          particleMode,
          letterboxBars,
        },
        mixedAudioPcm: mixedPcm,
        sampleRate,
        onProgress: (done, total) => setExportProgress({ done, total }),
      });

      const safeName = (projectName.trim() || 'sprite_video').toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}_${aspect.replace(':', 'x')}.${result.ext}`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);

      onToast(`Exported ${result.ext.toUpperCase()} via ${result.engineLabel}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Video export failed');
    } finally {
      setIsExporting(false);
      setExportProgress(null);
    }
  };

  const progressPct = exportProgress
    ? Math.round((exportProgress.done / Math.max(1, exportProgress.total)) * 100)
    : 0;

  return (
    <div className="space-y-4">
      {previewAudioUrl && (
        <audio ref={audioElRef} src={previewAudioUrl} loop preload="auto" className="hidden" />
      )}

      {/* Clean Studio Header Bar */}
      <div className="bg-[#111622] border border-slate-800/90 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold text-white flex items-center gap-2">
            <Film className="w-4 h-4 text-cyan-400 shrink-0" aria-hidden="true" />
            <span>Cutscene &amp; Video Studio</span>
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Sequence multi-actor shots, parallax scenes, camera moves, subtitles, auto-SFX &amp; frame-accurate MP4/WebM export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300 font-mono-code tabular-nums">
          <span data-testid="video-timecode" className="text-emerald-300">
            {formatTimecode(currentFrame?.timeSec ?? 0)} / {formatTimecode(schedule.totalDurationSec)}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>
            {resolution.width}×{resolution.height}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>
            {shots.length} shot{shots.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {/* Text-to-Video Direct Generator */}
      <section
        aria-label="Text to Video Generator"
        className="bg-[#111622] border border-slate-800/90 rounded-xl p-3.5 sm:p-4 space-y-2.5"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleGenerateFromText();
          }}
          className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5"
        >
          <div className="flex-1 min-w-0">
            <input
              type="text"
              aria-label="Text to video prompt"
              value={promptInput}
              onChange={(e) => {
                setPromptInput(e.target.value);
                if (promptError) setPromptError(null);
              }}
              placeholder="Describe actors, motion, mood & stage (e.g. Cyber ninja dodges drone lasers and celebrates)"
              className="w-full rounded-lg bg-slate-950 border border-slate-700/90 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <select
              aria-label="Text to video aspect"
              value={promptAspect}
              onChange={(e) => setPromptAspect(e.target.value as VideoAspectPreset | 'auto')}
              className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="auto">Aspect: Auto</option>
              <option value="16:9">16:9 HD</option>
              <option value="9:16">9:16 Shorts</option>
              <option value="1:1">1:1 Square</option>
            </select>

            <select
              aria-label="Text to video style"
              value={promptStyle}
              onChange={(e) => setPromptStyle(e.target.value as AnimationStyleId | 'auto')}
              className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="auto">Style: Auto</option>
              {ANIMATION_STYLES.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.label}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={isGeneratingScene}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              {isGeneratingScene ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Clapperboard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Generate Video</span>
                </>
              )}
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400 mr-1">Starters:</span>
            {TEXT_TO_VIDEO_STARTERS.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setPromptInput(st.prompt);
                  handleGenerateFromText(st.prompt);
                }}
                className="px-2.5 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 border border-slate-700/80 text-slate-200 transition whitespace-nowrap shrink-0"
              >
                {st.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={promptAutoBgm}
              onChange={(e) => setPromptAutoBgm(e.target.checked)}
              className="rounded bg-slate-800 border-slate-600 text-indigo-500"
            />
            <span>Auto BGM + SFX</span>
          </label>
        </div>

        {promptError && (
          <div
            role="alert"
            className="text-xs text-red-300 bg-red-950/40 border border-red-800/60 rounded-lg px-3 py-1.5"
          >
            {promptError}
          </div>
        )}
      </section>

      {/* Main 2-Column Clutter-Free Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Video Monitor, Sequence Track & Offline Export */}
        <div className="lg:col-span-7 space-y-4">
          <section
            aria-label="Master Video Monitor"
            className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">
                {currentFrame ? currentFrame.shotLabel : 'Master Stage'}
              </span>
              <span className="text-[11px] font-mono-code tabular-nums text-slate-400">
                {aspect} · {videoFps} FPS · {activeStyleProfile.label}
              </span>
            </div>

            <div className="rounded-xl bg-[#070a11] border border-slate-800 h-[210px] sm:h-[340px] flex items-center justify-center p-2 overflow-hidden">
              <canvas
                ref={stageCanvasRef}
                data-testid="video-monitor-canvas"
                className="max-w-full max-h-full rounded shadow-lg"
              />
            </div>

            {/* Transport Row */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIdx(0);
                  }}
                  aria-label="Restart video"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                >
                  <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIdx(
                      (p) => (p - 1 + Math.max(1, schedule.frames.length)) % Math.max(1, schedule.frames.length)
                    );
                  }}
                  aria-label="Previous video frame"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                >
                  <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  disabled={schedule.frames.length === 0}
                  className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-xs font-semibold text-white flex items-center gap-1.5 transition whitespace-nowrap"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pause Cutscene</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Play Cutscene</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setFrameIdx((p) => (p + 1) % Math.max(1, schedule.frames.length));
                  }}
                  aria-label="Next video frame"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
                >
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-label={isMuted ? 'Unmute video audio' : 'Mute video audio'}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 transition"
                >
                  {isMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>

              <span className="text-[11px] font-mono-code tabular-nums text-slate-400">
                Frame {schedule.frames.length === 0 ? 0 : (frameIdx % schedule.frames.length) + 1} /{' '}
                {schedule.frames.length}
              </span>
            </div>

            {/* Proportional Sequence Shot Strip */}
            <div className="space-y-1">
              <div
                data-testid="master-sequence-strip"
                className="flex items-stretch gap-1 h-9 rounded-lg bg-slate-950 border border-slate-800 p-1 overflow-hidden"
              >
                {schedule.shotRanges.map((sr) => {
                  const pct = (sr.frameCount / Math.max(1, schedule.frames.length)) * 100;
                  const isActiveShot = currentFrame?.shotId === sr.shotId;
                  return (
                    <button
                      key={sr.shotId}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setSelectedShotId(sr.shotId);
                        setFrameIdx(sr.startFrame);
                      }}
                      style={{ width: `${Math.max(8, pct)}%` }}
                      title={sr.label}
                      className={`px-2 rounded text-[11px] font-medium truncate text-left transition ${
                        isActiveShot
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
                      }`}
                    >
                      {sr.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Deterministic MP4 / WebM Render Bar */}
          <section
            aria-label="Master Video Export"
            className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 flex flex-wrap items-end justify-between gap-3"
          >
            <div className="flex flex-wrap items-center gap-3">
              <label className="block">
                <span className="text-[11px] text-slate-400">Container</span>
                <select
                  aria-label="Export video format"
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as 'mp4' | 'webm')}
                  className="mt-1 block rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value="mp4">MP4 (H.264 + AAC)</option>
                  <option value="webm">WebM (VP9 + Opus)</option>
                </select>
              </label>

              <label className="block">
                <span className="text-[11px] text-slate-400">Frame Rate</span>
                <select
                  aria-label="Export video FPS"
                  value={videoFps}
                  onChange={(e) => setVideoFps((parseInt(e.target.value, 10) === 30 ? 30 : 24))}
                  className="mt-1 block rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value={24}>24 FPS</option>
                  <option value={30}>30 FPS</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              onClick={handleExportVideo}
              disabled={isExporting || schedule.frames.length === 0}
              className="flex-1 sm:flex-initial min-w-[210px] py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center justify-center gap-2 transition whitespace-nowrap"
            >
              {isExporting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Rendering {progressPct}%...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Export Master {exportFormat.toUpperCase()}</span>
                </>
              )}
            </button>
          </section>
        </div>

        {/* Right: Tabbed Studio Inspector (Shots | Stage & Text | Audio Mix) */}
        <div className="lg:col-span-5 bg-[#111622] border border-slate-800/90 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleImportFromScript}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Clapperboard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Import Script Cuts</span>
            </button>
            <button
              type="button"
              onClick={handleAddShot}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Add Shot</span>
            </button>
          </div>

          {/* 3-Tab Sub-Navigation (Prevents panel clutter) */}
          <div
            role="tablist"
            aria-label="Video studio panels"
            className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800 text-xs"
          >
            {(
              [
                { id: 'shots', label: 'Shots' },
                { id: 'stage', label: 'Stage & Text' },
                { id: 'audio', label: 'Audio Mix' },
              ] as Array<{ id: InspectorTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={inspectorTab === tab.id}
                onClick={() => setInspectorTab(tab.id)}
                className={`py-1.5 px-2 rounded-md font-medium transition whitespace-nowrap ${
                  inspectorTab === tab.id
                    ? 'bg-slate-800 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {inspectorTab === 'shots' && (
            <div data-testid="video-shots-panel" className="space-y-3">
              <div className="max-h-44 overflow-y-auto divide-y divide-slate-800/80 border border-slate-800 rounded-lg bg-slate-950/60">
                {shots.map((shot, idx) => {
                  const isSel = selectedShot?.id === shot.id;
                  return (
                    <div
                      key={shot.id}
                      className={`px-2.5 py-2 flex items-center justify-between gap-2 text-xs ${
                        isSel ? 'bg-indigo-950/40' : 'hover:bg-slate-900/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedShotId(shot.id);
                          const range = schedule.shotRanges.find((r) => r.shotId === shot.id);
                          if (range) setFrameIdx(range.startFrame);
                        }}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="font-medium text-slate-100 truncate">
                          #{idx + 1} · {shot.label}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono-code">
                          {shot.cameraPreset} · {shot.repeatCount}× loop
                          {shot.sfxCue !== 'none' ? ` · ${shot.sfxCue}` : ''}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveShot(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move shot ${idx + 1} up`}
                          className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-300"
                        >
                          <ArrowUp className="w-3 h-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveShot(idx, 1)}
                          disabled={idx === shots.length - 1}
                          aria-label={`Move shot ${idx + 1} down`}
                          className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-300"
                        >
                          <ArrowDown className="w-3 h-3" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteShot(shot.id)}
                          disabled={shots.length <= 1}
                          aria-label={`Delete shot ${idx + 1}`}
                          className="p-1 rounded bg-slate-800 hover:bg-rose-700 disabled:opacity-35 text-rose-300"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {selectedShot && (
                <div className="pt-2 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <label className="block">
                    <span className="text-[11px] text-slate-400">Lead Actor (Left)</span>
                    <select
                      aria-label="Shot lead actor clip"
                      value={selectedShot.clipId}
                      onChange={(e) => updateShot(selectedShot.id, { clipId: e.target.value })}
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                    >
                      {clips.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.frames.filter((f) => f.enabled).length}f)
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400">Co-Actor (Right)</span>
                    <select
                      aria-label="Shot co-actor clip"
                      value={selectedShot.coActorClipId ?? ''}
                      onChange={(e) =>
                        updateShot(selectedShot.id, {
                          coActorClipId: e.target.value || undefined,
                        })
                      }
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                    >
                      <option value="">Solo Lead Only</option>
                      {clips.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400">Camera Move</span>
                    <select
                      aria-label="Shot camera preset"
                      value={selectedShot.cameraPreset}
                      onChange={(e) =>
                        updateShot(selectedShot.id, {
                          cameraPreset: e.target.value as VideoCameraPreset,
                        })
                      }
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                    >
                      {CAMERA_PRESET_OPTIONS.map((cam) => (
                        <option key={cam.id} value={cam.id}>
                          {cam.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400">Auto-SFX Foley</span>
                    <select
                      aria-label="Shot auto SFX cue"
                      value={selectedShot.sfxCue}
                      onChange={(e) =>
                        updateShot(selectedShot.id, { sfxCue: e.target.value as SfxKind })
                      }
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                    >
                      {SFX_OPTIONS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400">Speaker Spotlight</span>
                    <select
                      aria-label="Shot active speaker"
                      value={selectedShot.activeSpeaker}
                      onChange={(e) =>
                        updateShot(selectedShot.id, {
                          activeSpeaker: e.target.value as ActiveSpeakerSide,
                        })
                      }
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                    >
                      <option value="both">Both Active</option>
                      <option value="left">Left Actor Speaking</option>
                      <option value="right">Right Actor Speaking</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400">Clip Loops</span>
                    <select
                      aria-label="Shot loop count"
                      value={selectedShot.repeatCount}
                      onChange={(e) =>
                        updateShot(selectedShot.id, {
                          repeatCount: parseInt(e.target.value, 10) || 1,
                        })
                      }
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs font-mono-code text-white"
                    >
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                          {n}× loop
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400">Shot Transition</span>
                    <select
                      aria-label="Shot transition type"
                      value={selectedShot.transition ?? 'cut'}
                      onChange={(e) =>
                        updateShot(selectedShot.id, {
                          transition: e.target.value as ShotTransitionType,
                        })
                      }
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                    >
                      {SHOT_TRANSITION_OPTIONS.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400">Actor Entrance</span>
                    <select
                      aria-label="Shot actor entrance"
                      value={selectedShot.entrance ?? 'on-mark'}
                      onChange={(e) =>
                        updateShot(selectedShot.id, {
                          entrance: e.target.value as ActorEntranceStyle,
                        })
                      }
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                    >
                      {ACTOR_ENTRANCE_OPTIONS.map((ent) => (
                        <option key={ent.id} value={ent.id}>
                          {ent.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400">Subtitle Name</span>
                    <input
                      type="text"
                      aria-label="Shot subtitle speaker"
                      value={selectedShot.subtitleSpeaker ?? ''}
                      placeholder="e.g. HERO"
                      onChange={(e) =>
                        updateShot(selectedShot.id, {
                          subtitleSpeaker: e.target.value || undefined,
                        })
                      }
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] text-slate-400">Subtitle Line</span>
                    <input
                      type="text"
                      aria-label="Shot subtitle line"
                      value={selectedShot.subtitleText ?? ''}
                      placeholder="Optional caption text..."
                      onChange={(e) =>
                        updateShot(selectedShot.id, {
                          subtitleText: e.target.value || undefined,
                        })
                      }
                      className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {inspectorTab === 'stage' && (
            <div data-testid="video-stage-panel" className="space-y-3 text-xs">
              <label className="block">
                <span className="text-[11px] text-slate-400">Studio Animation Style</span>
                <select
                  aria-label="Studio animation style"
                  value={animationStyle}
                  onChange={(e) => setAnimationStyle(e.target.value as AnimationStyleId)}
                  className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-white"
                >
                  {ANIMATION_STYLES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
                <span className="block mt-1 text-[11px] text-slate-400">
                  {activeStyleProfile.tagline}
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] text-slate-400">Aspect Ratio</span>
                  <select
                    aria-label="Video aspect ratio"
                    value={aspect}
                    onChange={(e) => setAspect(e.target.value as VideoAspectPreset)}
                    className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-white"
                  >
                    {VIDEO_ASPECT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] text-slate-400">Atmosphere &amp; Particles</span>
                  <select
                    aria-label="Stage particle effect"
                    value={particleMode}
                    onChange={(e) => setParticleMode(e.target.value as StageParticleMode)}
                    className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-white"
                  >
                    {STAGE_PARTICLE_OPTIONS.map((pt) => (
                      <option key={pt.id} value={pt.id}>
                        {pt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="text-[11px] text-slate-400">Parallax Scene Backdrop</span>
                <select
                  aria-label="Video scene backdrop"
                  value={backdrop}
                  onChange={(e) => setBackdrop(e.target.value as VideoBackdropPreset)}
                  className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-white"
                >
                  {VIDEO_BACKDROP_OPTIONS.map((bg) => (
                    <option key={bg.id} value={bg.id}>
                      {bg.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={showSubtitles}
                    onChange={(e) => setShowSubtitles(e.target.checked)}
                    className="rounded bg-slate-800 border-slate-600 text-indigo-500"
                  />
                  <span>Burned-In Subtitles</span>
                </label>

                <select
                  aria-label="Subtitle visual style"
                  value={subtitleStyle}
                  disabled={!showSubtitles}
                  onChange={(e) => setSubtitleStyle(e.target.value as SubtitleStyle)}
                  className="rounded bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white disabled:opacity-45"
                >
                  <option value="rpg">RPG Dialogue Box</option>
                  <option value="cinema">Cinema Lower-Third</option>
                </select>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-slate-200 pt-0.5">
                <input
                  type="checkbox"
                  checked={letterboxBars}
                  onChange={(e) => setLetterboxBars(e.target.checked)}
                  className="rounded bg-slate-800 border-slate-600 text-indigo-500"
                />
                <span>Anamorphic 2.39:1 Cinema Bars</span>
              </label>
            </div>
          )}

          {inspectorTab === 'audio' && (
            <div data-testid="video-audio-panel" className="space-y-4 text-xs">
              {/* Auto-SFX Foley Track */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-slate-200 font-medium">
                    Auto-SFX Foley ({schedule.sfxEvents.length} cues)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handlePreviewSfx(
                          selectedShot?.sfxCue && selectedShot.sfxCue !== 'none'
                            ? selectedShot.sfxCue
                            : 'impact'
                        )
                      }
                      className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-amber-300"
                    >
                      Test SFX
                    </button>
                    <span className="font-mono-code tabular-nums text-slate-400">
                      {Math.round(sfxGain * 100)}%
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Auto SFX volume"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={sfxGain}
                  onChange={(e) => setSfxGain(parseFloat(e.target.value) || 0)}
                  className="w-full accent-amber-500"
                />
              </div>

              {/* Voice / Dialogue Track */}
              <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-200 font-medium truncate">
                    Voice Track{voiceTrack ? ` · ${voiceTrack.name}` : ''}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      ref={voiceFileRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      aria-label="Upload voice track"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleLoadAudioTrack(f, 'voice');
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => voiceFileRef.current?.click()}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 flex items-center gap-1"
                    >
                      <Upload className="w-3 h-3" aria-hidden="true" />
                      <span>Upload</span>
                    </button>
                    {voiceTrack && (
                      <button
                        type="button"
                        onClick={() => setVoiceTrack(null)}
                        aria-label="Clear voice track"
                        className="p-1 rounded bg-slate-800 hover:bg-rose-700 text-rose-300"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Voice track volume"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={voiceGain}
                  onChange={(e) => setVoiceGain(parseFloat(e.target.value) || 0)}
                  className="w-full accent-emerald-500"
                />
              </div>

              {/* Background Music Track */}
              <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-200 font-medium truncate">
                    Music Loop{musicTrack ? ` · ${musicTrack.name}` : ''}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setMusicTrack({
                          name: 'synthwave_loop',
                          samples: synthesizeRetroBgmSamples(4.0, 22050),
                          sampleRate: 22050,
                        })
                      }
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-cyan-300 flex items-center gap-1"
                    >
                      <Music2 className="w-3 h-3" aria-hidden="true" />
                      <span>Synth Loop</span>
                    </button>
                    <input
                      ref={bgmFileRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      aria-label="Upload background music"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleLoadAudioTrack(f, 'music');
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => bgmFileRef.current?.click()}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 flex items-center gap-1"
                    >
                      <Upload className="w-3 h-3" aria-hidden="true" />
                      <span>Upload</span>
                    </button>
                    {musicTrack && (
                      <button
                        type="button"
                        onClick={() => setMusicTrack(null)}
                        aria-label="Clear music track"
                        className="p-1 rounded bg-slate-800 hover:bg-rose-700 text-rose-300"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Music track volume"
                  min={0}
                  max={1.2}
                  step={0.05}
                  value={musicGain}
                  onChange={(e) => setMusicGain(parseFloat(e.target.value) || 0)}
                  className="w-full accent-cyan-500"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
