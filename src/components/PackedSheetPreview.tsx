import { useEffect, useMemo, useRef, useState } from 'react';
import { Code2, Copy, FileCode2, LayoutGrid } from 'lucide-react';
import type {
  AtlasFormat,
  AtlasRect,
  DetectedIsland,
  GridSliceConfig,
  ScalingMode,
  SheetPreviewMode,
  SnippetTarget,
} from '../types/sprite';
import type { PackedSheetResult } from '../utils/canvasPipeline';
import { generateEngineSnippet } from '../utils/codeSnippets';
import { computeGridSliceRects } from '../utils/spritePacking';

interface PackedSheetPreviewProps {
  packed: PackedSheetResult;
  scaling: ScalingMode;
  showGridOverlay: boolean;
  atlasFormat: AtlasFormat;
  lastGridSource: HTMLImageElement | HTMLCanvasElement | null;
  sliceConfig: GridSliceConfig;
  detectedIslands: DetectedIsland[];
  previewMode: SheetPreviewMode;
  prefix: string;
  activeClipName: string;
  fps: number;
  padding: number;
  pingPong: boolean;
  onChangePreviewMode: (mode: SheetPreviewMode) => void;
  onApplyReslice: () => void;
  onApplyIslandSlice: () => void;
  onToggleGridOverlay: (show: boolean) => void;
  onCopyJson: () => void;
  onCopySnippet: (code: string, targetLabel: string) => void;
}

const ATLAS_LABELS: Record<AtlasFormat, string> = {
  hash: 'PixiJS / Three.js',
  phaser3: 'Phaser 3 Array',
  simple: 'Simple Grid JSON',
};

const SNIPPET_TABS: Array<{ id: SnippetTarget; label: string }> = [
  { id: 'css', label: 'CSS steps()' },
  { id: 'canvas', label: 'Canvas 2D' },
  { id: 'phaser3', label: 'Phaser 3' },
  { id: 'pixijs', label: 'PixiJS v8' },
  { id: 'godot4', label: 'Godot 4 .tres' },
  { id: 'unity', label: 'Unity C#' },
];

