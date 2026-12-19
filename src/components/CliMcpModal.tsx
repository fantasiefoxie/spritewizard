import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Play,
  Plug,
  Terminal,
  Wrench,
  X,
} from 'lucide-react';

interface McpToolMeta {
  name: string;
  description: string;
}

interface CliMcpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCopyText: (text: string, label: string) => void;
  onImportGeneratedSheet: (options: {
    pngDataUrl: string;
    cols: number;
    rows: number;
    name: string;
  }) => void;
}

type ModalTab = 'mcp' | 'cli' | 'config';

const DEFAULT_TOOL_PRESETS: Record<string, Record<string, unknown>> = {
  generate_sprite_sheet: {
    prompt: 'emerald ninja slime with golden headband',
    style: 'pixel-16',
    motion: 'double-flip',
    animStyle: 'anime-sakuga',
    frameCount: 10,
    fps: 12,
    scale: 2,
    layout: 'row',
    atlasFormat: 'hash',
  },
  list_motion_catalog: {
    category: 'combat',
  },
  synthesize_motion_poses: {
    preset: 'cast-spell',
    styleId: 'pixar-3d',
    frameCount: 12,
  },
  parse_screenplay: {
    text: 'Knight sprints down the hall, parries an ambush, and casts a spell!',
    fps: 12,
    autoFormatProse: true,
  },
  choreograph_story: {
    concept: 'cyberpunk samurai leaps between neon rooftops and slashes drones',
  },
  pack_sprite_atlas: {
    clipName: 'sprint',
    prefix: 'hero',
    frameCount: 8,
    cellWidth: 64,
    cellHeight: 64,
    padding: 2,
    layout: 'row',
    atlasFormat: 'phaser3',
    snippetTarget: 'phaser3',
  },
  build_video_timeline: {
    script:
      'INT. CYBER ROOFTOP - NIGHT\n\nHero sprints fast toward the edge.\n\nHero leaps across the neon gap!\n\n[SFX: THUNDER]',
    fps: 12,
  },
  text_to_video: {
    prompt: 'Cyber ninja dodges a crimson drone laser across a neon bridge and celebrates!',
    aspect: '16:9',
    animStyle: 'anime-sakuga',
    fps: 12,
    includeWav: false,
  },
};

const CLI_EXAMPLES = [
  {
    title: 'Text-to-Video (Multi-Actor Sheets, Storyboard & WAV Audio)',
    cmd: 'npm run cli -- text-to-video "Cyber ninja dodges a crimson drone laser across a neon bridge and celebrates!" --wav --out sprite-output/cyber_duel',
  },
  {
    title: 'List all 33 actions & 6 studio styles',
    cmd: 'npm run cli -- actions --category magic',
  },
  {
    title: 'Text-to-Sprite + Motion Sheet + Atlas + GIF',
    cmd: 'npm run cli -- generate "cyber samurai with glowing katana" --motion attack-lunge --anim-style anime-sakuga --frames 12 --gif --out sprite-output/samurai',
  },
  {
    title: 'Animate an existing PNG sprite or JSON blueprint',
    cmd: 'npm run cli -- animate sprite-output/samurai/cyber_samurai_blueprint.json --motion spawn-warp --frames 12 --out sprite-output/warp',
  },
  {
    title: 'Direct screenplay / story into shots & WAV SFX track',
    cmd: 'npm run cli -- direct "Hero sprints into the dungeon, parries a blow, and casts a fireball!" --wav --out sprite-output/cutscene',
  },
  {
    title: 'Pack a directory of PNG frames into Phaser 3 Atlas',
    cmd: 'npm run cli -- pack path/to/frames --atlas-format phaser3 --layout grid --out sprite-output/packed',
  },
  {
    title: 'Start stdio MCP Server (JSON-RPC 2.0)',
    cmd: 'npm run mcp',
  },
];

