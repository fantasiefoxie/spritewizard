export type AiEndpointProtocol =
  | 'gemini'
  | 'openai-chat'
  | 'openai-image'
  | 'webhook'
  | 'ollama-local';

export type SecretEnvSlot =
  | 'NONE'
  | 'GEMINI_API_KEY'
  | 'OPENAI_API_KEY'
  | 'OPENROUTER_API_KEY'
  | 'GROQ_API_KEY'
  | 'TOGETHER_API_KEY'
  | 'CUSTOM_AI_API_KEY';

export const ALLOWED_SECRET_ENV_SLOTS: readonly SecretEnvSlot[] = [
  'NONE',
  'GEMINI_API_KEY',
  'OPENAI_API_KEY',
  'OPENROUTER_API_KEY',
  'GROQ_API_KEY',
  'TOGETHER_API_KEY',
  'CUSTOM_AI_API_KEY',
] as const;

export interface AiEndpointConfig {
  id: string;
  name: string;
  protocol: AiEndpointProtocol;
  url: string;
  model: string;
  secretEnvName: SecretEnvSlot;
  builtIn?: boolean;
  notes?: string;
}

export const BUILTIN_AI_ENDPOINTS: AiEndpointConfig[] = [
  {
    id: 'gemini-helium',
    name: 'Gemini AI Architect',
    protocol: 'gemini',
    url: '/api/text-to-sprite',
    model: 'gemini-helium',
    secretEnvName: 'GEMINI_API_KEY',
    builtIn: true,
    notes: 'Structured JSON pixel/SVG blueprint via @google/genai',
  },
  {
    id: 'openai-chat',
    name: 'OpenAI Chat JSON',
    protocol: 'openai-chat',
    url: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    secretEnvName: 'OPENAI_API_KEY',
    builtIn: true,
    notes: 'OpenAI structured JSON sprite grids & SVGs',
  },
  {
    id: 'openai-image',
    name: 'OpenAI Image Gen',
    protocol: 'openai-image',
    url: 'https://api.openai.com/v1/images/generations',
    model: 'gpt-image-1',
    secretEnvName: 'OPENAI_API_KEY',
    builtIn: true,
    notes: 'Raster PNG sprite generation (transparent background)',
  },
  {
    id: 'openrouter-chat',
    name: 'OpenRouter',
    protocol: 'openai-chat',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'openai/gpt-4o-mini',
    secretEnvName: 'OPENROUTER_API_KEY',
    builtIn: true,
    notes: 'Route to Claude, DeepSeek, Qwen, or Llama models',
  },
  {
    id: 'groq-chat',
    name: 'Groq Fast Inference',
    protocol: 'openai-chat',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'llama-3.3-70b-versatile',
    secretEnvName: 'GROQ_API_KEY',
    builtIn: true,
    notes: 'Sub-second Llama sprite blueprint generation',
  },
  {
    id: 'together-chat',
    name: 'Together AI',
    protocol: 'openai-chat',
    url: 'https://api.together.xyz/v1/chat/completions',
    model: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    secretEnvName: 'TOGETHER_API_KEY',
    builtIn: true,
    notes: 'Open-weights JSON sprite architect',
  },
  {
    id: 'ollama-local',
    name: 'Local Ollama (This PC)',
    protocol: 'ollama-local',
    url: 'http://localhost:11434/api/generate',
    model: 'llama3.2',
    secretEnvName: 'NONE',
    builtIn: true,
    notes: 'Runs directly from your browser to local Ollama (CORS enabled)',
  },
];

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const oct = Number(part);
    if (oct < 0 || oct > 255) return null;
    num = (num << 8) | oct;
  }
  return num >>> 0;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').toLowerCase();

  // Check IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (clean.startsWith('::ffff:')) {
    const mapped = clean.slice('::ffff:'.length);
    if (mapped.includes('.')) {
      return isPrivateOrReservedIp(mapped);
    }
  }

  const v4 = ipv4ToInt(clean);
  if (v4 !== null) {
    const b1 = (v4 >>> 24) & 0xff;
    const b2 = (v4 >>> 16) & 0xff;
    if (b1 === 0) return true; // 0.0.0.0/8
    if (b1 === 10) return true; // 10.0.0.0/8
    if (b1 === 100 && b2 >= 64 && b2 <= 127) return true; // 100.64.0.0/10 CGNAT
    if (b1 === 127) return true; // 127.0.0.0/8 loopback
    if (b1 === 169 && b2 === 254) return true; // 169.254.0.0/16 link-local / metadata
    if (b1 === 172 && b2 >= 16 && b2 <= 31) return true; // 172.16.0.0/12
    if (b1 === 192 && b2 === 168) return true; // 192.168.0.0/16
    if (b1 >= 224) return true; // multicast / reserved
    return false;
  }

  // IPv6 checks
  if (clean.includes(':')) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true; // ULA fc00::/7
    if (clean.startsWith('fe8') || clean.startsWith('fe9') || clean.startsWith('fea') || clean.startsWith('feb')) {
      return true; // fe80::/10 link-local
    }
    return false;
  }

  return false;
}

export function isDisallowedHostname(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return true;
  }
  return isPrivateOrReservedIp(host);
}

export function validateCloudEndpointUrl(
  rawUrl: string
): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please enter an endpoint URL.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid URL starting with https://.' };
  }
  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: 'Cloud endpoints must use HTTPS (or select Local Ollama for localhost HTTP).',
    };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Embedded credentials in URLs are not allowed.' };
  }
  if (isDisallowedHostname(parsed.hostname)) {
    return {
      ok: false,
      error: 'Private, loopback, and internal network addresses are blocked for cloud proxy endpoints.',
    };
  }
  return { ok: true, url: parsed };
}

export function validateLocalLoopbackUrl(
  rawUrl: string
): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid local URL like http://localhost:11434/api/generate.' };
  }
  if (parsed.protocol !== 'http:') {
    return { ok: false, error: 'Local Ollama/LM Studio endpoints must use http://.' };
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'localhost' && host !== '127.0.0.1') {
    return {
      ok: false,
      error: 'Local model mode only permits localhost or 127.0.0.1.',
    };
  }
  return { ok: true, url: parsed };
}

export function extractJsonObjectFromLlmText(rawText: string): unknown {
  const stripped = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(stripped);
  } catch {
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(stripped.slice(start, end + 1));
    }
    throw new Error('Model response did not contain valid JSON.');
  }
}

const CUSTOM_ENDPOINTS_STORAGE_KEY = 'sprite_wizard_custom_ai_endpoints_v1';

export function loadCustomEndpointsFromStorage(): AiEndpointConfig[] {
  try {
    const raw = localStorage.getItem(CUSTOM_ENDPOINTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AiEndpointConfig =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof item.id === 'string' &&
            typeof item.name === 'string' &&
            typeof item.url === 'string' &&
            typeof item.protocol === 'string' &&
            ALLOWED_SECRET_ENV_SLOTS.includes(item.secretEnvName)
        )
    );
  } catch {
    return [];
  }
}

export function saveCustomEndpointsToStorage(list: AiEndpointConfig[]): void {
  try {
    localStorage.setItem(CUSTOM_ENDPOINTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}