export function PackedSheetPreview({
  packed,
  scaling,
  showGridOverlay,
  atlasFormat,
  lastGridSource,
  sliceConfig,
  detectedIslands,
  previewMode,
  prefix,
  activeClipName,
  fps,
  padding,
  pingPong,
  onChangePreviewMode,
  onApplyReslice,
  onApplyIslandSlice,
  onToggleGridOverlay,
  onCopyJson,
  onCopySnippet,
}: PackedSheetPreviewProps) {
  const sheetRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const [inspectorMode, setInspectorMode] = useState<'none' | 'json' | 'code'>('none');
  const [snippetTarget, setSnippetTarget] = useState<SnippetTarget>('css');

  const effectiveMode: SheetPreviewMode =
    (previewMode === 'source-grid' || previewMode === 'source-islands') && lastGridSource
      ? previewMode
      : 'packed';

  const sliceGeometry = useMemo(() => {
    if (!lastGridSource) return null;
    return computeGridSliceRects(
      lastGridSource.width,
      lastGridSource.height,
      sliceConfig.cols,
      sliceConfig.rows,
      sliceConfig.margin,
      sliceConfig.gutter
    );
  }, [lastGridSource, sliceConfig]);

  // Render Packed Output
  useEffect(() => {
    if (effectiveMode !== 'packed') return;
    const canvas = sheetRef.current;
    const overlay = overlayRef.current;
    if (!canvas || !overlay) return;

    canvas.width = packed.sheetWidth;
    canvas.height = packed.sheetHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, packed.sheetWidth, packed.sheetHeight);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(packed.sheetCanvas, 0, 0);
    }

    overlay.width = packed.sheetWidth;
    overlay.height = packed.sheetHeight;
    const oCtx = overlay.getContext('2d');
    if (oCtx) {
      oCtx.clearRect(0, 0, packed.sheetWidth, packed.sheetHeight);
      if (showGridOverlay && packed.processedFrames.length > 0) {
        oCtx.strokeStyle = 'rgba(99, 102, 241, 0.85)';
        oCtx.lineWidth = Math.max(
          1,
          Math.round(Math.min(packed.sheetWidth, packed.sheetHeight) / 256)
        );
        for (const p of packed.placements) {
          oCtx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
        }
      }
    }
  }, [packed, showGridOverlay, effectiveMode]);

  // Render Source Grid or Detected Islands Overlay
  useEffect(() => {
    if (effectiveMode === 'packed' || !lastGridSource) return;
    const srcCanvas = sourceCanvasRef.current;
    const ovCanvas = sourceOverlayRef.current;
    if (!srcCanvas || !ovCanvas) return;

    const w = lastGridSource.width;
    const h = lastGridSource.height;
    srcCanvas.width = w;
    srcCanvas.height = h;
    const ctx = srcCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(lastGridSource, 0, 0);
    }

    ovCanvas.width = w;
    ovCanvas.height = h;
    const oCtx = ovCanvas.getContext('2d');
    if (oCtx) {
      oCtx.clearRect(0, 0, w, h);
      const strokeW = Math.max(1, Math.round(Math.min(w, h) / 220));
      oCtx.lineWidth = strokeW;

      if (effectiveMode === 'source-grid' && sliceGeometry) {
        sliceGeometry.cells.forEach((cell) => {
          oCtx.strokeStyle = 'rgba(34, 211, 238, 0.9)';
          oCtx.strokeRect(cell.sx + 0.5, cell.sy + 0.5, cell.sw - 1, cell.sh - 1);

          const fontSize = Math.max(9, Math.min(14, Math.floor(cell.sw / 4)));
          oCtx.font = `600 ${fontSize}px monospace`;
          oCtx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          oCtx.fillRect(cell.sx + 2, cell.sy + 2, fontSize * 1.9, fontSize + 4);
          oCtx.fillStyle = '#22d3ee';
          oCtx.fillText(`#${cell.index + 1}`, cell.sx + 4, cell.sy + fontSize + 2);
        });
      } else if (effectiveMode === 'source-islands') {
        detectedIslands.forEach((box) => {
          oCtx.strokeStyle = 'rgba(16, 185, 129, 0.95)';
          oCtx.strokeRect(box.x + 0.5, box.y + 0.5, Math.max(1, box.w - 1), Math.max(1, box.h - 1));

          const fontSize = Math.max(9, Math.min(13, Math.floor(Math.max(box.w, box.h) / 3.5)));
          oCtx.font = `600 ${fontSize}px monospace`;
          oCtx.fillStyle = 'rgba(6, 78, 59, 0.92)';
          oCtx.fillRect(box.x, Math.max(0, box.y - fontSize - 3), fontSize * 1.9, fontSize + 3);
          oCtx.fillStyle = '#6ee7b7';
          oCtx.fillText(
            `#${box.index + 1}`,
            box.x + 2,
            Math.max(fontSize - 1, box.y - 2)
          );
        });
      }
    }
  }, [effectiveMode, lastGridSource, sliceGeometry, detectedIslands]);

  const jsonString = useMemo(
    () => JSON.stringify(packed.atlasData, null, 2),
    [packed.atlasData]
  );

  const snippetRects: AtlasRect[] = useMemo(() => {
    const safePrefix = prefix.trim() || 'sprite';
    const clip = activeClipName.trim() || 'clip';
    return packed.placements.map((p, i) => ({
      key: `${safePrefix}_${String(i).padStart(2, '0')}`,
      clipName: clip,
      sourceName: `frame_${i}`,
      x: p.x,
      y: p.y,
      w: p.w,
      h: p.h,
      hold: packed.activeClipHolds[i] ?? 1,
    }));
  }, [packed.placements, packed.activeClipHolds, prefix, activeClipName]);

  const snippetCode = useMemo(
    () =>
      generateEngineSnippet({
        target: snippetTarget,
        prefix,
        clipName: activeClipName,
        fps,
        cellWidth: packed.cellWidth,
        cellHeight: packed.cellHeight,
        sheetWidth: packed.sheetWidth,
        sheetHeight: packed.sheetHeight,
        padding,
        pingPong,
        pixelArt: scaling === 'pixel',
        rects: snippetRects,
      }),
    [
      snippetTarget,
      prefix,
      activeClipName,
      fps,
      packed.cellWidth,
      packed.cellHeight,
      packed.sheetWidth,
      packed.sheetHeight,
      padding,
      pingPong,
      scaling,
      snippetRects,
    ]
  );

  const headerTitle =
    effectiveMode === 'source-grid'
      ? 'Source Slice Grid'
      : effectiveMode === 'source-islands'
      ? 'Detected Sprite Islands'
      : 'Packed Sprite Sheet';

  return (
    <div className="xl:col-span-7 bg-[#111622] border border-slate-800/90 rounded-xl p-4 flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-xs font-semibold tracking-wide text-slate-200 flex items-center gap-1.5">
            <LayoutGrid className="w-3.5 h-3.5 text-indigo-400" aria-hidden="true" />
            <span>{headerTitle}</span>
          </h2>

          {lastGridSource && (
            <div
              role="group"
              aria-label="Sheet view mode"
              className="flex items-center bg-slate-900/90 border border-slate-800 rounded-md p-0.5 text-[11px]"
            >
              <button
                type="button"
                aria-pressed={effectiveMode === 'packed'}
                onClick={() => onChangePreviewMode('packed')}
                className={`px-2 py-0.5 rounded font-medium transition whitespace-nowrap ${
                  effectiveMode === 'packed'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Packed
              </button>
              <button
                type="button"
                aria-pressed={effectiveMode === 'source-grid'}
                onClick={() => onChangePreviewMode('source-grid')}
                className={`px-2 py-0.5 rounded font-medium transition whitespace-nowrap ${
                  effectiveMode === 'source-grid'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Slice Grid
              </button>
              <button
                type="button"
                aria-pressed={effectiveMode === 'source-islands'}
                onClick={() => onChangePreviewMode('source-islands')}
                className={`px-2 py-0.5 rounded font-medium transition whitespace-nowrap ${
                  effectiveMode === 'source-islands'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Islands ({detectedIslands.length})
              </button>
            </div>
          )}
        </div>

        {effectiveMode === 'source-grid' && sliceGeometry && lastGridSource ? (
          <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
            <span className="font-mono-code text-cyan-300">
              Source {lastGridSource.width}×{lastGridSource.height}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span data-testid="slice-cell-readout" className="font-mono-code text-slate-300">
              Slice {sliceGeometry.cellW}×{sliceGeometry.cellH} ({sliceGeometry.cells.length} cells)
            </span>
            <button
              type="button"
              onClick={onApplyReslice}
              className="px-2 py-0.5 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-medium transition whitespace-nowrap"
            >
              Apply Slice
            </button>
          </div>
        ) : effectiveMode === 'source-islands' && lastGridSource ? (
          <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
            <span className="font-mono-code text-emerald-300">
              Source {lastGridSource.width}×{lastGridSource.height}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span data-testid="island-count-readout" className="font-mono-code text-slate-300">
              {detectedIslands.length} islands detected
            </span>
            <button
              type="button"
              onClick={onApplyIslandSlice}
              disabled={detectedIslands.length === 0}
              className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-medium transition whitespace-nowrap"
            >
              Slice {detectedIslands.length} Islands
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span data-testid="sheet-dims-readout" className="font-mono-code text-cyan-300">
              {packed.sheetWidth} × {packed.sheetHeight} px
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span data-testid="cell-dims-readout" className="font-mono-code text-slate-300">
              Cell {packed.cellWidth}×{packed.cellHeight}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showGridOverlay}
                onChange={(e) => onToggleGridOverlay(e.target.checked)}
                className="rounded bg-slate-800 border-slate-600 text-indigo-500"
              />
              <span>Grid</span>
            </label>
          </div>
        )}
      </div>

      <div className="checkerboard rounded-lg border border-slate-800 h-56 flex items-center justify-center overflow-auto p-3 relative">
        {effectiveMode !== 'packed' ? (
          <div className="relative inline-block">
            <canvas
              ref={sourceCanvasRef}
              data-testid={
                effectiveMode === 'source-islands' ? 'source-islands-canvas' : 'source-grid-canvas'
              }
              className="pixelated block max-w-full max-h-48"
            />
            <canvas
              ref={sourceOverlayRef}
              data-testid={
                effectiveMode === 'source-islands'
                  ? 'source-islands-overlay'
                  : 'source-grid-overlay'
              }
              className="absolute inset-0 pointer-events-none w-full h-full"
            />
          </div>
        ) : (
          <div className="relative inline-block">
            <canvas
              ref={sheetRef}
              data-testid="sheet-canvas"
              className={`${scaling === 'pixel' ? 'pixelated' : ''} block max-w-full max-h-48`}
            />
            <canvas
              ref={overlayRef}
              data-testid="sheet-grid-overlay"
              className="absolute inset-0 pointer-events-none w-full h-full"
            />
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 bg-slate-900/75 border border-slate-800 rounded-lg px-3 py-2">
        <div className="text-[11px] text-slate-400 truncate">
          <span className="text-slate-200 font-medium">Atlas Ready</span>
          <span aria-hidden="true" className="mx-1.5 text-slate-600">
            ·
          </span>
          <span data-testid="atlas-summary" className="font-mono-code text-slate-300">
            {packed.processedFrames.length} frames
          </span>
          <span aria-hidden="true" className="mx-1.5 text-slate-600">
            ·
          </span>
          <span>{ATLAS_LABELS[atlasFormat]}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-expanded={inspectorMode === 'json'}
            onClick={() => setInspectorMode((m) => (m === 'json' ? 'none' : 'json'))}
            disabled={packed.processedFrames.length === 0}
            className={`px-2.5 py-1 rounded text-[11px] font-medium transition flex items-center gap-1 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
              inspectorMode === 'json'
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            <Code2 className="w-3 h-3" aria-hidden="true" />
            <span>View JSON</span>
          </button>
          <button
            type="button"
            aria-expanded={inspectorMode === 'code'}
            onClick={() => setInspectorMode((m) => (m === 'code' ? 'none' : 'code'))}
            disabled={packed.processedFrames.length === 0}
            className={`px-2.5 py-1 rounded text-[11px] font-medium transition flex items-center gap-1 whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
              inspectorMode === 'code'
                ? 'bg-cyan-600 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            <FileCode2 className="w-3 h-3" aria-hidden="true" />
            <span>Engine Code</span>
          </button>
          <button
            type="button"
            onClick={onCopyJson}
            disabled={packed.processedFrames.length === 0}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-45 disabled:cursor-not-allowed text-slate-200 text-[11px] font-medium transition flex items-center gap-1 whitespace-nowrap"
          >
            <Copy className="w-3 h-3" aria-hidden="true" />
            <span>Copy JSON</span>
          </button>
        </div>
      </div>

      {inspectorMode === 'json' && (
        <pre
          data-testid="atlas-json-inspector"
          className="mt-2.5 max-h-48 overflow-auto rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] font-mono-code text-slate-300 leading-relaxed"
        >
          {jsonString}
        </pre>
      )}

      {inspectorMode === 'code' && (
        <div
          data-testid="engine-code-inspector"
          className="mt-2.5 rounded-lg bg-slate-950 border border-slate-800 overflow-hidden"
        >
          <div className="px-3 py-2 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-900/70">
            <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Engine snippet target">
              {SNIPPET_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={snippetTarget === t.id}
                  onClick={() => setSnippetTarget(t.id)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium transition ${
                    snippetTarget === t.id
                      ? 'bg-cyan-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                onCopySnippet(
                  snippetCode,
                  SNIPPET_TABS.find((t) => t.id === snippetTarget)?.label || snippetTarget
                )
              }
              className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium flex items-center gap-1"
            >
              <Copy className="w-3 h-3" aria-hidden="true" />
              <span>Copy Code</span>
            </button>
          </div>
          <pre className="max-h-52 overflow-auto p-3 text-[11px] font-mono-code text-cyan-200/95 leading-relaxed">
            {snippetCode}
          </pre>
        </div>
      )}
    </div>
  );
}
