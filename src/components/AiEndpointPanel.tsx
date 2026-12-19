import { useState } from 'react';
import {
  AlertTriangle,
  Globe,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  ALLOWED_SECRET_ENV_SLOTS,
  validateCloudEndpointUrl,
  validateLocalLoopbackUrl,
  type AiEndpointConfig,
  type AiEndpointProtocol,
  type SecretEnvSlot,
} from '../utils/aiEndpoints';

interface AiEndpointPanelProps {
  endpoints: AiEndpointConfig[];
  selectedEndpointId: string;
  configuredSecrets: SecretEnvSlot[];
  isLoading: boolean;
  error: string | null;
  onSelectEndpoint: (id: string) => void;
  onAddEndpoint: (endpoint: AiEndpointConfig) => void;
  onDeleteEndpoint: (id: string) => void;
  onGenerateWithEndpoint: () => void;
  onSwitchToLocalForge: () => void;
}

const PROTOCOL_OPTIONS: Array<{ value: AiEndpointProtocol; label: string; defaultUrl: string; defaultModel: string }> = [
  {
    value: 'openai-chat',
    label: 'OpenAI-Compatible Chat (JSON)',
    defaultUrl: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
  },
  {
    value: 'openai-image',
    label: 'OpenAI-Compatible Image Gen',
    defaultUrl: 'https://api.openai.com/v1/images/generations',
    defaultModel: 'gpt-image-1',
  },
  {
    value: 'webhook',
    label: 'Custom JSON / PNG Webhook',
    defaultUrl: 'https://api.example.com/sprite',
    defaultModel: 'custom-v1',
  },
  {
    value: 'ollama-local',
    label: 'Local Ollama (This PC · localhost)',
    defaultUrl: 'http://localhost:11434/api/generate',
    defaultModel: 'llama3.2',
  },
];

