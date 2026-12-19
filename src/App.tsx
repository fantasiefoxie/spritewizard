import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimationPreview } from './components/AnimationPreview';
import { DirectorStudio } from './components/DirectorStudio';
import { FrameStrip, type FrameTransformAction } from './components/FrameStrip';
import { Header } from './components/Header';
import { MotionLabModal } from './components/MotionLabModal';
import { NanoBananaStudio } from './components/NanoBananaStudio';
import { PackedSheetPreview } from './components/PackedSheetPreview';
import { ProjectToolbar } from './components/ProjectToolbar';
import { SidebarControls } from './components/SidebarControls';
import { CliMcpModal } from './components/CliMcpModal';
import { TextToSpriteModal } from './components/TextToSpriteModal';
import { VideoStudio } from './components/VideoStudio';
import { SCREENPLAY_STARTERS } from './utils/screenplayIngester';
import type {
  AnimationClip,
  ClipAudioTrack,
  EditorSettings,
  GridSliceConfig,
  PlayerSettings,
  SavedProject,
  SheetPreviewMode,
  SpriteFrame,
  WorkspaceTab,
} from './types/sprite';
import {
  applyHitFlashCanvas,
  applyOutlineCanvas,
  cloneCanvas,
  createInBetweenTweenCanvas,
  detectIslandsFromSource,
  exportFramesToGifBlob,
  exportFramesToWebmBlob,
  flipCanvasHorizontal,
  flipCanvasVertical,
  processAndPackClips,
  rotateCanvas90CW,
  sliceImageIntoFrameCanvases,
  sliceIslandsIntoFrameCanvases,
} from './utils/canvasPipeline';
import {
  createDemoGridSheetCanvas,
  createDemoIrregularSheetCanvas,
  createDemoRunnerFrames,
  createDemoSlimeFrames,
} from './utils/demoSprites';
import {
  deleteSavedProject,
  deserializeClipsFromStorage,
  loadSavedProjectsList,
  saveProjectSnapshot,
} from './utils/projectStorage';
import { stepAnimationIndex } from './utils/spritePacking';

const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  importMode: 'frames',
  slice: { cols: 4, rows: 1, margin: 0, gutter: 0 },
  islandConfig: { mergeGap: 3, minSize: 6, rowTolerance: 24 },
  removeBg: false,
  autoCorner: true,
  bgColor: '#00ff00',
  bgTolerance: 32,
  floodFill: true,
  autoTrim: true,
  anchor: 'bottom-center',
  scaling: 'pixel',
  cellSizeMode: 'auto',
  customW: 64,
  customH: 64,
  padding: 2,
  layout: 'row',
  packCols: 4,
  packScope: 'all-clips',
  prefix: 'cyber_runner',
  atlasFormat: 'hash',
  showGridOverlay: true,
};

