import { useRef, useState, type DragEvent } from 'react';
import { ImagePlus, Package, Sparkles, Upload, Wand2 } from 'lucide-react';
import type {
  AnchorMode,
  AtlasFormat,
  CellSizeMode,
  EditorSettings,
  ImportMode,
  PackingLayout,
  ScalingMode,
} from '../types/sprite';

interface SidebarControlsProps {
  settings: EditorSettings;
  hasGridSource: boolean;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
  onFilesSelected: (files: FileList) => void;
  onResliceGrid: () => void;
  onInspectSliceGrid: () => void;
  onDetectIslands: () => void;
  onLoadDemoRunner: () => void;
  onLoadDemoSlime: () => void;
  onLoadDemoIrregular: () => void;
  onOpenTextToSprite: () => void;
}

export function SidebarControls({
  settings,
  hasGridSource,
  onUpdateSettings,
  onFilesSelected,
  onResliceGrid,
  onInspectSliceGrid,
  onDetectIslands,
  onLoadDemoRunner,
  onLoadDemoSlime,
  onLoadDemoIrregular,
  onOpenTextToSprite,
}: SidebarControlsProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  return (
    <section className="lg:col-span-4 xl:col-span-3 space-y-4" aria-label="Sprite sheet controls">
      {/* Import Dropzone */}
      <div className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold tracking-wide text-slate-200 flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 text-indigo-400" aria-hidden="true" />
            <span>Import Images</span>
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onLoadDemoRunner}
              className="text-[11px] px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium transition whitespace-nowrap shrink-0"
            >
              Runner
            </button>
            <button
              type="button"
              onClick={onLoadDemoSlime}
              className="text-[11px] px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium transition whitespace-nowrap shrink-0"
            >
              Slime
            </button>
            <button
              type="button"
              onClick={onLoadDemoIrregular}
              className="text-[11px] px-2 py-1 rounded-md bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700/50 text-emerald-200 font-medium transition whitespace-nowrap shrink-0"
            >
              Irregular
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          className="hidden"
          aria-label="Upload sprite images"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onFilesSelected(e.target.files);
              e.target.value = '';
            }
          }}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`w-full border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition focus-visible:outline-2 focus-visible:outline-indigo-400 ${
            isDragging
              ? 'border-indigo-400 bg-indigo-950/30'
              : 'border-slate-700/90 hover:border-indigo-500/80 bg-slate-900/40'
          }`}
        >
          <ImagePlus className="w-6 h-6 mx-auto text-indigo-400 mb-1.5" aria-hidden="true" />
          <span className="block text-xs font-medium text-slate-200">
            Drop PNG/WebP frames or a grid sheet
          </span>
          <span className="block text-[11px] text-slate-400 mt-0.5">
            Click to browse · Supports multiple files
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenTextToSprite}
          className="w-full py-2 px-3 rounded-lg bg-gradient-to-r from-emerald-700/80 to-cyan-700/80 hover:from-emerald-600 hover:to-cyan-600 border border-emerald-500/40 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition"
        >
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Text to Sprite Forge</span>
        </button>

        {/* Import Mode Toggle */}
        <div
          className="grid grid-cols-2 gap-1 bg-slate-900/80 p-1 rounded-lg border border-slate-800 text-[11px]"
          role="group"
          aria-label="Import mode"
        >
          {(['frames', 'grid'] as ImportMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onUpdateSettings({ importMode: mode })}
              aria-pressed={settings.importMode === mode}
              className={`py-1.5 px-2 rounded-md font-medium transition whitespace-nowrap ${
                settings.importMode === mode
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {mode === 'frames' ? 'Add as Frames' : 'Slice as Grid'}
            </button>
          ))}
        </div>

        {/* Grid Slicer Controls */}
        {settings.importMode === 'grid' && (
          <div className="space-y-2.5 pt-2.5 border-t border-slate-800/80">
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[11px] text-slate-400">Columns</span>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={settings.slice.cols}
                  onChange={(e) =>
                    onUpdateSettings({
                      slice: {
                        ...settings.slice,
                        cols: Math.max(1, parseInt(e.target.value, 10) || 1),
                      },
                    })
                  }
                  className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-400">Rows</span>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={settings.slice.rows}
                  onChange={(e) =>
                    onUpdateSettings({
                      slice: {
                        ...settings.slice,
                        rows: Math.max(1, parseInt(e.target.value, 10) || 1),
                      },
                    })
                  }
                  className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[11px] text-slate-400">Outer Margin (px)</span>
                <input
                  type="number"
                  min={0}
                  max={256}
                  value={settings.slice.margin}
                  onChange={(e) =>
                    onUpdateSettings({
                      slice: {
                        ...settings.slice,
                        margin: Math.max(0, parseInt(e.target.value, 10) || 0),
                      },
                    })
                  }
                  className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-400">Cell Gutter (px)</span>
                <input
                  type="number"
                  min={0}
                  max={128}
                  value={settings.slice.gutter}
                  onChange={(e) =>
                    onUpdateSettings({
                      slice: {
                        ...settings.slice,
                        gutter: Math.max(0, parseInt(e.target.value, 10) || 0),
                      },
                    })
                  }
                  className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={onResliceGrid}
                disabled={!hasGridSource}
                className="w-full py-1.5 px-3 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 text-white text-xs font-medium transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Re-Slice Current Grid Image
              </button>
              {hasGridSource && (
                <button
                  type="button"
                  onClick={onInspectSliceGrid}
                  className="w-full py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-medium transition"
                >
                  Preview Cut Lines on Source Sheet
                </button>
              )}
            </div>

            {/* Irregular Sheet Auto-Island Detector */}
            <div className="pt-2.5 border-t border-slate-800/80 space-y-2">
              <div className="text-[11px] font-medium text-emerald-300">
                Irregular Auto-Slicer (Islands)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] text-slate-400">Merge Gap (px)</span>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={settings.islandConfig.mergeGap}
                    onChange={(e) =>
                      onUpdateSettings({
                        islandConfig: {
                          ...settings.islandConfig,
                          mergeGap: Math.max(0, parseInt(e.target.value, 10) || 0),
                        },
                      })
                    }
                    className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-emerald-500 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-400">Min Size (px)</span>
                  <input
                    type="number"
                    min={2}
                    max={128}
                    value={settings.islandConfig.minSize}
                    onChange={(e) =>
                      onUpdateSettings({
                        islandConfig: {
                          ...settings.islandConfig,
                          minSize: Math.max(2, parseInt(e.target.value, 10) || 6),
                        },
                      })
                    }
                    className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-emerald-500 focus:outline-none"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={onDetectIslands}
                disabled={!hasGridSource}
                className="w-full py-1.5 px-3 rounded-lg bg-emerald-700/85 hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium transition"
              >
                Auto-Detect Irregular Islands
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Cleanup & Alignment */}
      <div className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 space-y-3">
        <h2 className="text-xs font-semibold tracking-wide text-slate-200 flex items-center gap-1.5">
          <Wand2 className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
          <span>Cleanup &amp; Alignment</span>
        </h2>

        <div className="space-y-2.5">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-xs text-slate-200">Remove Solid Background</span>
            <input
              type="checkbox"
              checked={settings.removeBg}
              onChange={(e) => onUpdateSettings({ removeBg: e.target.checked })}
              className="rounded bg-slate-800 border-slate-600 text-indigo-500 focus:ring-indigo-500"
            />
          </label>

          {settings.removeBg && (
            <div className="space-y-2.5 pt-2 border-t border-slate-800/70">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoCorner}
                    onChange={(e) => onUpdateSettings({ autoCorner: e.target.checked })}
                    className="rounded bg-slate-800 border-slate-600 text-indigo-500"
                  />
                  <span>Auto-pick corner</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    aria-label="Key background color"
                    value={settings.bgColor}
                    onChange={(e) =>
                      onUpdateSettings({
                        bgColor: e.target.value,
                        autoCorner: false,
                      })
                    }
                    className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                  />
                  <span className="text-[11px] font-mono-code text-slate-300">{settings.bgColor}</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <label htmlFor="bg-tolerance-slider">Color Tolerance</label>
                  <span className="font-mono-code text-slate-200">{settings.bgTolerance}</span>
                </div>
                <input
                  id="bg-tolerance-slider"
                  type="range"
                  min={1}
                  max={140}
                  value={settings.bgTolerance}
                  onChange={(e) =>
                    onUpdateSettings({ bgTolerance: parseInt(e.target.value, 10) || 32 })
                  }
                  className="w-full accent-indigo-500"
                />
              </div>

              <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.floodFill}
                  onChange={(e) => onUpdateSettings({ floodFill: e.target.checked })}
                  className="rounded bg-slate-800 border-slate-600 text-indigo-500"
                />
                <span>Edge flood-fill only (preserves interior colors)</span>
              </label>
            </div>
          )}
        </div>

        <div className="border-t border-slate-800/80 pt-3 space-y-2.5">
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-xs text-slate-200">Auto-Trim Transparent Borders</span>
            <input
              type="checkbox"
              checked={settings.autoTrim}
              onChange={(e) => onUpdateSettings({ autoTrim: e.target.checked })}
              className="rounded bg-slate-800 border-slate-600 text-indigo-500 focus:ring-indigo-500"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] text-slate-400">Anchor Align</span>
              <select
                value={settings.anchor}
                onChange={(e) => onUpdateSettings({ anchor: e.target.value as AnchorMode })}
                className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="bottom-center">Bottom Center</option>
                <option value="center">Center</option>
                <option value="top-left">Top Left</option>
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-400">Scaling Filter</span>
              <select
                value={settings.scaling}
                onChange={(e) => onUpdateSettings({ scaling: e.target.value as ScalingMode })}
                className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="pixel">Crisp Pixel</option>
                <option value="smooth">Smooth</option>
              </select>
            </label>
          </div>
        </div>
      </div>

      {/* Sheet Layout & Export */}
      <div className="bg-[#111622] border border-slate-800/90 rounded-xl p-4 space-y-3">
        <h2 className="text-xs font-semibold tracking-wide text-slate-200 flex items-center gap-1.5">
          <Package className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
          <span>Sheet Layout &amp; Export</span>
        </h2>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-[11px] text-slate-400">Cell Size Mode</span>
            <select
              value={settings.cellSizeMode}
              onChange={(e) =>
                onUpdateSettings({ cellSizeMode: e.target.value as CellSizeMode })
              }
              className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="auto">Auto (Max Frame)</option>
              <option value="32">32 × 32</option>
              <option value="64">64 × 64</option>
              <option value="128">128 × 128</option>
              <option value="256">256 × 256</option>
              <option value="custom">Custom</option>
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] text-slate-400">Padding (px)</span>
            <input
              type="number"
              min={0}
              max={32}
              value={settings.padding}
              onChange={(e) =>
                onUpdateSettings({ padding: Math.max(0, parseInt(e.target.value, 10) || 0) })
              }
              className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
            />
          </label>
        </div>

        {settings.cellSizeMode === 'custom' && (
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] text-slate-400">Width (px)</span>
              <input
                type="number"
                min={8}
                max={2048}
                value={settings.customW}
                onChange={(e) =>
                  onUpdateSettings({ customW: Math.max(8, parseInt(e.target.value, 10) || 64) })
                }
                className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-400">Height (px)</span>
              <input
                type="number"
                min={8}
                max={2048}
                value={settings.customH}
                onChange={(e) =>
                  onUpdateSettings({ customH: Math.max(8, parseInt(e.target.value, 10) || 64) })
                }
                className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
              />
            </label>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-[11px] text-slate-400">Packing Layout</span>
            <select
              value={settings.layout}
              onChange={(e) => onUpdateSettings({ layout: e.target.value as PackingLayout })}
              className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="row">Single Row</option>
              <option value="grid">Grid Columns</option>
              <option value="pot">Power-of-Two</option>
            </select>
          </label>
          {settings.layout === 'grid' && (
            <label className="block">
              <span className="text-[11px] text-slate-400">Columns</span>
              <input
                type="number"
                min={1}
                max={64}
                value={settings.packCols}
                onChange={(e) =>
                  onUpdateSettings({ packCols: Math.max(1, parseInt(e.target.value, 10) || 4) })
                }
                className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
              />
            </label>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-[11px] text-slate-400">Sprite Prefix</span>
            <input
              type="text"
              value={settings.prefix}
              onChange={(e) => onUpdateSettings({ prefix: e.target.value })}
              className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs font-mono-code text-white focus:border-indigo-500 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-slate-400">Atlas Format</span>
            <select
              value={settings.atlasFormat}
              onChange={(e) => onUpdateSettings({ atlasFormat: e.target.value as AtlasFormat })}
              className="mt-1 w-full rounded-md bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="hash">PixiJS / Three.js</option>
              <option value="phaser3">Phaser 3 Array</option>
              <option value="simple">Simple Grid JSON</option>
            </select>
          </label>
        </div>
      </div>
    </section>
  );
}
