import { useMemo, useRef, useState } from 'react';
import { Copy, ExternalLink, Grid, Image as ImageIcon, Info, Upload, X } from 'lucide-react';
import type { NanoBgMode, NanoPromptConfig } from '../types/sprite';
import {
  buildNanoBananaPrompt,
  NANO_ANIMATION_ACTIONS,
  NANO_ART_STYLES,
  NANO_GRID_PRESETS,
} from '../utils/nanoPrompt';

interface NanoBananaStudioProps {
  onCopyPrompt: (prompt: string) => void;
  onSyncGridToEditor: (cols: number, rows: number, chromaMode: boolean) => void;
  onSliceFileInEditor: (files: FileList, cols: number, rows: number, chromaMode: boolean) => void;
  onLoadSampleGridSheet: (cols: number, rows: number, chromaMode: boolean) => void;
}

export function NanoBananaStudio({
  onCopyPrompt,
  onSyncGridToEditor,
  onSliceFileInEditor,
  onLoadSampleGridSheet,
}: NanoBananaStudioProps) {
  const [config, setConfig] = useState<NanoPromptConfig>({
    subject: 'cyberpunk courier cat wearing a neon cyan visor and dark jacket',
    style: NANO_ART_STYLES[0].value,
    action: NANO_ANIMATION_ACTIONS[0].value,
    grid: '4x1',
    bgMode: 'transparent',
  });
  const [customPrompt, setCustomPrompt] = useState<string | null>(null);
  const [refImagePreview, setRefImagePreview] = useState<{ name: string; url: string } | null>(null);
  const sheetUploadRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);

  const built = useMemo(() => buildNanoBananaPrompt(config), [config]);
  const promptText = customPrompt !== null ? customPrompt : built.prompt;

  const updateConfig = (patch: Partial<NanoPromptConfig>) => {
    setCustomPrompt(null);
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const recommendedAspect =
    config.grid === '4x1' ? '4:1' : config.grid === '4x2' ? '2:1' : '1:1';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left: Prompt Builder */}
      <section className="lg:col-span-7 bg-[#111622] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-emerald-300 mb-1">
              Zero-API Workflow · Gemini Web App
            </p>
            <h1 className="text-base font-semibold text-white">
              Nano Banana 3 Sprite Prompt Builder
            </h1>
            <p className="text-xs text-slate-400 mt-1 max-w-xl">
              Craft a spatially consistent sprite grid prompt, run it directly in Gemini, then drop
              the downloaded PNG into the Sheet Editor.
            </p>
          </div>
          <a
            href="https://gemini.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <span>Open Gemini</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-slate-300">
              Character / Subject Description
            </span>
            <input
              type="text"
              value={config.subject}
              onChange={(e) => updateConfig({ subject: e.target.value })}
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-300">Art Style</span>
            <select
              value={config.style}
              onChange={(e) => updateConfig({ style: e.target.value })}
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            >
              {NANO_ART_STYLES.map((opt) => (
                <option key={opt.label} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-300">Animation Action</span>
            <select
              value={config.action}
              onChange={(e) => updateConfig({ action: e.target.value })}
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            >
              {NANO_ANIMATION_ACTIONS.map((opt) => (
                <option key={opt.label} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-300">Grid Layout</span>
            <select
              value={config.grid}
              onChange={(e) => updateConfig({ grid: e.target.value })}
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            >
              {NANO_GRID_PRESETS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-300">Background Mode</span>
            <select
              value={config.bgMode}
              onChange={(e) => updateConfig({ bgMode: e.target.value as NanoBgMode })}
              className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="transparent">Native Transparent Alpha (Nano Banana 3)</option>
              <option value="chroma">Solid #00FF00 Chroma Key (Easy Slice)</option>
            </select>
          </label>
        </div>

        {/* Optional Reference Character Staging */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <input
              ref={refInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              aria-label="Choose reference character image"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const url = URL.createObjectURL(f);
                setRefImagePreview((prev) => {
                  if (prev) URL.revokeObjectURL(prev.url);
                  return { name: f.name, url };
                });
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => refInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <ImageIcon className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
              <span>Attach Reference Character</span>
            </button>
            {refImagePreview ? (
              <div className="flex items-center gap-2">
                <img
                  src={refImagePreview.url}
                  alt={`Reference character ${refImagePreview.name}`}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded border border-slate-700 object-contain checkerboard pixelated"
                />
                <span className="text-[11px] text-slate-300 max-w-40 truncate">
                  {refImagePreview.name}
                </span>
                <button
                  type="button"
                  aria-label="Remove reference image"
                  onClick={() => {
                    if (refImagePreview) URL.revokeObjectURL(refImagePreview.url);
                    setRefImagePreview(null);
                  }}
                  className="p-1 rounded bg-slate-800 hover:bg-rose-700 text-rose-300"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <span className="text-[11px] text-slate-400">
                Optional visual anchor to pair with your Gemini prompt
              </span>
            )}
          </div>
        </div>

        {/* Prompt Output */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="nb-prompt-output" className="text-xs font-medium text-slate-300">
              Ready-to-Use Prompt
            </label>
            <button
              type="button"
              onClick={() => onCopyPrompt(promptText)}
              className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-indigo-300 text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy Prompt</span>
            </button>
          </div>
          <textarea
            id="nb-prompt-output"
            rows={6}
            value={promptText}
            onChange={(e) => setCustomPrompt(e.target.value)}
            className="w-full rounded-lg bg-slate-950 border border-slate-800 p-3 text-xs font-mono-code text-slate-200 leading-relaxed focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="rounded-lg bg-slate-900/70 border border-slate-800 p-3.5 text-xs text-slate-300 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-2">
            <div>
              <p className="font-medium text-slate-200">Fast 2-Step Slicing Workflow</p>
              <p className="text-slate-400 mt-0.5">
                1. Paste this prompt (plus your reference character image if attached) into Gemini
                with Nano Banana 3. 2. Download the PNG and apply the matching grid settings below.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onSyncGridToEditor(built.cols, built.rows, config.bgMode === 'chroma')
              }
              className="px-3 py-1.5 rounded-md bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-300 text-[11px] font-medium transition whitespace-nowrap"
            >
              Apply Grid Settings to Sheet Editor &amp; Switch Tab
            </button>
          </div>
        </div>
      </section>

      {/* Right: Visual Grid Blueprint & Direct Import to Slicer */}
      <section className="lg:col-span-5 bg-[#111622] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div>
          <p className="text-[11px] font-medium text-cyan-300 mb-1">
            Layout Blueprint · {built.cols}×{built.rows} ({built.totalFrames} frames)
          </p>
          <h2 className="text-base font-semibold text-white">Target Grid &amp; Direct Slice</h2>
          <p className="text-xs text-slate-400 mt-1">
            Preview the exact cell order expected by the Sheet Editor, or import a generated sheet
            directly here to slice and preview its animation immediately.
          </p>
        </div>

        <div
          className={`rounded-lg border border-slate-800 p-4 ${
            config.bgMode === 'chroma' ? 'bg-[#00ff00]/15' : 'checkerboard'
          }`}
        >
          <div
            data-testid="nano-grid-blueprint"
            className="grid gap-1.5"
            style={{
              gridTemplateColumns: `repeat(${built.cols}, minmax(0, 1fr))`,
            }}
          >
            {Array.from({ length: built.totalFrames }, (_, idx) => (
              <div
                key={idx}
                className="aspect-square rounded border border-indigo-400/50 bg-slate-950/65 flex flex-col items-center justify-center text-[11px] font-mono-code text-slate-200"
              >
                <span>#{idx + 1}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 border-t border-slate-800/80 pt-3">
          <span>
            Recommended Aspect:{' '}
            <strong className="font-mono-code text-slate-200">{recommendedAspect}</strong>
          </span>
          <span>
            Keying:{' '}
            <strong className="text-slate-200">
              {config.bgMode === 'chroma' ? 'Auto Chroma #00FF00' : 'Native Alpha'}
            </strong>
          </span>
        </div>

        <div className="space-y-2.5 pt-1">
          <input
            ref={sheetUploadRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            aria-label="Import generated sprite sheet PNG"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onSliceFileInEditor(
                  e.target.files,
                  built.cols,
                  built.rows,
                  config.bgMode === 'chroma'
                );
                e.target.value = '';
              }
            }}
          />

          <button
            type="button"
            onClick={() => sheetUploadRef.current?.click()}
            className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition flex items-center justify-center gap-2"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            <span>Import Downloaded Sheet &amp; Auto-Slice</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onLoadSampleGridSheet(built.cols, built.rows, config.bgMode === 'chroma')
            }
            className="w-full py-2 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium transition flex items-center justify-center gap-2"
          >
            <Grid className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
            <span>Test Slicer with {built.cols}×{built.rows} Sample Sheet</span>
          </button>
        </div>
      </section>
    </div>
  );
}