export function CliMcpModal({
  isOpen,
  onClose,
  onCopyText,
  onImportGeneratedSheet,
}: CliMcpModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('mcp');
  const [tools, setTools] = useState<McpToolMeta[]>([]);
  const [selectedTool, setSelectedTool] = useState<string>('generate_sprite_sheet');
  const [argsJson, setArgsJson] = useState<string>(
    JSON.stringify(DEFAULT_TOOL_PRESETS.generate_sprite_sheet, null, 2)
  );
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultText, setResultText] = useState<string>('');
  const [previewSheet, setPreviewSheet] = useState<{
    pngDataUrl: string;
    frameCount: number;
    name: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    })
      .then((res) => res.json())
      .then((json) => {
        if (!active) return;
        const list = json?.result?.tools;
        if (Array.isArray(list) && list.length > 0) {
          setTools(list.map((t: McpToolMeta) => ({ name: t.name, description: t.description })));
        }
      })
      .catch(() => {
        // Fallback silently if server endpoint unavailable
      });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  const originUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'http://localhost:3000';
  }, []);

  const mcpClientConfigSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            'sprite-wizard': {
              command: 'npm',
              args: ['run', '--silent', 'mcp'],
            },
          },
          httpEndpoint: `${originUrl}/api/mcp`,
        },
        null,
        2
      ),
    [originUrl]
  );

  if (!isOpen) return null;

  const handleSelectTool = (toolName: string) => {
    setSelectedTool(toolName);
    setErrorMsg(null);
    const preset = DEFAULT_TOOL_PRESETS[toolName] ?? {};
    setArgsJson(JSON.stringify(preset, null, 2));
  };

  const handleRunMcpTool = async () => {
    setErrorMsg(null);
    let parsedArgs: Record<string, unknown>;
    try {
      const candidate = JSON.parse(argsJson || '{}');
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        throw new Error('Arguments must be a JSON object.');
      }
      parsedArgs = candidate as Record<string, unknown>;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid JSON arguments.');
      return;
    }

    setRunning(true);
    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: {
            name: selectedTool,
            arguments: parsedArgs,
          },
        }),
      });
      const rpc = (await res.json()) as {
        error?: { message?: string };
        result?: {
          isError?: boolean;
          content?: Array<{ type: string; text?: string; data?: string; mimeType?: string }>;
          structuredContent?: Record<string, unknown>;
        };
      };

      if (rpc.error) {
        setErrorMsg(rpc.error.message || 'MCP request failed.');
        setResultText('');
        return;
      }

      if (rpc.result?.isError) {
        const msg = rpc.result.content?.find((c) => c.type === 'text')?.text || 'Tool returned error.';
        setErrorMsg(msg);
      }

      const structured = rpc.result?.structuredContent;
      if (structured && typeof structured.pngDataUrl === 'string') {
        const frameCount = typeof structured.frameCount === 'number' ? structured.frameCount : 8;
        const name = typeof structured.name === 'string' ? structured.name : 'mcp_sprite';
        setPreviewSheet({
          pngDataUrl: structured.pngDataUrl,
          frameCount,
          name,
        });
      } else {
        setPreviewSheet(null);
      }

      const displayObj = structured
        ? { ...structured, pngDataUrl: structured.pngDataUrl ? '<base64 PNG attached>' : undefined }
        : rpc.result;
      setResultText(JSON.stringify(displayObj, null, 2));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error calling MCP endpoint.');
    } finally {
      setRunning(false);
    }
  };

  const activeToolMeta = tools.find((t) => t.name === selectedTool);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cli-mcp-modal-title"
        className="w-full max-w-4xl bg-[#111622] border border-slate-700/90 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300">
              <Terminal className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 id="cli-mcp-modal-title" className="text-sm font-semibold text-white">
                CLI &amp; Model Context Protocol (MCP)
              </h2>
              <p className="text-[11px] text-slate-400">
                Automate sprite sheets, 33 motion actions, scripts &amp; atlases via terminal or AI MCP clients
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CLI & MCP modal"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation tabs */}
        <div className="px-4 sm:px-5 pt-3 border-b border-slate-800/80">
          <div
            role="tablist"
            aria-label="CLI and MCP sections"
            className="flex flex-wrap sm:inline-flex bg-slate-900 border border-slate-800 rounded-lg p-1 gap-1 mb-3 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'mcp'}
              onClick={() => setActiveTab('mcp')}
              className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 whitespace-nowrap transition ${
                activeTab === 'mcp' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>MCP Playground ({tools.length || 8})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cli'}
              onClick={() => setActiveTab('cli')}
              className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 whitespace-nowrap transition ${
                activeTab === 'cli' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Terminal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>CLI Commands</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'config'}
              onClick={() => setActiveTab('config')}
              className={`px-3 py-1.5 rounded-md font-medium flex items-center gap-1.5 whitespace-nowrap transition ${
                activeTab === 'config' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Plug className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Client Config</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          {activeTab === 'mcp' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Tool selector + JSON args */}
              <div className="lg:col-span-5 space-y-3">
                <label className="block">
                  <span className="text-[11px] text-slate-400">MCP Tool</span>
                  <select
                    aria-label="Select MCP tool"
                    value={selectedTool}
                    onChange={(e) => handleSelectTool(e.target.value)}
                    className="mt-1 w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  >
                    {(tools.length > 0
                      ? tools
                      : Object.keys(DEFAULT_TOOL_PRESETS).map((name) => ({ name, description: '' }))
                    ).map((t) => (
                      <option key={t.name} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>

                {activeToolMeta?.description && (
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {activeToolMeta.description}
                  </p>
                )}

                <label className="block">
                  <span className="text-[11px] text-slate-400">Arguments (JSON)</span>
                  <textarea
                    aria-label="MCP tool JSON arguments"
                    rows={10}
                    value={argsJson}
                    onChange={(e) => setArgsJson(e.target.value)}
                    className="mt-1 w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-xs font-mono-code text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </label>

                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-lg bg-red-950/50 border border-red-700/70 px-3 py-2 text-xs text-red-200"
                  >
                    {errorMsg}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleRunMcpTool}
                  disabled={running}
                  className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition"
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{running ? 'Running MCP Tool...' : 'Run MCP Tool'}</span>
                </button>
              </div>

              {/* Right: Result output + PNG sprite sheet preview */}
              <div className="lg:col-span-7 space-y-3">
                {previewSheet && (
                  <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-200">
                        Generated Sheet · {previewSheet.frameCount} frames
                      </span>
                      <div className="flex items-center gap-2">
                        <a
                          href={previewSheet.pngDataUrl}
                          download={`${previewSheet.name}_sheet.png`}
                          className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] text-slate-200 flex items-center gap-1 transition"
                        >
                          <Download className="w-3 h-3" aria-hidden="true" />
                          <span>PNG</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            onImportGeneratedSheet({
                              pngDataUrl: previewSheet.pngDataUrl,
                              cols: previewSheet.frameCount,
                              rows: 1,
                              name: previewSheet.name,
                            })
                          }
                          className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-[11px] font-semibold text-white flex items-center gap-1 transition"
                        >
                          <Check className="w-3 h-3" aria-hidden="true" />
                          <span>Import to Active Clip</span>
                        </button>
                      </div>
                    </div>
                    <div className="checkerboard rounded-lg border border-slate-800 p-2 overflow-x-auto flex items-center justify-center min-h-20">
                      <img
                        src={previewSheet.pngDataUrl}
                        alt={`Generated ${previewSheet.name} sprite sheet`}
                        className="max-h-32 pixelated"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>JSON-RPC Response</span>
                    {resultText && (
                      <button
                        type="button"
                        onClick={() => onCopyText(resultText, 'Copied MCP output')}
                        className="text-indigo-300 hover:text-indigo-200 flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" aria-hidden="true" />
                        <span>Copy JSON</span>
                      </button>
                    )}
                  </div>
                  <pre className="rounded-lg bg-slate-950 border border-slate-800 p-3 text-[11px] font-mono-code text-slate-200 max-h-72 overflow-auto whitespace-pre-wrap">
                    {resultText || 'Click "Run MCP Tool" to invoke POST /api/mcp live.'}
                  </pre>
                </div>
              </div>
            </div>
          ) : activeTab === 'cli' ? (
            <div className="space-y-3">
              {CLI_EXAMPLES.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white">{item.title}</div>
                    <code className="block mt-1 text-[11px] font-mono-code text-cyan-300 break-all">
                      {item.cmd}
                    </code>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCopyText(item.cmd, `Copied ${item.title}`)}
                    className="shrink-0 self-start sm:self-center px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200 flex items-center gap-1.5 transition"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="text-xs text-slate-300 space-y-1">
                <p>
                  Connect AI coding agents or desktop MCP hosts via stdio (<code className="font-mono-code text-cyan-300">npm run mcp</code>) or HTTP JSON-RPC 2.0 (<code className="font-mono-code text-cyan-300">{originUrl}/api/mcp</code>).
                </p>
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5">
                  <span>MCP Client Configuration Snippet</span>
                  <button
                    type="button"
                    onClick={() => onCopyText(mcpClientConfigSnippet, 'Copied MCP client config')}
                    className="text-indigo-300 hover:text-indigo-200 flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>Copy Config</span>
                  </button>
                </div>
                <pre className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 text-xs font-mono-code text-slate-200 overflow-x-auto">
                  {mcpClientConfigSnippet}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