export function AiEndpointPanel({
  endpoints,
  selectedEndpointId,
  configuredSecrets,
  isLoading,
  error,
  onSelectEndpoint,
  onAddEndpoint,
  onDeleteEndpoint,
  onGenerateWithEndpoint,
  onSwitchToLocalForge,
}: AiEndpointPanelProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newProtocol, setNewProtocol] = useState<AiEndpointProtocol>('openai-chat');
  const [newUrl, setNewUrl] = useState('https://api.openai.com/v1/chat/completions');
  const [newModel, setNewModel] = useState('gpt-4o-mini');
  const [newSecretSlot, setNewSecretSlot] = useState<SecretEnvSlot>('CUSTOM_AI_API_KEY');
  const [formError, setFormError] = useState<string | null>(null);

  const selected = endpoints.find((e) => e.id === selectedEndpointId) ?? endpoints[0];
  const isSecretReady =
    selected.secretEnvName === 'NONE' ||
    configuredSecrets.includes(selected.secretEnvName);

  const handleProtocolChange = (protocol: AiEndpointProtocol) => {
    setNewProtocol(protocol);
    setFormError(null);
    const meta = PROTOCOL_OPTIONS.find((p) => p.value === protocol);
    if (meta) {
      setNewUrl(meta.defaultUrl);
      setNewModel(meta.defaultModel);
    }
    if (protocol === 'ollama-local') {
      setNewSecretSlot('NONE');
    } else if (newSecretSlot === 'NONE') {
      setNewSecretSlot('CUSTOM_AI_API_KEY');
    }
  };

  const handleSaveNewEndpoint = () => {
    const cleanName = newName.trim();
    if (!cleanName) {
      setFormError('Enter a short display name for this endpoint.');
      return;
    }

    const urlValidation =
      newProtocol === 'ollama-local'
        ? validateLocalLoopbackUrl(newUrl)
        : validateCloudEndpointUrl(newUrl);

    if (!urlValidation.ok) {
      setFormError(urlValidation.error);
      return;
    }

    const created: AiEndpointConfig = {
      id: `custom_${Date.now()}`,
      name: cleanName,
      protocol: newProtocol,
      url: urlValidation.url.toString(),
      model: newModel.trim() || 'default',
      secretEnvName: newProtocol === 'ollama-local' ? 'NONE' : newSecretSlot,
      builtIn: false,
    };

    onAddEndpoint(created);
    setShowAddForm(false);
    setNewName('');
    setFormError(null);
  };

  return (
    <div className="space-y-2.5">
      {/* Endpoint Selector Header */}
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="ai-endpoint-select" className="text-[11px] font-medium text-slate-400">
          AI Provider Endpoint
        </label>
        <button
          type="button"
          onClick={() => {
            setShowAddForm((v) => !v);
            setFormError(null);
          }}
          className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-medium text-cyan-300 flex items-center gap-1 transition"
        >
          <Plus className="w-3 h-3" aria-hidden="true" />
          <span>{showAddForm ? 'Close Form' : 'Add Endpoint'}</span>
        </button>
      </div>

      {/* Endpoint Picker + Delete Custom */}
      <div className="flex items-center gap-1.5">
        <select
          id="ai-endpoint-select"
          value={selected.id}
          onChange={(e) => onSelectEndpoint(e.target.value)}
          className="flex-1 min-w-0 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
        >
          {endpoints.map((ep) => (
            <option key={ep.id} value={ep.id}>
              {ep.name} ({ep.model})
            </option>
          ))}
        </select>
        {!selected.builtIn && (
          <button
            type="button"
            onClick={() => onDeleteEndpoint(selected.id)}
            aria-label={`Delete endpoint ${selected.name}`}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-700 text-rose-300 transition shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Endpoint Info & Secret Status Pill */}
      <div className="rounded-lg bg-slate-900/70 border border-slate-800 px-3 py-2 text-[11px] space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-300 font-mono-code truncate flex items-center gap-1">
            <Globe className="w-3 h-3 text-indigo-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{selected.url}</span>
          </span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 flex items-center gap-1 ${
              isSecretReady
                ? 'bg-emerald-950/80 border border-emerald-700/50 text-emerald-300'
                : 'bg-amber-950/80 border border-amber-700/50 text-amber-200'
            }`}
          >
            <ShieldCheck className="w-2.5 h-2.5" aria-hidden="true" />
            <span>
              {selected.secretEnvName === 'NONE'
                ? 'No Secret Needed'
                : isSecretReady
                ? `${selected.secretEnvName} Ready`
                : `Add ${selected.secretEnvName} in Secrets`}
            </span>
          </span>
        </div>
        {selected.notes && <p className="text-slate-400">{selected.notes}</p>}
      </div>

      {/* Add Custom Endpoint Inline Form */}
      {showAddForm && (
        <div
          data-testid="add-ai-endpoint-form"
          className="rounded-xl bg-slate-950/90 border border-cyan-800/50 p-3 space-y-2.5 text-xs"
        >
          <div className="font-semibold text-cyan-300 text-[11px]">
            Add Custom AI Endpoint
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] text-slate-400">Endpoint Name</span>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Custom Flux / Local Ollama"
                className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-400">Protocol</span>
              <select
                aria-label="Custom endpoint protocol"
                value={newProtocol}
                onChange={(e) => handleProtocolChange(e.target.value as AiEndpointProtocol)}
                className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs text-white focus:border-cyan-500 focus:outline-none"
              >
                {PROTOCOL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-[11px] text-slate-400">Endpoint URL</span>
            <input
              type="url"
              value={newUrl}
              onChange={(e) => {
                setNewUrl(e.target.value);
                setFormError(null);
              }}
              placeholder="https://api.example.com/v1/chat/completions"
              className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs font-mono-code text-white focus:border-cyan-500 focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] text-slate-400">Model ID</span>
              <input
                type="text"
                value={newModel}
                onChange={(e) => setNewModel(e.target.value)}
                placeholder="gpt-4o-mini"
                className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs font-mono-code text-white focus:border-cyan-500 focus:outline-none"
              />
            </label>
            {newProtocol !== 'ollama-local' && (
              <label className="block">
                <span className="text-[11px] text-slate-400">Server Secret Variable</span>
                <select
                  aria-label="Server secret variable"
                  value={newSecretSlot}
                  onChange={(e) => setNewSecretSlot(e.target.value as SecretEnvSlot)}
                  className="mt-1 w-full rounded bg-slate-900 border border-slate-700 px-2 py-1.5 text-xs font-mono-code text-white focus:border-cyan-500 focus:outline-none"
                >
                  {ALLOWED_SECRET_ENV_SLOTS.filter((s) => s !== 'GEMINI_API_KEY').map((slot) => (
                    <option key={slot} value={slot}>
                      {slot === 'NONE' ? 'None (Public Endpoint)' : slot}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {formError && (
            <p role="alert" className="text-[11px] text-rose-300">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setFormError(null);
              }}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveNewEndpoint}
              className="px-3 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-[11px] font-semibold text-white"
            >
              Save Endpoint
            </button>
          </div>
        </div>
      )}

      {/* Generate CTA */}
      <button
        type="button"
        onClick={onGenerateWithEndpoint}
        disabled={isLoading}
        className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-55 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            <span>Designing with {selected.name}...</span>
          </>
        ) : (
          <>
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Design with {selected.name}</span>
          </>
        )}
      </button>

      {/* Transparent Error State */}
      {error && (
        <div
          role="alert"
          data-testid="gemini-sprite-error"
          className="rounded-xl bg-rose-950/50 border border-rose-700/60 p-3 text-xs text-rose-200 space-y-2"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">{error}</p>
          </div>
          <button
            type="button"
            onClick={onSwitchToLocalForge}
            className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-emerald-300 transition"
          >
            Switch to Local Forge (Instant)
          </button>
        </div>
      )}
    </div>
  );
}