const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  playing: true,
  fps: 8,
  zoom: 3,
  pingPong: false,
  onionSkin: false,
  floorGuide: false,
  backdrop: 'check',
};

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const frameIdRef = useRef(1);
  const clipCounterRef = useRef(2);
  const nextFrameId = useCallback(() => frameIdRef.current++, []);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('studio');
  const [directorScriptText, setDirectorScriptText] = useState<string>(
    SCREENPLAY_STARTERS[0].script
  );
  const [projectId, setProjectId] = useState<string>(() => `proj_${Date.now()}`);
  const [projectName, setProjectName] = useState<string>('Cyber Runner');
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>(() =>
    loadSavedProjectsList()
  );

  const [clips, setClips] = useState<AnimationClip[]>(() => [
    {
      id: 'clip_1',
      name: 'run',
      fps: 8,
      pingPong: false,
      frames: createDemoRunnerFrames(() => frameIdRef.current++),
    },
  ]);
  const [activeClipId, setActiveClipId] = useState<string>('clip_1');
  const [selectedFrameIndex, setSelectedFrameIndex] = useState<number | null>(null);

  const [lastGridSource, setLastGridSource] = useState<
    HTMLImageElement | HTMLCanvasElement | null
  >(null);
  const [sheetPreviewMode, setSheetPreviewMode] = useState<SheetPreviewMode>('packed');
  const [settings, setSettings] = useState<EditorSettings>(DEFAULT_EDITOR_SETTINGS);
  const [player, setPlayer] = useState<PlayerSettings>(DEFAULT_PLAYER_SETTINGS);
  const [animState, setAnimState] = useState<{ index: number; dir: 1 | -1 }>({
    index: 0,
    dir: 1,
  });
  const [isMotionLabOpen, setIsMotionLabOpen] = useState(false);
  const [isTextToSpriteOpen, setIsTextToSpriteOpen] = useState(false);
  const [isCliMcpOpen, setIsCliMcpOpen] = useState(false);
  const [isExportingWebm, setIsExportingWebm] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const clipAudioRef = useRef<HTMLAudioElement | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const activeClip = useMemo(
    () => clips.find((c) => c.id === activeClipId) ?? clips[0],
    [clips, activeClipId]
  );
  const activeFrames = activeClip ? activeClip.frames : [];

  const updateActiveClipFrames = useCallback(
    (updater: (prevFrames: SpriteFrame[]) => SpriteFrame[]) => {
      setClips((prev) =>
        prev.map((c) => (c.id === activeClipId ? { ...c, frames: updater(c.frames) } : c))
      );
    },
    [activeClipId]
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const copyText = useCallback(
    async (text: string, successMsg: string) => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          throw new Error('Clipboard API unavailable');
        }
        showToast(successMsg);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand('copy');
          showToast(successMsg);
        } catch {
          showToast('Copy failed — please copy manually');
        }
        document.body.removeChild(ta);
      }
    },
    [showToast]
  );

  const packed = useMemo(
    () => processAndPackClips(clips, activeClipId, settings, player.fps),
    [clips, activeClipId, settings, player.fps]
  );

  const detectedIslands = useMemo(() => {
    if (!lastGridSource) return [];
    return detectIslandsFromSource(lastGridSource, settings);
  }, [
    lastGridSource,
    settings.islandConfig,
    settings.removeBg,
    settings.autoCorner,
    settings.bgColor,
    settings.bgTolerance,
    settings.floodFill,
  ]);

  useEffect(() => {
    if (packed.activeClipProcessedFrames.length === 0) {
      setAnimState({ index: 0, dir: 1 });
    } else if (animState.index >= packed.activeClipProcessedFrames.length) {
      setAnimState((prev) => ({ ...prev, index: 0 }));
    }
  }, [packed.activeClipProcessedFrames.length, animState.index]);

  // Discrete hold-weighted frame timer (avoids 60Hz RAF wakeups and pauses while Motion Lab is open)
  useEffect(() => {
    if (
      isMotionLabOpen ||
      isTextToSpriteOpen ||
      isCliMcpOpen ||
      !player.playing ||
      packed.activeClipProcessedFrames.length <= 1
    ) {
      return;
    }

    const baseInterval = 1000 / Math.max(1, player.fps);
    const currentHold = packed.activeClipHolds[animState.index] ?? 1;
    const delayMs = Math.max(16, Math.round(baseInterval * currentHold));

    const timerId = window.setTimeout(() => {
      setAnimState((prev) => {
        const { nextIndex, nextDir } = stepAnimationIndex(
          prev.index,
          prev.dir,
          packed.activeClipProcessedFrames.length,
          player.pingPong,
          1
        );
        return { index: nextIndex, dir: nextDir };
      });
    }, delayMs);

    return () => window.clearTimeout(timerId);
  }, [
    activeTab,
    isMotionLabOpen,
    isTextToSpriteOpen,
    player.playing,
    player.fps,
    player.pingPong,
    animState.index,
    packed.activeClipProcessedFrames.length,
    packed.activeClipHolds,
  ]);

  // Keep attached clip audio synchronized with Sheet Editor animation playback
  useEffect(() => {
    const audioEl = clipAudioRef.current;
    if (!audioEl) return;
    const audioUrl = activeClip?.audioTrack?.objectUrl;
    const shouldPlay =
      Boolean(audioUrl) &&
      activeTab === 'studio' &&
      !isMotionLabOpen &&
      !isTextToSpriteOpen &&
      player.playing &&
      !audioMuted;

    if (!shouldPlay) {
      if (!audioEl.paused) audioEl.pause();
      return;
    }

    if (animState.index === 0) {
      audioEl.currentTime = 0;
    }
    audioEl.play().catch(() => {
      // Browser autoplay policy blocked before user gesture
    });
  }, [
    activeClip?.audioTrack?.objectUrl,
    activeTab,
    isMotionLabOpen,
    isTextToSpriteOpen,
    player.playing,
    audioMuted,
    animState.index,
  ]);

  const handleStepFrame = useCallback(
    (direction: 1 | -1) => {
      setAnimState((prev) => {
        const { nextIndex, nextDir } = stepAnimationIndex(
          prev.index,
          prev.dir,
          packed.activeClipProcessedFrames.length,
          player.pingPong,
          direction
        );
        return { index: nextIndex, dir: nextDir };
      });
    },
    [packed.activeClipProcessedFrames.length, player.pingPong]
  );

  const updateSettings = useCallback((patch: Partial<EditorSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const updatePlayer = useCallback(
    (patch: Partial<PlayerSettings>) => {
      setPlayer((prev) => ({ ...prev, ...patch }));
      if (patch.fps !== undefined || patch.pingPong !== undefined) {
        setClips((prev) =>
          prev.map((c) =>
            c.id === activeClipId
              ? {
                  ...c,
                  fps: patch.fps ?? c.fps,
                  pingPong: patch.pingPong ?? c.pingPong,
                }
              : c
          )
        );
      }
    },
    [activeClipId]
  );

  const handleSelectClip = useCallback(
    (clipId: string) => {
      const target = clips.find((c) => c.id === clipId);
      if (!target) return;
      setActiveClipId(clipId);
      setSelectedFrameIndex(null);
      setAnimState({ index: 0, dir: 1 });
      setPlayer((prev) => ({
        ...prev,
        fps: target.fps,
        pingPong: target.pingPong,
      }));
    },
    [clips]
  );

  const handleAddClip = useCallback(() => {
    const newId = `clip_${Date.now()}_${clipCounterRef.current}`;
    const newName = `clip_${clipCounterRef.current++}`;
    setClips((prev) => [
      ...prev,
      { id: newId, name: newName, fps: player.fps, pingPong: false, frames: [] },
    ]);
    setActiveClipId(newId);
    setSelectedFrameIndex(null);
    setAnimState({ index: 0, dir: 1 });
    showToast(`Added clip "${newName}"`);
  }, [player.fps, showToast]);

  const handleRenameClip = useCallback((clipId: string, name: string) => {
    setClips((prev) => prev.map((c) => (c.id === clipId ? { ...c, name } : c)));
  }, []);

  const handleDeleteClip = useCallback(
    (clipId: string) => {
      if (clips.length <= 1) return;
      const remaining = clips.filter((c) => c.id !== clipId);
      setClips(remaining);
      if (activeClipId === clipId && remaining[0]) {
        setActiveClipId(remaining[0].id);
        setSelectedFrameIndex(null);
        setAnimState({ index: 0, dir: 1 });
      }
      showToast('Deleted clip');
    },
    [clips, activeClipId, showToast]
  );

  const sliceSourceAndLoad = useCallback(
    (
      source: HTMLImageElement | HTMLCanvasElement,
      sliceCfg: GridSliceConfig,
      baseName: string,
      enableChroma?: boolean
    ) => {
      const extracted = sliceImageIntoFrameCanvases(source, sliceCfg, baseName, nextFrameId);
      if (extracted.length === 0) {
        showToast('No visible pixels found in sliced cells');
        return;
      }
      setLastGridSource(source);
      setSelectedFrameIndex(null);
      updateActiveClipFrames(() => extracted);
      setAnimState({ index: 0, dir: 1 });
      if (enableChroma !== undefined) {
        setSettings((prev) => ({
          ...prev,
          importMode: 'grid',
          slice: sliceCfg,
          removeBg: enableChroma || prev.removeBg,
          bgColor: enableChroma ? '#00ff00' : prev.bgColor,
          floodFill: enableChroma ? false : prev.floodFill,
          prefix: baseName,
        }));
      }
      showToast(`Sliced ${extracted.length} frames (${sliceCfg.cols}×${sliceCfg.rows})`);
    },
    [nextFrameId, showToast, updateActiveClipFrames]
  );

  const handleFilesSelected = useCallback(
    (fileList: FileList, overrideSlice?: GridSliceConfig, overrideChroma?: boolean) => {
      const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
      if (files.length === 0) {
        showToast('Please select PNG, JPG, or WebP images');
        return;
      }

      const activeMode = overrideSlice ? 'grid' : settings.importMode;
      const sliceCfg = overrideSlice ?? settings.slice;

      if (activeMode === 'grid') {
        const file = files[0];
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          const cleanName = file.name.replace(/\.[^.]+$/, '') || 'sheet';
          sliceSourceAndLoad(img, sliceCfg, cleanName, overrideChroma);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          showToast('Could not decode image file');
        };
        img.src = url;
        return;
      }

      const sorted = [...files].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true })
      );
      let loaded = 0;
      const newFrames: Array<SpriteFrame | null> = new Array(sorted.length).fill(null);

      sorted.forEach((file, i) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          c.getContext('2d')?.drawImage(img, 0, 0);
          newFrames[i] = {
            id: nextFrameId(),
            name: file.name.replace(/\.[^.]+$/, ''),
            canvas: c,
            enabled: true,
            offsetX: 0,
            offsetY: 0,
            hold: 1,
          };
          loaded++;
          if (loaded === sorted.length) {
            const valid = newFrames.filter((x): x is SpriteFrame => x !== null);
            updateActiveClipFrames((prev) => [...prev, ...valid]);
            showToast(`Added ${valid.length} frame${valid.length === 1 ? '' : 's'}`);
          }
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          loaded++;
        };
        img.src = url;
      });
    },
    [settings.importMode, settings.slice, nextFrameId, showToast, sliceSourceAndLoad, updateActiveClipFrames]
  );

  const handleLoadDemoRunner = useCallback(() => {
    updateActiveClipFrames(() => createDemoRunnerFrames(nextFrameId));
    setLastGridSource(null);
    setSheetPreviewMode('packed');
    setSelectedFrameIndex(null);
    setAnimState({ index: 0, dir: 1 });
    setSettings((prev) => ({ ...prev, prefix: 'cyber_runner', removeBg: false }));
    showToast('Loaded 4-frame Cyber Runner demo');
  }, [nextFrameId, showToast, updateActiveClipFrames]);

  const handleLoadDemoSlime = useCallback(() => {
    updateActiveClipFrames(() => createDemoSlimeFrames(nextFrameId));
    setLastGridSource(null);
    setSheetPreviewMode('packed');
    setSelectedFrameIndex(null);
    setAnimState({ index: 0, dir: 1 });
    setSettings((prev) => ({ ...prev, prefix: 'emerald_slime', removeBg: false }));
    showToast('Loaded 4-frame Slime Bounce demo');
  }, [nextFrameId, showToast, updateActiveClipFrames]);

  const handleLoadDemoIrregular = useCallback(() => {
    const irregularCanvas = createDemoIrregularSheetCanvas();
    setLastGridSource(irregularCanvas);
    setSettings((prev) => ({
      ...prev,
      importMode: 'grid',
      prefix: 'irregular_mix',
      removeBg: false,
    }));
    setSheetPreviewMode('source-islands');
    const found = detectIslandsFromSource(irregularCanvas, settings);
    showToast(`Loaded irregular sheet · detected ${found.length} sprite islands`);
  }, [settings, showToast]);

  const handleApplyIslandSlice = useCallback(() => {
    if (!lastGridSource || detectedIslands.length === 0) {
      showToast('No islands detected on source sheet');
      return;
    }
    const baseName = settings.prefix.trim() || 'island';
    const extracted = sliceIslandsIntoFrameCanvases(
      lastGridSource,
      detectedIslands,
      baseName,
      nextFrameId
    );
    if (extracted.length === 0) {
      showToast('No valid pixels inside detected islands');
      return;
    }
    updateActiveClipFrames(() => extracted);
    setSelectedFrameIndex(null);
    setAnimState({ index: 0, dir: 1 });
    setSheetPreviewMode('packed');
    showToast(`Sliced ${extracted.length} irregular sprite islands`);
  }, [lastGridSource, detectedIslands, settings.prefix, nextFrameId, updateActiveClipFrames, showToast]);

  const handleTransformFrame = useCallback(
    (idx: number, action: FrameTransformAction) => {
      const target = activeFrames[idx];
      if (!target) return;

      if (action === 'insert-tween') {
        const nextIdx = (idx + 1) % activeFrames.length;
        const partner = activeFrames[nextIdx];
        if (!partner) return;
        const tweenCanvas = createInBetweenTweenCanvas(
          target.canvas,
          partner.canvas,
          0.5,
          settings.scaling
        );
        const tweenFrame: SpriteFrame = {
          id: nextFrameId(),
          name: `${target.name}_tween`,
          canvas: tweenCanvas,
          enabled: true,
          offsetX: Math.round((target.offsetX + partner.offsetX) / 2),
          offsetY: Math.round((target.offsetY + partner.offsetY) / 2),
          hold: 0.5,
        };
        updateActiveClipFrames((prev) => {
          const copy = [...prev];
          copy.splice(idx + 1, 0, tweenFrame);
          return copy;
        });
        setSelectedFrameIndex(idx + 1);
        showToast(`Inserted 0.5× in-between tween after Frame #${idx + 1}`);
        return;
      }

      let nextCanvas = target.canvas;
      let label = '';
      if (action === 'flip-h') {
        nextCanvas = flipCanvasHorizontal(target.canvas);
        label = 'Flipped horizontally';
      } else if (action === 'flip-v') {
        nextCanvas = flipCanvasVertical(target.canvas);
        label = 'Flipped vertically';
      } else if (action === 'rotate-90') {
        nextCanvas = rotateCanvas90CW(target.canvas);
        label = 'Rotated 90°';
      } else if (action === 'hit-flash') {
        nextCanvas = applyHitFlashCanvas(target.canvas, 0.92);
        label = 'Applied white hit-flash';
      } else if (action === 'outline') {
        nextCanvas = applyOutlineCanvas(target.canvas);
        label = 'Added 1px pixel outline';
      }

      updateActiveClipFrames((prev) =>
        prev.map((f, i) => (i === idx ? { ...f, canvas: nextCanvas } : f))
      );
      showToast(`${label} on Frame #${idx + 1}`);
    },
    [activeFrames, settings.scaling, nextFrameId, updateActiveClipFrames, showToast]
  );

  const handleApplyMotionLabFrames = useCallback(
    (generated: SpriteFrame[], mode: 'replace' | 'append', presetLabel: string) => {
      updateActiveClipFrames((prev) =>
        mode === 'append' ? [...prev, ...generated] : generated
      );
      setIsMotionLabOpen(false);
      setSelectedFrameIndex(null);
      setAnimState({ index: 0, dir: 1 });
      setPlayer((prev) => ({ ...prev, playing: true }));
      showToast(
        `${mode === 'append' ? 'Appended' : 'Generated'} ${generated.length} "${presetLabel}" frames`
      );
    },
    [updateActiveClipFrames, showToast]
  );

  const handleApplyTextToSpriteFrames = useCallback(
    (
      generated: SpriteFrame[],
      mode: 'replace' | 'append',
      spritePrefix: string,
      summaryLabel: string
    ) => {
      updateActiveClipFrames((prev) =>
        mode === 'append' ? [...prev, ...generated] : generated
      );
      if (mode === 'replace') {
        setSettings((prev) => ({ ...prev, prefix: spritePrefix }));
      }
      setIsTextToSpriteOpen(false);
      setSelectedFrameIndex(null);
      setAnimState({ index: 0, dir: 1 });
      setPlayer((prev) => ({ ...prev, playing: true }));
      showToast(
        `${mode === 'append' ? 'Added' : 'Created'} ${generated.length} frame${
          generated.length === 1 ? '' : 's'
        } (${summaryLabel})`
      );
    },
    [updateActiveClipFrames, showToast]
  );

  const handleGenerateDirectorClip = useCallback(
    (options: {
      clipName: string;
      mode: 'new-clip' | 'replace-active';
      fps: number;
      frames: SpriteFrame[];
      audioTrack?: ClipAudioTrack;
    }) => {
      const { clipName, mode, fps, frames: generatedFrames, audioTrack } = options;
      if (mode === 'replace-active') {
        setClips((prev) =>
          prev.map((c) =>
            c.id === activeClipId
              ? { ...c, name: clipName, fps, frames: generatedFrames, audioTrack }
              : c
          )
        );
      } else {
        const newId = `clip_${Date.now()}_${clipCounterRef.current++}`;
        setClips((prev) => [
          ...prev,
          { id: newId, name: clipName, fps, pingPong: false, frames: generatedFrames, audioTrack },
        ]);
        setActiveClipId(newId);
      }
      setActiveTab('studio');
      setSelectedFrameIndex(null);
      setAnimState({ index: 0, dir: 1 });
      setAudioMuted(false);
      setPlayer((prev) => ({ ...prev, fps, pingPong: false, playing: true }));
      showToast(
        `Created "${clipName}" (${generatedFrames.length}f${audioTrack ? ' + synced audio' : ''})`
      );
    },
    [activeClipId, showToast]
  );

  const handleApplyTextToVideoScene = useCallback(
    (options: { newClips: AnimationClip[]; scriptText: string }) => {
      const { newClips, scriptText } = options;
      if (newClips.length > 0) {
        setClips((prev) => {
          const retained = prev.filter((c) => !c.id.startsWith('ttv_'));
          return [...retained, ...newClips];
        });
        setActiveClipId(newClips[0].id);
        setPlayer((prev) => ({
          ...prev,
          fps: newClips[0].fps || prev.fps,
          pingPong: false,
        }));
      }
      if (scriptText.trim()) {
        setDirectorScriptText(scriptText);
      }
    },
    []
  );

  const handleDownloadPng = useCallback(() => {
    if (packed.processedFrames.length === 0) {
      showToast('Add at least one frame before exporting');
      return;
    }
    const safeName = settings.prefix.trim() || 'spritesheet';
    packed.sheetCanvas.toBlob((blob) => {
      if (blob) {
        triggerBlobDownload(blob, `${safeName}.png`);
        showToast(`Downloaded ${safeName}.png`);
      }
    }, 'image/png');
  }, [packed, settings.prefix, showToast]);

  const handleDownloadJson = useCallback(() => {
    if (packed.processedFrames.length === 0) {
      showToast('Add at least one frame before exporting');
      return;
    }
    const safeName = settings.prefix.trim() || 'spritesheet';
    const blob = new Blob([JSON.stringify(packed.atlasData, null, 2)], {
      type: 'application/json',
    });
    triggerBlobDownload(blob, `${safeName}.json`);
    showToast(`Downloaded ${safeName}.json`);
  }, [packed, settings.prefix, showToast]);

  const handleExportGif = useCallback(() => {
    if (packed.activeClipProcessedFrames.length === 0) {
      showToast('Add at least one frame before exporting GIF');
      return;
    }
    try {
      const blob = exportFramesToGifBlob(packed.activeClipProcessedFrames, {
        fps: player.fps,
        zoom: player.zoom,
        pingPong: player.pingPong,
        scaling: settings.scaling,
        backdrop: player.backdrop,
        holds: packed.activeClipHolds,
      });
      const safeName = `${settings.prefix.trim() || 'sprite'}_${activeClip?.name || 'clip'}.gif`;
      triggerBlobDownload(blob, safeName);
      showToast(`Exported ${safeName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'GIF export failed');
    }
  }, [
    packed.activeClipProcessedFrames,
    packed.activeClipHolds,
    player,
    settings.scaling,
    settings.prefix,
    activeClip,
    showToast,
  ]);

  const handleExportWebm = useCallback(async () => {
    if (packed.activeClipProcessedFrames.length === 0) {
      showToast('Add at least one frame before exporting WebM');
      return;
    }
    setIsExportingWebm(true);
    try {
      const blob = await exportFramesToWebmBlob(packed.activeClipProcessedFrames, {
        fps: player.fps,
        zoom: player.zoom,
        pingPong: player.pingPong,
        scaling: settings.scaling,
        backdrop: player.backdrop,
        holds: packed.activeClipHolds,
        audioUrl: activeClip?.audioTrack?.objectUrl,
      });
      const safeName = `${settings.prefix.trim() || 'sprite'}_${activeClip?.name || 'clip'}.webm`;
      triggerBlobDownload(blob, safeName);
      showToast(`Exported ${safeName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'WebM export failed');
    } finally {
      setIsExportingWebm(false);
    }
  }, [
    packed.activeClipProcessedFrames,
    packed.activeClipHolds,
    player,
    settings.scaling,
    settings.prefix,
    activeClip,
    showToast,
  ]);

  const handleSaveProject = useCallback(() => {
    const updated = saveProjectSnapshot({
      id: projectId,
      name: projectName,
      activeClipId,
      settings,
      clips,
    });
    setSavedProjects(updated);
    showToast(`Saved project "${projectName.trim() || 'Untitled Sprite Project'}"`);
  }, [projectId, projectName, activeClipId, settings, clips, showToast]);

  const handleLoadProject = useCallback(
    async (project: SavedProject) => {
      const loadedClips = await deserializeClipsFromStorage(project.clips, nextFrameId);
      if (loadedClips.length === 0) {
        showToast('Saved project has no valid clips');
        return;
      }
      const nextActive =
        loadedClips.find((c) => c.id === project.activeClipId) ?? loadedClips[0];
      setProjectId(project.id);
      setProjectName(project.name);
      setSettings({
        ...DEFAULT_EDITOR_SETTINGS,
        ...project.settings,
        islandConfig: {
          ...DEFAULT_EDITOR_SETTINGS.islandConfig,
          ...project.settings?.islandConfig,
        },
      });
      setClips(loadedClips);
      setActiveClipId(nextActive.id);
      setSelectedFrameIndex(null);
      setLastGridSource(null);
      setSheetPreviewMode('packed');
      setAnimState({ index: 0, dir: 1 });
      setPlayer((prev) => ({
        ...prev,
        fps: nextActive.fps,
        pingPong: nextActive.pingPong,
      }));
      showToast(`Loaded project "${project.name}"`);
    },
    [nextFrameId, showToast]
  );

  const handleDeleteProject = useCallback(
    (id: string) => {
      setSavedProjects(deleteSavedProject(id));
      showToast('Deleted saved project');
    },
    [showToast]
  );

  const handleImportMcpSheet = useCallback(
    (opts: { pngDataUrl: string; cols: number; rows: number; name: string }) => {
      const img = new Image();
      img.onload = () => {
        sliceSourceAndLoad(
          img,
          { cols: opts.cols, rows: opts.rows, margin: 2, gutter: 2 },
          opts.name || 'mcp_sprite'
        );
        setIsCliMcpOpen(false);
        setActiveTab('studio');
      };
      img.onerror = () => showToast('Failed to decode generated MCP PNG');
      img.src = opts.pngDataUrl;
    },
    [sliceSourceAndLoad, showToast]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#0b0e14] text-slate-200">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onDownloadPng={handleDownloadPng}
        onDownloadJson={handleDownloadJson}
        onOpenCliMcp={() => setIsCliMcpOpen(true)}
        hasFrames={packed.processedFrames.length > 0}
      />

      <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-4">
        {activeTab === 'studio' ? (
          <>
            <ProjectToolbar
              projectName={projectName}
              onChangeProjectName={setProjectName}
              onSaveProject={handleSaveProject}
              savedProjects={savedProjects}
              onLoadProject={handleLoadProject}
              onDeleteProject={handleDeleteProject}
              clipCount={clips.length}
              packScope={settings.packScope}
              onChangePackScope={(packScope) => updateSettings({ packScope })}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <SidebarControls
                settings={settings}
                hasGridSource={lastGridSource !== null}
                onUpdateSettings={updateSettings}
                onFilesSelected={(files) => handleFilesSelected(files)}
                onResliceGrid={() => {
                  if (lastGridSource) {
                    sliceSourceAndLoad(
                      lastGridSource,
                      settings.slice,
                      settings.prefix.trim() || 'frame'
                    );
                    setSheetPreviewMode('packed');
                  }
                }}
                onInspectSliceGrid={() => setSheetPreviewMode('source-grid')}
                onDetectIslands={() => {
                  if (lastGridSource) {
                    setSheetPreviewMode('source-islands');
                    showToast(`Detected ${detectedIslands.length} sprite islands`);
                  }
                }}
                onLoadDemoRunner={handleLoadDemoRunner}
                onLoadDemoSlime={handleLoadDemoSlime}
                onLoadDemoIrregular={handleLoadDemoIrregular}
                onOpenTextToSprite={() => setIsTextToSpriteOpen(true)}
              />

              <section
                className="lg:col-span-8 xl:col-span-9 space-y-4"
                aria-label="Workspace previews"
              >
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                  <AnimationPreview
                    processedFrames={packed.activeClipProcessedFrames}
                    activeClipHolds={packed.activeClipHolds}
                    animIndex={animState.index}
                    scaling={settings.scaling}
                    player={player}
                    isExportingWebm={isExportingWebm}
                    audioTrack={activeClip?.audioTrack}
                    audioMuted={audioMuted}
                    onToggleAudioMute={() => setAudioMuted((m) => !m)}
                    onUpdatePlayer={updatePlayer}
                    onStepFrame={handleStepFrame}
                    onExportGif={handleExportGif}
                    onExportWebm={handleExportWebm}
                  />

                  <PackedSheetPreview
                    packed={packed}
                    scaling={settings.scaling}
                    showGridOverlay={settings.showGridOverlay}
                    atlasFormat={settings.atlasFormat}
                    lastGridSource={lastGridSource}
                    sliceConfig={settings.slice}
                    detectedIslands={detectedIslands}
                    previewMode={sheetPreviewMode}
                    prefix={settings.prefix}
                    activeClipName={activeClip?.name || 'clip'}
                    fps={player.fps}
                    padding={settings.padding}
                    pingPong={player.pingPong}
                    onChangePreviewMode={setSheetPreviewMode}
                    onApplyReslice={() => {
                      if (lastGridSource) {
                        sliceSourceAndLoad(
                          lastGridSource,
                          settings.slice,
                          settings.prefix.trim() || 'frame'
                        );
                        setSheetPreviewMode('packed');
                      }
                    }}
                    onApplyIslandSlice={handleApplyIslandSlice}
                    onToggleGridOverlay={(show) => updateSettings({ showGridOverlay: show })}
                    onCopyJson={() =>
                      copyText(
                        JSON.stringify(packed.atlasData, null, 2),
                        'Copied Atlas JSON to clipboard'
                      )
                    }
                    onCopySnippet={(code, targetLabel) =>
                      copyText(code, `Copied ${targetLabel} code snippet`)
                    }
                  />
                </div>

                <FrameStrip
                  clips={clips}
                  activeClipId={activeClipId}
                  clipFps={player.fps}
                  onSelectClip={handleSelectClip}
                  onAddClip={handleAddClip}
                  onRenameClip={handleRenameClip}
                  onDeleteClip={handleDeleteClip}
                  frames={activeFrames}
                  selectedFrameIndex={selectedFrameIndex}
                  onSelectFrame={setSelectedFrameIndex}
                  onNudgeFrame={(idx, dx, dy) => {
                    updateActiveClipFrames((prev) =>
                      prev.map((f, i) =>
                        i === idx
                          ? { ...f, offsetX: f.offsetX + dx, offsetY: f.offsetY + dy }
                          : f
                      )
                    );
                  }}
                  onResetFrameOffset={(idx) => {
                    updateActiveClipFrames((prev) =>
                      prev.map((f, i) => (i === idx ? { ...f, offsetX: 0, offsetY: 0 } : f))
                    );
                  }}
                  onSetFrameHold={(idx, hold) => {
                    updateActiveClipFrames((prev) =>
                      prev.map((f, i) => (i === idx ? { ...f, hold } : f))
                    );
                  }}
                  onTransformFrame={handleTransformFrame}
                  onMoveFrame={(idx, delta) => {
                    const target = idx + delta;
                    if (target < 0 || target >= activeFrames.length) return;
                    updateActiveClipFrames((prev) => {
                      const copy = [...prev];
                      [copy[idx], copy[target]] = [copy[target], copy[idx]];
                      return copy;
                    });
                    if (selectedFrameIndex === idx) setSelectedFrameIndex(target);
                  }}
                  onDuplicateFrame={(idx) => {
                    const src = activeFrames[idx];
                    if (!src) return;
                    const dup: SpriteFrame = {
                      ...src,
                      id: nextFrameId(),
                      name: `${src.name}_copy`,
                      canvas: cloneCanvas(src.canvas),
                    };
                    updateActiveClipFrames((prev) => {
                      const copy = [...prev];
                      copy.splice(idx + 1, 0, dup);
                      return copy;
                    });
                    setSelectedFrameIndex(idx + 1);
                    showToast(`Duplicated frame #${idx + 1}`);
                  }}
                  onToggleFrame={(idx) => {
                    updateActiveClipFrames((prev) =>
                      prev.map((f, i) => (i === idx ? { ...f, enabled: !f.enabled } : f))
                    );
                  }}
                  onDeleteFrame={(idx) => {
                    updateActiveClipFrames((prev) => prev.filter((_, i) => i !== idx));
                    if (selectedFrameIndex === idx) {
                      setSelectedFrameIndex(null);
                    } else if (selectedFrameIndex !== null && selectedFrameIndex > idx) {
                      setSelectedFrameIndex(selectedFrameIndex - 1);
                    }
                  }}
                  onReverseFrames={() => {
                    updateActiveClipFrames((prev) => [...prev].reverse());
                    setSelectedFrameIndex(null);
                    showToast('Reversed frame order');
                  }}
                  onClearFrames={() => {
                    updateActiveClipFrames(() => []);
                    setSelectedFrameIndex(null);
                    setLastGridSource(null);
                    setSheetPreviewMode('packed');
                    showToast('Cleared clip frames');
                  }}
                  onOpenMotionLab={() => setIsMotionLabOpen(true)}
                  onOpenTextToSprite={() => setIsTextToSpriteOpen(true)}
                  onLoadDemoRunner={handleLoadDemoRunner}
                  onLoadDemoSlime={handleLoadDemoSlime}
                />
              </section>
            </div>
          </>
        ) : activeTab === 'director' ? (
          <DirectorStudio
            frames={activeFrames}
            scaling={settings.scaling}
            backdrop={player.backdrop}
            nextFrameId={nextFrameId}
            scriptText={directorScriptText}
            onScriptTextChange={setDirectorScriptText}
            onGenerateDirectorClip={handleGenerateDirectorClip}
          />
        ) : activeTab === 'video' ? (
          <VideoStudio
            clips={clips}
            activeClipId={activeClipId}
            scaling={settings.scaling}
            projectName={projectName}
            sharedScriptText={directorScriptText}
            nextFrameId={nextFrameId}
            onApplyTextToVideoScene={handleApplyTextToVideoScene}
            onToast={showToast}
          />
        ) : (
          <NanoBananaStudio
            onCopyPrompt={(prompt) => copyText(prompt, 'Copied Nano Banana 3 prompt')}
            onSyncGridToEditor={(cols, rows, chromaMode) => {
              setSettings((prev) => ({
                ...prev,
                importMode: 'grid',
                slice: { ...prev.slice, cols, rows },
                removeBg: chromaMode ? true : prev.removeBg,
                bgColor: chromaMode ? '#00ff00' : prev.bgColor,
                floodFill: chromaMode ? false : prev.floodFill,
              }));
              setActiveTab('studio');
              showToast(`Grid slicer set to ${cols}×${rows} — drop your Nano Banana 3 PNG`);
            }}
            onSliceFileInEditor={(files, cols, rows, chromaMode) => {
              handleFilesSelected(files, { cols, rows, margin: 0, gutter: 0 }, chromaMode);
              setActiveTab('studio');
            }}
            onLoadSampleGridSheet={(cols, rows, chromaMode) => {
              const sampleCanvas = createDemoGridSheetCanvas(cols, rows, chromaMode);
              sliceSourceAndLoad(
                sampleCanvas,
                { cols, rows, margin: 0, gutter: 0 },
                `nanobanana_${cols}x${rows}`,
                chromaMode
              );
              setActiveTab('studio');
            }}
          />
        )}
      </main>

      <audio
        ref={clipAudioRef}
        src={activeClip?.audioTrack?.objectUrl}
        loop
        preload="auto"
        className="hidden"
      />

      <MotionLabModal
        isOpen={isMotionLabOpen}
        frames={activeFrames}
        selectedFrameIndex={selectedFrameIndex}
        clipFps={player.fps}
        scaling={settings.scaling}
        backdrop={player.backdrop}
        nextFrameId={nextFrameId}
        onClose={() => setIsMotionLabOpen(false)}
        onApplyFrames={handleApplyMotionLabFrames}
      />

      <TextToSpriteModal
        isOpen={isTextToSpriteOpen}
        hasExistingFrames={activeFrames.length > 0}
        clipFps={player.fps}
        scaling={settings.scaling}
        backdrop={player.backdrop}
        nextFrameId={nextFrameId}
        onClose={() => setIsTextToSpriteOpen(false)}
        onApplySpriteFrames={handleApplyTextToSpriteFrames}
      />

      <CliMcpModal
        isOpen={isCliMcpOpen}
        onClose={() => setIsCliMcpOpen(false)}
        onCopyText={copyText}
        onImportGeneratedSheet={handleImportMcpSheet}
      />

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-medium text-slate-100 shadow-xl"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
