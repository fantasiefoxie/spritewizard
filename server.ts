import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  ALLOWED_SECRET_ENV_SLOTS,
  extractJsonObjectFromLlmText,
  isPrivateOrReservedIp,
  validateCloudEndpointUrl,
  type AiEndpointProtocol,
  type SecretEnvSlot,
} from './src/utils/aiEndpoints.ts';
import {
  inferArchetype,
  inferRecommendedMotion,
  normalizeAiSpriteJson,
  slugifyPromptName,
  type TextSpriteStyle,
} from './src/utils/textToSprite.ts';
import {
  choreographStoryPromptOffline,
  normalizeFountainNewlines,
  type PalettePresetId,
} from './src/utils/spriteCookAi.ts';
import {
  handleMcpJsonRpcRequest,
  MCP_PROMPTS,
  MCP_PROTOCOL_VERSION,
  MCP_RESOURCES,
  MCP_SERVER_INFO,
  MCP_TOOLS,
} from './src/mcp/mcpServer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured in Secrets. Switch to Local Forge for instant offline sprite generation or add GEMINI_API_KEY in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 12000,
    },
  });
}

const PIXEL_SCHEMA = {
  type: 'object',
  properties: {
    name: {
      type: 'string',
      description: 'Short snake_case sprite filename stem (max 3 words).',
    },
    recommendedMotion: {
      type: 'string',
      enum: [
        'idle-breathe',
        'walk-hop',
        'jump-bounce',
        'attack-lunge',
        'float-hover',
        'hit-recoil',
        'victory-hop',
        'turntable-spin',
      ],
      description: 'Best matching Pixar motion preset for this character or prop.',
    },
    summary: {
      type: 'string',
      description: 'One short sentence describing the designed sprite.',
    },
    palette: {
      type: 'array',
      description: 'List of single-character ASCII symbols and their hex colors.',
      items: {
        type: 'object',
        properties: {
          symbol: {
            type: 'string',
            description: 'Single uppercase character (never a period ".").',
          },
          hex: {
            type: 'string',
            description: 'Six-digit hex color string starting with #.',
          },
        },
        required: ['symbol', 'hex'],
      },
    },
    rows: {
      type: 'array',
      description: 'Square grid of strings where "." is transparent.',
      items: { type: 'string' },
    },
  },
  required: ['name', 'recommendedMotion', 'summary', 'palette', 'rows'],
} as const;

