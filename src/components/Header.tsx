import { Clapperboard, Download, FileJson, Film, Grid2x2, Layers, Sparkles, Terminal } from 'lucide-react';
import type { WorkspaceTab } from '../types/sprite';

interface HeaderProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onDownloadPng: () => void;
  onDownloadJson: () => void;
  onOpenCliMcp: () => void;
  hasFrames: boolean;
}

export function Header({
  activeTab,
  onSelectTab,
  onDownloadPng,
  onDownloadJson,
  onOpenCliMcp,
  hasFrames,
}: HeaderProps) {
  return (
    <header className="md:sticky md:top-0 z-30 border-b border-slate-800/90 bg-[#0d1118]/95 backdrop-blur px-4 sm:px-6 py-3">
      <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Brand wordmark */}
        <div className="flex items-center gap-2.5 shrink-0 order-1">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-400 flex items-center justify-center shadow-sm shadow-indigo-500/20">
            <Grid2x2 className="w-4 h-4 text-slate-950 stroke-[2.5]" aria-hidden="true" />
          </div>
          <span className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            Sprite Wizard
          </span>
        </div>

        {/* Zone 2: Workspace view tabs */}
        <nav
          role="tablist"
          aria-label="Workspace views"
          className="order-3 md:order-2 w-full md:w-auto grid grid-cols-2 sm:grid-cols-4 md:flex items-center gap-0.5 bg-slate-900/90 border border-slate-800 rounded-lg p-1 text-[11px] sm:text-xs font-medium"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'studio'}
            onClick={() => onSelectTab('studio')}
            className={`px-2 sm:px-3.5 py-1.5 rounded-md transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-400 ${
              activeTab === 'studio'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Sheet Editor</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'director'}
            onClick={() => onSelectTab('director')}
            className={`px-2 sm:px-3.5 py-1.5 rounded-md transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-400 ${
              activeTab === 'director'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Clapperboard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Script &amp; Audio</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'video'}
            onClick={() => onSelectTab('video')}
            className={`px-2 sm:px-3.5 py-1.5 rounded-md transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-400 ${
              activeTab === 'video'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Film className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Video Studio</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'nano'}
            onClick={() => onSelectTab('nano')}
            className={`px-2 sm:px-3.5 py-1.5 rounded-md transition flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-400 ${
              activeTab === 'nano'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Nano Banana 3</span>
          </button>
        </nav>

        {/* Zone 3: Quick export actions + CLI & MCP */}
        <div className="flex items-center gap-2 shrink-0 order-2 md:order-3">
          <button
            type="button"
            onClick={onDownloadPng}
            disabled={!hasFrames}
            className="px-3 sm:px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-400"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export PNG</span>
          </button>
          <button
            type="button"
            onClick={onDownloadJson}
            disabled={!hasFrames}
            className="px-3 sm:px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 disabled:cursor-not-allowed border border-slate-700 text-slate-200 text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-400"
          >
            <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Atlas JSON</span>
          </button>
          <button
            type="button"
            onClick={onOpenCliMcp}
            className="px-2.5 sm:px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-indigo-400"
          >
            <Terminal className="w-3.5 h-3.5 text-indigo-300" aria-hidden="true" />
            <span>CLI &amp; MCP</span>
          </button>
        </div>
      </div>
    </header>
  );
}
