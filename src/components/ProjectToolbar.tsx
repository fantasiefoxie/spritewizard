import { useState } from 'react';
import { Bookmark, ChevronDown, FolderOpen, Layers, Trash2 } from 'lucide-react';
import type { PackScope, SavedProject } from '../types/sprite';

interface ProjectToolbarProps {
  projectName: string;
  onChangeProjectName: (name: string) => void;
  onSaveProject: () => void;
  savedProjects: SavedProject[];
  onLoadProject: (project: SavedProject) => void;
  onDeleteProject: (projectId: string) => void;
  clipCount: number;
  packScope: PackScope;
  onChangePackScope: (scope: PackScope) => void;
}

export function ProjectToolbar({
  projectName,
  onChangeProjectName,
  onSaveProject,
  savedProjects,
  onLoadProject,
  onDeleteProject,
  clipCount,
  packScope,
  onChangePackScope,
}: ProjectToolbarProps) {
  const [libraryOpen, setLibraryOpen] = useState(false);

  return (
    <div className="bg-[#111622] border border-slate-800/90 rounded-xl px-4 py-2.5 mb-4 flex flex-wrap items-center justify-between gap-3 relative">
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="flex items-center gap-2 text-xs text-slate-400">
          <span className="whitespace-nowrap">Project</span>
          <input
            type="text"
            aria-label="Project name"
            value={projectName}
            onChange={(e) => onChangeProjectName(e.target.value)}
            className="w-44 sm:w-52 rounded-md bg-slate-900 border border-slate-700 px-2.5 py-1 text-xs font-medium text-white focus:border-indigo-500 focus:outline-none"
          />
        </label>

        <button
          type="button"
          onClick={onSaveProject}
          className="px-3 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap"
        >
          <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Save Project</span>
        </button>

        <div className="relative">
          <button
            type="button"
            aria-expanded={libraryOpen}
            onClick={() => setLibraryOpen((o) => !o)}
            className="px-3 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium transition flex items-center gap-1.5 whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
            <span>Saved ({savedProjects.length})</span>
            <ChevronDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
          </button>

          {libraryOpen && (
            <div
              role="region"
              aria-label="Saved projects"
              className="absolute left-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-[#131926] border border-slate-700 shadow-2xl z-40 p-3 space-y-2"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200 pb-1.5 border-b border-slate-800">
                <span>Saved Projects</span>
                <button
                  type="button"
                  onClick={() => setLibraryOpen(false)}
                  className="text-[11px] font-normal text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>

              {savedProjects.length === 0 ? (
                <p className="text-[11px] text-slate-400 py-3 text-center">
                  No saved projects yet. Click Save Project to store your clips locally.
                </p>
              ) : (
                <ul className="space-y-1.5 max-h-64 overflow-y-auto">
                  {savedProjects.map((proj) => {
                    const totalFrames = proj.clips.reduce((acc, c) => acc + c.frames.length, 0);
                    return (
                      <li
                        key={proj.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/90 border border-slate-800 px-2.5 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onLoadProject(proj);
                            setLibraryOpen(false);
                          }}
                          className="text-left flex-1 min-w-0 group"
                        >
                          <span className="block text-xs font-medium text-slate-100 group-hover:text-indigo-300 truncate">
                            {proj.name}
                          </span>
                          <span className="block text-[11px] text-slate-400 font-mono-code">
                            {proj.clips.length} {proj.clips.length === 1 ? 'clip' : 'clips'} ·{' '}
                            {totalFrames} frames
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete project ${proj.name}`}
                          onClick={() => onDeleteProject(proj.id)}
                          className="p-1.5 rounded bg-slate-800 hover:bg-rose-700 text-rose-300 transition shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Pack Scope Toggle */}
      <div className="flex items-center gap-2 text-xs">
        <span className="text-slate-400 flex items-center gap-1 whitespace-nowrap">
          <Layers className="w-3.5 h-3.5 text-indigo-400" aria-hidden="true" />
          <span>Sheet Scope</span>
        </span>
        <div
          role="group"
          aria-label="Sheet packing scope"
          className="grid grid-cols-2 gap-1 bg-slate-900/90 p-0.5 rounded-lg border border-slate-800 text-[11px]"
        >
          <button
            type="button"
            aria-pressed={packScope === 'all-clips'}
            onClick={() => onChangePackScope('all-clips')}
            className={`px-2.5 py-1 rounded-md font-medium transition whitespace-nowrap ${
              packScope === 'all-clips'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            All Clips ({clipCount})
          </button>
          <button
            type="button"
            aria-pressed={packScope === 'active-clip'}
            onClick={() => onChangePackScope('active-clip')}
            className={`px-2.5 py-1 rounded-md font-medium transition whitespace-nowrap ${
              packScope === 'active-clip'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Active Clip
          </button>
        </div>
      </div>
    </div>
  );
}