const VECTOR_SCHEMA = {
  type: 'object',
  properties: {
    name: {
      type: 'string',
      description: 'Short snake_case sprite filename stem (max 3 words).',
    },
    recommendedMotion: {
      type: 'string',
      enum: [
        'idle-breathe',
        'walk-hop',
        'jump-bounce',
        'attack-lunge',
        'float-hover',
        'hit-recoil',
        'victory-hop',
        'turntable-spin',
      ],
    },
    summary: {
      type: 'string',
      description: 'One short sentence describing the vector sprite.',
    },
    svgMarkup: {
      type: 'string',
      description:
        'Clean standalone <svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">...</svg> with transparent background and bold cel-shaded outlines.',
    },
  },
  required: ['name', 'recommendedMotion', 'summary', 'svgMarkup'],
} as const;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/text-to-sprite', async (req: Request, res: Response) => {
    try {
      const rawPrompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const rawStyle = req.body?.style as TextSpriteStyle | undefined;
      const style: TextSpriteStyle =
        rawStyle === 'pixel-24' || rawStyle === 'vector-cel' ? rawStyle : 'pixel-16';

      if (!rawPrompt) {
        res.status(400).json({ error: 'Please enter a sprite description prompt.' });
        return;
      }

      const ai = createGeminiClient();
      const gridSize = style === 'pixel-24' ? 24 : 16;

      const isVector = style === 'vector-cel';
      const systemInstruction = isVector
        ? [
            'You are a lead 2D game character artist.',
            'Design a crisp, readable 128x128 SVG game sprite on a completely transparent background (NO background rectangle).',
            'Use bold dark outlines (stroke-width 4 to 5), clean rounded shapes, clear silhouette, specular highlights, and vibrant game colors.',
            'Leave ~12px padding inside the 128x128 viewBox so animation squash/stretch never clips.',
          ].join(' ')
        : [
            'You are a master indie pixel artist.',
            `Design an iconic ${gridSize}x${gridSize} pixel art sprite as exactly ${gridSize} rows of ${gridSize} characters each.`,
            'Use "." strictly for transparent background padding around all sides (leave 1-2px margin on outer edges).',
            'Surround the silhouette cleanly with a dark outline symbol (e.g. K) and include shaded midtones, highlights, and expressive eyes/details.',
            'Output 5 to 8 palette entries using single uppercase letters (never ".").',
          ].join(' ');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: `Create a game-ready 2D sprite for: "${rawPrompt}"`,
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: isVector ? VECTOR_SCHEMA : PIXEL_SCHEMA,
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const blueprint = normalizeAiSpriteJson(parsed);
      res.json({ blueprint });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Failed to design sprite via Gemini.';
      const isTimeout =
        rawMsg.toLowerCase().includes('timed out') ||
        (err instanceof Error && err.name.includes('Timeout'));
      const message = isTimeout
        ? 'Gemini AI request timed out. Switch to Local Forge (Instant) for immediate sprite generation.'
        : rawMsg;
      const status = rawMsg.includes('GEMINI_API_KEY') ? 503 : isTimeout ? 504 : 500;
      res.status(status).json({ error: message });
    }
  });

  async function assertPublicDns(hostname: string): Promise<void> {
    const cleanHost = hostname.replace(/^\[|\]$/g, '');
    if (isPrivateOrReservedIp(cleanHost)) {
      throw new Error('Blocked private or loopback IP address.');
    }
    const records = await dns.lookup(cleanHost, { all: true });
    if (!records || records.length === 0) {
      throw new Error('Could not resolve endpoint hostname.');
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new Error('Endpoint resolves to a private or reserved network address.');
      }
    }
  }

  function buildSpriteInstruction(style: TextSpriteStyle): string {
    if (style === 'vector-cel') {
      return [
        'Return ONLY valid JSON with keys: name, recommendedMotion, summary, svgMarkup.',
        'recommendedMotion must be one of: idle-breathe, walk-hop, jump-bounce, attack-lunge, float-hover, hit-recoil, victory-hop, turntable-spin.',
        'svgMarkup must be a standalone <svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">...</svg> sprite on a completely transparent background with bold dark outlines and ~12px margin.',
      ].join(' ');
    }
    const size = style === 'pixel-24' ? 24 : 16;
    return [
      'Return ONLY valid JSON with keys: name, recommendedMotion, summary, palette, rows.',
      'recommendedMotion must be one of: idle-breathe, walk-hop, jump-bounce, attack-lunge, float-hover, hit-recoil, victory-hop, turntable-spin.',
      `rows must be an array of ${size} strings each of length ${size} using "." for transparent pixels and uppercase symbols (never ".") with dark outline.`,
      'palette must be an array of objects { "symbol": "K", "hex": "#111827" } matching every non-dot symbol in rows.',
    ].join(' ');
  }

  app.get('/api/ai-endpoints/status', (_req: Request, res: Response) => {
    const configuredSecrets = ALLOWED_SECRET_ENV_SLOTS.filter(
      (slot) => slot === 'NONE' || Boolean(process.env[slot]?.trim())
    );
    res.json({ configuredSecrets });
  });

  app.get('/api/mcp/info', (_req: Request, res: Response) => {
    res.json({
      protocolVersion: MCP_PROTOCOL_VERSION,
      serverInfo: MCP_SERVER_INFO,
      tools: MCP_TOOLS,
      resources: MCP_RESOURCES,
      prompts: MCP_PROMPTS,
    });
  });

  app.post('/api/mcp', async (req: Request, res: Response) => {
    try {
      const response = await handleMcpJsonRpcRequest(req.body);
      if (response === null) {
        res.status(202).end();
        return;
      }
      res.json(response);
    } catch (err) {
      res.status(500).json({
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32603,
          message: err instanceof Error ? err.message : 'Internal MCP error',
        },
      });
    }
  });

  app.post('/api/custom-sprite-endpoint', async (req: Request, res: Response) => {
    try {
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      const rawStyle = req.body?.style as TextSpriteStyle | undefined;
      const style: TextSpriteStyle =
        rawStyle === 'pixel-24' || rawStyle === 'vector-cel' ? rawStyle : 'pixel-16';
      const protocol = req.body?.protocol as AiEndpointProtocol | undefined;
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const model = typeof req.body?.model === 'string' ? req.body.model.trim() : '';
      const secretEnvName = (req.body?.secretEnvName as SecretEnvSlot | undefined) ?? 'NONE';

      if (!prompt) {
        res.status(400).json({ error: 'Please enter a sprite description prompt.' });
        return;
      }
      if (protocol !== 'openai-chat' && protocol !== 'openai-image' && protocol !== 'webhook') {
        res.status(400).json({ error: 'Unsupported server proxy endpoint protocol.' });
        return;
      }
      if (!ALLOWED_SECRET_ENV_SLOTS.includes(secretEnvName)) {
        res.status(400).json({ error: 'Invalid server secret variable selection.' });
        return;
      }

      const urlCheck = validateCloudEndpointUrl(rawUrl);
      if (!urlCheck.ok) {
        res.status(400).json({ error: urlCheck.error });
        return;
      }

      let authToken: string | undefined;
      if (secretEnvName !== 'NONE') {
        authToken = process.env[secretEnvName]?.trim();
        if (!authToken) {
          res.status(503).json({
            error: `Secret "${secretEnvName}" is not configured. Add it in Settings > Secrets to use this endpoint, or switch to Local Forge.`,
          });
          return;
        }
      }

      await assertPublicDns(urlCheck.url.hostname);

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'User-Agent': 'aistudio-build',
      };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const size = style === 'vector-cel' ? 128 : style === 'pixel-24' ? 24 : 16;
      let payloadBody: Record<string, unknown>;

      if (protocol === 'openai-chat') {
        payloadBody = {
          model: model || 'gpt-4o-mini',
          temperature: 0.7,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: buildSpriteInstruction(style) },
            { role: 'user', content: `Design a 2D game sprite for: "${prompt}"` },
          ],
        };
      } else if (protocol === 'openai-image') {
        payloadBody = {
          model: model || 'gpt-image-1',
          prompt: `Single centered 2D game sprite, ${
            style === 'vector-cel' ? 'clean cel-shaded vector game art' : `${size}x${size} pixel art`
          }, ${prompt}, clean silhouette, isolated on transparent background, no text or grid.`,
          n: 1,
          size: '1024x1024',
          response_format: 'b64_json',
        };
      } else {
        payloadBody = {
          prompt,
          style,
          model: model || undefined,
          width: size,
          height: size,
        };
      }

      const upstream = await fetch(urlCheck.url.toString(), {
        method: 'POST',
        headers,
        body: JSON.stringify(payloadBody),
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });

      const contentType = upstream.headers.get('content-type') || '';
      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
          error: `Upstream endpoint returned HTTP ${upstream.status}${
            errText ? `: ${errText.slice(0, 180)}` : ''
          }`,
        });
        return;
      }

      if (contentType.startsWith('image/')) {
        const arrBuf = await upstream.arrayBuffer();
        const b64 = Buffer.from(arrBuf).toString('base64');
        const mime = contentType.split(';')[0].trim();
        const archetype = inferArchetype(prompt);
        const blueprint = normalizeAiSpriteJson({
          name: slugifyPromptName(prompt),
          recommendedMotion: inferRecommendedMotion(prompt, archetype),
          dataUrl: `data:${mime};base64,${b64}`,
          width: 128,
          height: 128,
          summary: `Generated raster sprite (${model || urlCheck.url.hostname})`,
        });
        res.json({ blueprint });
        return;
      }

      const json = (await upstream.json()) as Record<string, unknown>;

      if (protocol === 'openai-chat') {
        const choices = Array.isArray(json.choices) ? json.choices : [];
        const first = choices[0] as { message?: { content?: unknown } } | undefined;
        const text = typeof first?.message?.content === 'string' ? first.message.content : '';
        if (!text) {
          res.status(502).json({ error: 'Upstream chat endpoint returned empty message content.' });
          return;
        }
        const parsed = extractJsonObjectFromLlmText(text);
        const blueprint = normalizeAiSpriteJson(parsed);
        res.json({ blueprint });
        return;
      }

      if (protocol === 'openai-image') {
        const dataArr = Array.isArray(json.data) ? json.data : [];
        const first = dataArr[0] as { b64_json?: unknown; url?: unknown } | undefined;
        if (typeof first?.b64_json === 'string' && first.b64_json.length > 0) {
          const archetype = inferArchetype(prompt);
          const blueprint = normalizeAiSpriteJson({
            name: slugifyPromptName(prompt),
            recommendedMotion: inferRecommendedMotion(prompt, archetype),
            dataUrl: `data:image/png;base64,${first.b64_json}`,
            width: 128,
            height: 128,
            summary: `Generated raster image (${model || 'OpenAI Image'})`,
          });
          res.json({ blueprint });
          return;
        }
        res.status(502).json({
          error: 'Image endpoint did not return base64 image data (b64_json).',
        });
        return;
      }

      // Generic webhook response: accepts { blueprint }, { imageBase64 }, { dataUrl }, or raw blueprint fields
      const candidate = (json.blueprint && typeof json.blueprint === 'object'
        ? json.blueprint
        : json) as Record<string, unknown>;
      if (typeof candidate.imageBase64 === 'string' && !candidate.dataUrl) {
        candidate.dataUrl = `data:image/png;base64,${candidate.imageBase64}`;
      }
      const blueprint = normalizeAiSpriteJson(candidate);
      res.json({ blueprint });
    } catch (err) {
      const rawMsg =
        err instanceof Error ? err.message : 'Could not reach custom AI endpoint.';
      const isTimeout =
        rawMsg.toLowerCase().includes('timed out') ||
        (err instanceof Error && (err.name.includes('Timeout') || err.name === 'AbortError'));
      res.status(isTimeout ? 504 : 500).json({
        error: isTimeout
          ? 'Custom AI endpoint timed out. Switch to Local Forge (Instant) or verify the endpoint.'
          : rawMsg,
      });
    }
  });

  app.post('/api/ai-direct', async (req: Request, res: Response) => {
    const rawConcept = typeof req.body?.concept === 'string' ? req.body.concept.trim() : '';
    const protocol = (req.body?.protocol as AiEndpointProtocol | undefined) ?? 'gemini';
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const model = typeof req.body?.model === 'string' ? req.body.model.trim() : '';
    const secretEnvName = (req.body?.secretEnvName as SecretEnvSlot | undefined) ?? 'NONE';

    if (!rawConcept) {
      res.status(400).json({ error: 'Enter a scene prompt or story line to direct.' });
      return;
    }

    const fallbackPkg = choreographStoryPromptOffline(rawConcept);
    const validPalettes: PalettePresetId[] = [
      'none',
      'source-lock',
      'pico8',
      'endesga16',
      'dmg',
      'cyber-neon',
    ];

    const normalizePackage = (raw: Record<string, unknown>) => {
      const scriptRaw =
        typeof raw.script === 'string' && raw.script.trim().length > 0
          ? normalizeFountainNewlines(raw.script)
          : fallbackPkg.script;
      const script = scriptRaw || fallbackPkg.script;
      const pal =
        typeof raw.suggestedPalette === 'string' &&
        validPalettes.includes(raw.suggestedPalette as PalettePresetId)
          ? (raw.suggestedPalette as PalettePresetId)
          : fallbackPkg.suggestedPalette;
      const stack =
        typeof raw.suggestedStackDepth === 'number'
          ? Math.max(0, Math.min(16, Math.round(raw.suggestedStackDepth)))
          : fallbackPkg.suggestedStackDepth;
      const notes =
        typeof raw.notes === 'string' && raw.notes.trim().length > 0
          ? raw.notes.trim()
          : fallbackPkg.notes;
      return { script, suggestedPalette: pal, suggestedStackDepth: stack, notes };
    };

    try {
      const systemPrompt = [
        'You are a lead 2D sprite animation director (SpriteCook & Pixar kinetic timing).',
        'Return ONLY JSON with keys: script, suggestedPalette, suggestedStackDepth, notes.',
        'script MUST use actual \\n newline separators between every block: TITLE:, INT./EXT. header, blank line, action beat with strong motion verbs (leaps/slashes/spins/recoils), ALL-CAPS SPEAKER on its own line, (parenthetical) on the next line, dialogue on the next line, and [SFX: ...] on its own line.',
        'suggestedPalette must be one of: source-lock, pico8, endesga16, dmg, cyber-neon.',
        'suggestedStackDepth must be an integer 0..16 (use 8 for spinning/3D-stack/top-down objects, 0 for side-view characters).',
      ].join(' ');

      if (protocol === 'gemini' && process.env.GEMINI_API_KEY?.trim()) {
        const ai = createGeminiClient();
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          system_instruction: systemPrompt,
          input: `Direct a short animated sprite sequence from: "${rawConcept}"`,
          generation_config: { thinking_level: 'minimal' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                script: { type: 'string' },
                suggestedPalette: { type: 'string' },
                suggestedStackDepth: { type: 'number' },
                notes: { type: 'string' },
              },
              required: ['script', 'suggestedPalette', 'suggestedStackDepth', 'notes'],
            },
          },
        });
        const text = interaction.output_text?.trim();
        if (text) {
          res.json({
            package: normalizePackage(JSON.parse(text)),
            source: 'gemini-helium',
          });
          return;
        }
      }

      if (protocol === 'openai-chat' && rawUrl && ALLOWED_SECRET_ENV_SLOTS.includes(secretEnvName)) {
        const authToken =
          secretEnvName === 'NONE' ? undefined : process.env[secretEnvName]?.trim();
        if (secretEnvName === 'NONE' || authToken) {
          const urlCheck = validateCloudEndpointUrl(rawUrl);
          if (urlCheck.ok) {
            await assertPublicDns(urlCheck.url.hostname);
            const headers: Record<string, string> = {
              'Content-Type': 'application/json',
              'User-Agent': 'aistudio-build',
            };
            if (authToken) headers.Authorization = `Bearer ${authToken}`;
            const upstream = await fetch(urlCheck.url.toString(), {
              method: 'POST',
              headers,
              body: JSON.stringify({
                model: model || 'gpt-4o-mini',
                temperature: 0.7,
                response_format: { type: 'json_object' },
                messages: [
                  { role: 'system', content: systemPrompt },
                  { role: 'user', content: `Direct a short animated sprite sequence from: "${rawConcept}"` },
                ],
              }),
              redirect: 'error',
              signal: AbortSignal.timeout(12000),
            });
            if (upstream.ok) {
              const json = (await upstream.json()) as {
                choices?: Array<{ message?: { content?: string } }>;
              };
              const content = json.choices?.[0]?.message?.content;
              if (content) {
                const parsed = extractJsonObjectFromLlmText(content) as Record<string, unknown>;
                res.json({
                  package: normalizePackage(parsed),
                  source: model || urlCheck.url.hostname,
                });
                return;
              }
            }
          }
        }
      }

      // Zero-key / offline graceful result
      res.json({ package: fallbackPkg, source: 'studio-choreographer' });
    } catch {
      res.json({ package: fallbackPkg, source: 'studio-choreographer' });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sprite Wizard server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Sprite Wizard server:', err);
  process.exit(1);
});
