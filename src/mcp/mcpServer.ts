import type {
  AtlasFormat,
  MotionCategory,
  MotionPresetId,
  PackingLayout,
  SnippetTarget,
} from '../types/sprite';
import { ANIMATION_STYLES, type AnimationStyleId } from '../utils/animationStyles';
import { generateEngineSnippet } from '../utils/codeSnippets';
import { encodeAnimatedGif } from '../utils/gifEncoder';
import {
  encodeMonoFloatToWavBytes,
  rasterizeBlueprintToRgba,
  synthesizeHeadlessMotionSheet,
} from '../utils/headlessRaster';
import {
  createDefaultMotionConfig,
  evaluateMotionPose,
  MOTION_CATEGORIES,
  MOTION_PRESETS,
} from '../utils/motionSynthesizer';
import { encodeRgbaToPng } from '../utils/nodePng';
import {
  parseScreenplayScript,
  SCREENPLAY_STARTERS,
  storyProseToFountain,
} from '../utils/screenplayIngester';
import { choreographStoryPromptOffline } from '../utils/spriteCookAi';
import {
  buildAtlasJson,
  computePackingGeometry,
  resolveCellDimensions,
} from '../utils/spritePacking';
import {
  generateProceduralSpriteFromText,
  type TextSpriteStyle,
} from '../utils/textToSprite';
import { buildTextToVideoPlan } from '../utils/textToVideo';
import {
  mixVideoAudioBuffer,
  synthesizeRetroBgmSamples,
} from '../utils/videoAudioMixer';
import {
  buildMasterVideoSchedule,
  importScreenplayIntoVideoShots,
  type VideoAspectPreset,
  VIDEO_ASPECT_OPTIONS,
} from '../utils/videoSequencer';

export const MCP_PROTOCOL_VERSION = '2024-11-05';
export const MCP_SERVER_INFO = {
  name: 'sprite-wizard-mcp',
  version: '1.0.0',
};

export interface JsonRpcRequest {
  jsonrpc?: unknown;
  id?: string | number | null;
  method?: unknown;
  params?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface McpResourceDefinition {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
}

export interface McpPromptDefinition {
  name: string;
  description: string;
  arguments: Array<{
    name: string;
    description: string;
    required?: boolean;
  }>;
}

const VALID_PRESET_IDS = new Set<string>(MOTION_PRESETS.map((p) => p.id));
const VALID_STYLE_IDS = new Set<string>(ANIMATION_STYLES.map((s) => s.id));
const VALID_CATEGORIES = new Set<string>(MOTION_CATEGORIES.map((c) => c.id));

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function asNonEmptyString(val: unknown, maxLen = 16000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'list_motion_catalog',
    description:
      'List Sprite Wizard motion presets across all 8 activity categories and all 6 studio animation style profiles.',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: MOTION_CATEGORIES.map((c) => c.id),
          description: 'Optional category filter (idle, locomotion, aerial, combat, magic, damage, emote, utility).',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'generate_sprite_sheet',
    description:
      'Generate a procedural 2D game sprite from a text description, animate it with Pixar squash/stretch/smear physics, pack it into a PNG sprite sheet + engine Atlas JSON, and optionally output an animated GIF.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'Character, creature, or prop description (e.g. "cyberpunk ninja with katana").',
        },
        style: {
          type: 'string',
          enum: ['pixel-16', 'pixel-24', 'vector-cel'],
          default: 'pixel-16',
        },
        motion: {
          type: 'string',
          description: 'One of the 33 motion preset IDs (auto-inferred from prompt when omitted).',
        },
        animStyle: {
          type: 'string',
          enum: ANIMATION_STYLES.map((s) => s.id),
          default: 'pixar-3d',
        },
        frameCount: { type: 'integer', minimum: 2, maximum: 24, default: 10 },
        fps: { type: 'integer', minimum: 1, maximum: 60, default: 12 },
        scale: { type: 'integer', minimum: 1, maximum: 6, default: 2 },
        layout: { type: 'string', enum: ['row', 'grid', 'pot'], default: 'row' },
        atlasFormat: { type: 'string', enum: ['hash', 'phaser3', 'simple'], default: 'hash' },
        includeGif: { type: 'boolean', default: false },
      },
      required: ['prompt'],
      additionalProperties: false,
    },
  },
  {
    name: 'synthesize_motion_poses',
    description:
      'Evaluate exact frame-by-frame squash/stretch, arc translation, tilt, smear, flash, and hold timing weights for any motion preset and studio animation style.',
    inputSchema: {
      type: 'object',
      properties: {
        preset: {
          type: 'string',
          default: 'jump-bounce',
          description: 'Motion preset ID (see list_motion_catalog).',
        },
        styleId: {
          type: 'string',
          enum: ANIMATION_STYLES.map((s) => s.id),
          default: 'pixar-3d',
        },
        frameCount: { type: 'integer', minimum: 2, maximum: 32, default: 12 },
        intensity: { type: 'number', minimum: 0.25, maximum: 2, default: 1 },
        squashStretch: { type: 'number', minimum: 0, maximum: 1, default: 1 },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'parse_screenplay',
    description:
      'Parse Fountain screenplay text or casual story prose into timed acting beats, matched sprite motion presets, speakers, and SFX cues.',
    inputSchema: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'Fountain script or casual plain-English story prose.',
        },
        fps: { type: 'integer', minimum: 1, maximum: 60, default: 12 },
        autoFormatProse: {
          type: 'boolean',
          default: true,
          description: 'Convert plain narrative prose into structured Fountain before parsing.',
        },
      },
      required: ['text'],
      additionalProperties: false,
    },
  },
  {
    name: 'choreograph_story',
    description:
      'Transform a short story concept into a Fountain animation script, recommended retro palette preset, and 8-direction stack depth note.',
    inputSchema: {
      type: 'object',
      properties: {
        concept: {
          type: 'string',
          description: 'Short creative concept (e.g. "emerald slime dodges laser traps in cyber ruins").',
        },
      },
      required: ['concept'],
      additionalProperties: false,
    },
  },
  {
    name: 'pack_sprite_atlas',
    description:
      'Compute packed sprite sheet geometry, PixiJS/Phaser3/Simple atlas JSON metadata, and ready-to-paste engine code snippets for CSS, Canvas, Phaser 3, PixiJS, Godot 4, or Unity.',
    inputSchema: {
      type: 'object',
      properties: {
        clipName: { type: 'string', default: 'run' },
        prefix: { type: 'string', default: 'sprite' },
        frameCount: { type: 'integer', minimum: 1, maximum: 64, default: 8 },
        cellWidth: { type: 'integer', minimum: 8, maximum: 512, default: 64 },
        cellHeight: { type: 'integer', minimum: 8, maximum: 512, default: 64 },
        padding: { type: 'integer', minimum: 0, maximum: 32, default: 2 },
        fps: { type: 'integer', minimum: 1, maximum: 60, default: 12 },
        layout: { type: 'string', enum: ['row', 'grid', 'pot'], default: 'row' },
        packCols: { type: 'integer', minimum: 1, maximum: 16, default: 4 },
        atlasFormat: { type: 'string', enum: ['hash', 'phaser3', 'simple'], default: 'hash' },
        snippetTarget: {
          type: 'string',
          enum: ['css', 'canvas', 'phaser3', 'pixijs', 'godot4', 'unity'],
          default: 'phaser3',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'build_video_timeline',
    description:
      'Convert a screenplay into multi-shot Video Studio cuts with camera motion, shot transitions, actor entrances, and SFX cues.',
    inputSchema: {
      type: 'object',
      properties: {
        script: {
          type: 'string',
          description: 'Fountain script (or plain prose) for the animated sequence.',
        },
        fps: { type: 'integer', minimum: 1, maximum: 60, default: 12 },
      },
      required: ['script'],
      additionalProperties: false,
    },
  },
  {
    name: 'text_to_video',
    description:
      'Generate a complete multi-actor animated sprite video package from a single prompt: synthesized actor sprite sheets (PNG + Atlas), Fountain script, multi-shot camera timeline, and optional WAV soundtrack.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'Full scene/action story prompt (e.g. "Cyber ninja dodges a drone laser and casts lightning!").',
        },
        aspect: {
          type: 'string',
          enum: ['auto', ...VIDEO_ASPECT_OPTIONS.map((a) => a.id)],
          default: 'auto',
        },
        animStyle: {
          type: 'string',
          enum: ['auto', ...ANIMATION_STYLES.map((s) => s.id)],
          default: 'auto',
        },
        style: {
          type: 'string',
          enum: ['pixel-16', 'pixel-24', 'vector-cel'],
          default: 'pixel-16',
        },
        fps: { type: 'integer', minimum: 6, maximum: 24, default: 12 },
        scale: { type: 'integer', minimum: 1, maximum: 4, default: 2 },
        includeWav: { type: 'boolean', default: false },
      },
      required: ['prompt'],
      additionalProperties: false,
    },
  },
];

export const MCP_RESOURCES: McpResourceDefinition[] = [
  {
    uri: 'sprite-wizard://catalog/motions',
    name: 'Sprite Motion Catalog (33 Activities)',
    description: 'Complete list of all 33 sprite motion presets and 8 categories.',
    mimeType: 'application/json',
  },
  {
    uri: 'sprite-wizard://catalog/styles',
    name: 'Studio Animation Styles',
    description: 'Pixar Feature 3D, Anime Sakuga, Spider-Verse, Retro Arcade, Rubberhose, and Noir profiles.',
    mimeType: 'application/json',
  },
  {
    uri: 'sprite-wizard://examples/screenplay-starters',
    name: 'Screenplay Starter Scripts',
    description: 'Curated Fountain script templates ready for Script & Audio or Video Studio.',
    mimeType: 'application/json',
  },
];

export const MCP_PROMPTS: McpPromptDefinition[] = [
  {
    name: 'create-character-sheet',
    description: 'Generate a character sprite sheet with tailored Pixar motion choreography and engine atlas.',
    arguments: [
      { name: 'character', description: 'Character visual description', required: true },
      { name: 'activity', description: 'Activity or verb (e.g. sprint, cast-spell, parry)', required: false },
    ],
  },
  {
    name: 'direct-cutscene',
    description: 'Draft a Fountain screenplay and convert it into a Video Studio multi-shot timeline.',
    arguments: [
      { name: 'premise', description: 'Short scene premise', required: true },
    ],
  },
];

function toolError(message: string): {
  isError: boolean;
  content: Array<{ type: 'text'; text: string }>;
} {
  return {
    isError: true,
    content: [{ type: 'text', text: message }],
  };
}

export async function callMcpTool(
  name: string,
  rawArgs: Record<string, unknown> = {}
): Promise<{
  isError?: boolean;
  content: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; data: string; mimeType: string }
  >;
  structuredContent?: Record<string, unknown>;
}> {
  if (name === 'list_motion_catalog') {
    const catFilter = asNonEmptyString(rawArgs.category, 32);
    if (catFilter && !VALID_CATEGORIES.has(catFilter)) {
      return toolError(`Unknown category "${catFilter}".`);
    }
    const presets = catFilter
      ? MOTION_PRESETS.filter((p) => p.category === (catFilter as MotionCategory))
      : MOTION_PRESETS;
    const payload = {
      categories: MOTION_CATEGORIES,
      presetCount: presets.length,
      presets,
      animationStyles: ANIMATION_STYLES,
    };
    return {
      content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
      structuredContent: payload,
    };
  }

  if (name === 'generate_sprite_sheet') {
    const prompt = asNonEmptyString(rawArgs.prompt, 500);
    if (!prompt) {
      return toolError('Missing required "prompt" string.');
    }
    const rawStyle = asNonEmptyString(rawArgs.style, 24);
    const style: TextSpriteStyle =
      rawStyle === 'pixel-24' || rawStyle === 'vector-cel' ? rawStyle : 'pixel-16';
    const blueprint = generateProceduralSpriteFromText(prompt, style);

    const rawMotion = asNonEmptyString(rawArgs.motion, 40);
    const motion: MotionPresetId = VALID_PRESET_IDS.has(rawMotion)
      ? (rawMotion as MotionPresetId)
      : blueprint.recommendedMotion;

    const rawAnimStyle = asNonEmptyString(rawArgs.animStyle, 32);
    const animStyle: AnimationStyleId = VALID_STYLE_IDS.has(rawAnimStyle)
      ? (rawAnimStyle as AnimationStyleId)
      : 'pixar-3d';

    const frameCount = clampInt(rawArgs.frameCount, 2, 24, 10);
    const fps = clampInt(rawArgs.fps, 1, 60, 12);
    const scale = clampInt(rawArgs.scale, 1, 6, 2);
    const rawLayout = asNonEmptyString(rawArgs.layout, 12);
    const layout: PackingLayout =
      rawLayout === 'grid' || rawLayout === 'pot' ? rawLayout : 'row';
    const rawAtlasFormat = asNonEmptyString(rawArgs.atlasFormat, 16);
    const atlasFormat: AtlasFormat =
      rawAtlasFormat === 'phaser3' || rawAtlasFormat === 'simple' ? rawAtlasFormat : 'hash';

    const baseRgba = rasterizeBlueprintToRgba(blueprint, scale);
    const packed = synthesizeHeadlessMotionSheet({
      sourceImage: baseRgba,
      clipName: blueprint.name,
      prefix: blueprint.name,
      preset: motion,
      styleId: animStyle,
      frameCount,
      fps,
      layout,
      atlasFormat,
    });

    const pngBytes = encodeRgbaToPng(packed.sheetRgba, packed.sheetWidth, packed.sheetHeight);
    const pngBase64 = Buffer.from(pngBytes).toString('base64');

    let gifBase64: string | undefined;
    if (rawArgs.includeGif === true) {
      const gifBytes = encodeAnimatedGif(
        packed.frames.map((f) => ({
          width: f.image.width,
          height: f.image.height,
          rgba: f.image.rgba,
          delayCs: Math.max(2, Math.round(((100 / fps) * f.hold))),
        }))
      );
      gifBase64 = Buffer.from(gifBytes).toString('base64');
    }

    const summary = {
      name: blueprint.name,
      prompt,
      spriteKind: blueprint.kind,
      style,
      motion,
      animStyle,
      frameCount: packed.frameCount,
      fps: packed.fps,
      cellSize: { width: packed.frameWidth, height: packed.frameHeight },
      sheetSize: { width: packed.sheetWidth, height: packed.sheetHeight },
      atlasJson: packed.atlasJson,
      svgMarkup: blueprint.kind === 'vector' ? blueprint.svgMarkup : undefined,
      gifBase64,
      pngDataUrl: `data:image/png;base64,${pngBase64}`,
    };

    return {
      content: [
        { type: 'text', text: JSON.stringify(summary, null, 2) },
        { type: 'image', data: pngBase64, mimeType: 'image/png' },
      ],
      structuredContent: summary,
    };
  }

  if (name === 'synthesize_motion_poses') {
    const baseCfg = createDefaultMotionConfig();
    const rawPreset = asNonEmptyString(rawArgs.preset, 40);
    if (rawPreset && !VALID_PRESET_IDS.has(rawPreset)) {
      return toolError(`Unknown motion preset "${rawPreset}".`);
    }
    const preset: MotionPresetId = (rawPreset as MotionPresetId) || 'jump-bounce';
    const rawStyle = asNonEmptyString(rawArgs.styleId, 32);
    const styleId: AnimationStyleId = VALID_STYLE_IDS.has(rawStyle)
      ? (rawStyle as AnimationStyleId)
      : 'pixar-3d';
    const frameCount = clampInt(rawArgs.frameCount, 2, 32, 12);
    const intensity =
      typeof rawArgs.intensity === 'number' && Number.isFinite(rawArgs.intensity)
        ? Math.max(0.25, Math.min(2, rawArgs.intensity))
        : 1;
    const squashStretch =
      typeof rawArgs.squashStretch === 'number' && Number.isFinite(rawArgs.squashStretch)
        ? Math.max(0, Math.min(1, rawArgs.squashStretch))
        : 1;

    const poses = Array.from({ length: frameCount }, (_, i) =>
      evaluateMotionPose(i, frameCount, {
        ...baseCfg,
        preset,
        styleId,
        intensity,
        squashStretch,
      })
    );
    const payload = { preset, styleId, frameCount, poses };
    return {
      content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
      structuredContent: payload,
    };
  }

  if (name === 'parse_screenplay') {
    const text = asNonEmptyString(rawArgs.text, 32000);
    if (!text) {
      return toolError('Missing required "text" screenplay or story input.');
    }
    const fps = clampInt(rawArgs.fps, 1, 60, 12);
    const autoFormat = rawArgs.autoFormatProse !== false;
    const normalized =
      autoFormat && !/^(TITLE:|INT\.|EXT\.|\[SFX:)/m.test(text) && !text.includes('\n\n')
        ? storyProseToFountain(text)
        : text;
    const parsed = parseScreenplayScript(normalized, fps);
    return {
      content: [{ type: 'text', text: JSON.stringify(parsed, null, 2) }],
      structuredContent: parsed as unknown as Record<string, unknown>,
    };
  }

  if (name === 'choreograph_story') {
    const concept = asNonEmptyString(rawArgs.concept, 1000);
    if (!concept) {
      return toolError('Missing required "concept" string.');
    }
    const pkg = choreographStoryPromptOffline(concept);
    return {
      content: [{ type: 'text', text: JSON.stringify(pkg, null, 2) }],
      structuredContent: pkg as unknown as Record<string, unknown>,
    };
  }

  if (name === 'pack_sprite_atlas') {
    const clipName = asNonEmptyString(rawArgs.clipName, 64) || 'run';
    const prefix = asNonEmptyString(rawArgs.prefix, 64) || 'sprite';
    const frameCount = clampInt(rawArgs.frameCount, 1, 64, 8);
    const cellW = clampInt(rawArgs.cellWidth, 8, 512, 64);
    const cellH = clampInt(rawArgs.cellHeight, 8, 512, 64);
    const padding = clampInt(rawArgs.padding, 0, 32, 2);
    const fps = clampInt(rawArgs.fps, 1, 60, 12);
    const rawLayout = asNonEmptyString(rawArgs.layout, 12);
    const layout: PackingLayout =
      rawLayout === 'grid' || rawLayout === 'pot' ? rawLayout : 'row';
    const packCols = clampInt(rawArgs.packCols, 1, 16, 4);
    const rawAtlasFormat = asNonEmptyString(rawArgs.atlasFormat, 16);
    const atlasFormat: AtlasFormat =
      rawAtlasFormat === 'phaser3' || rawAtlasFormat === 'simple' ? rawAtlasFormat : 'hash';
    const rawTarget = asNonEmptyString(rawArgs.snippetTarget, 16);
    const validTargets: SnippetTarget[] = ['css', 'canvas', 'phaser3', 'pixijs', 'godot4', 'unity'];
    const snippetTarget: SnippetTarget = validTargets.includes(rawTarget as SnippetTarget)
      ? (rawTarget as SnippetTarget)
      : 'phaser3';

    const dims = resolveCellDimensions([{ width: cellW, height: cellH }], 'custom', cellW, cellH);
    const geom = computePackingGeometry(frameCount, dims.cellWidth, dims.cellHeight, padding, layout, packCols);
    const rects = geom.placements.map((r, i) => ({
      key: `${prefix}_${String(i + 1).padStart(2, '0')}`,
      clipName,
      sourceName: `${prefix}_${i + 1}`,
      x: r.x,
      y: r.y,
      w: r.w,
      h: r.h,
      hold: 1,
      durationMs: Math.round(1000 / fps),
    }));
    const atlasJson = buildAtlasJson({
      rects,
      sheetWidth: geom.sheetWidth,
      sheetHeight: geom.sheetHeight,
      cellWidth: dims.cellWidth,
      cellHeight: dims.cellHeight,
      cols: geom.cols,
      rows: geom.rows,
      padding,
      fps,
      prefix,
      autoTrim: false,
      atlasFormat,
    });
    const snippet = generateEngineSnippet({
      target: snippetTarget,
      prefix,
      clipName,
      fps,
      cellWidth: dims.cellWidth,
      cellHeight: dims.cellHeight,
      sheetWidth: geom.sheetWidth,
      sheetHeight: geom.sheetHeight,
      padding,
      pingPong: false,
      pixelArt: true,
      rects,
    });

    const payload = {
      sheetWidth: geom.sheetWidth,
      sheetHeight: geom.sheetHeight,
      cellWidth: dims.cellWidth,
      cellHeight: dims.cellHeight,
      atlasFormat,
      atlasJson,
      snippetTarget,
      snippet,
    };
    return {
      content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
      structuredContent: payload,
    };
  }

  if (name === 'build_video_timeline') {
    const script = asNonEmptyString(rawArgs.script, 32000);
    if (!script) {
      return toolError('Missing required "script" input.');
    }
    const fps = clampInt(rawArgs.fps, 1, 60, 12);
    const shots = importScreenplayIntoVideoShots(script, [
      { id: 'hero_clip', name: 'hero', frameCount: 10, fps },
    ]);
    const payload = {
      fps,
      shotCount: shots.length,
      shots,
    };
    return {
      content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
      structuredContent: payload,
    };
  }

  if (name === 'text_to_video') {
    const prompt = asNonEmptyString(rawArgs.prompt, 1200);
    if (!prompt) {
      return toolError('Missing required "prompt" scene description.');
    }

    const rawAspect = asNonEmptyString(rawArgs.aspect, 12);
    const aspect: VideoAspectPreset | 'auto' =
      rawAspect === '16:9' || rawAspect === '9:16' || rawAspect === '1:1' ? rawAspect : 'auto';
    const rawAnimStyle = asNonEmptyString(rawArgs.animStyle, 32);
    const animStyle: AnimationStyleId | 'auto' = VALID_STYLE_IDS.has(rawAnimStyle)
      ? (rawAnimStyle as AnimationStyleId)
      : 'auto';
    const rawSpriteStyle = asNonEmptyString(rawArgs.style, 24);
    const spriteStyle: TextSpriteStyle | undefined =
      rawSpriteStyle === 'pixel-24' || rawSpriteStyle === 'vector-cel' || rawSpriteStyle === 'pixel-16'
        ? rawSpriteStyle
        : undefined;
    const fps = clampInt(rawArgs.fps, 6, 24, 12);
    const scale = clampInt(rawArgs.scale, 1, 4, 2);

    const plan = buildTextToVideoPlan({
      prompt,
      aspect,
      animationStyle: animStyle,
      spriteStyle,
      fps,
    });

    const actorRgbaCache = new Map(
      plan.actors.map((actor) => [actor.id, rasterizeBlueprintToRgba(actor.blueprint, scale)])
    );

    const synthesizedClips = plan.clipPlans.map((cp) => {
      const source = actorRgbaCache.get(cp.actorId)!;
      const packed = synthesizeHeadlessMotionSheet({
        sourceImage: source,
        clipName: cp.clipName,
        prefix: cp.clipName,
        preset: cp.motionPreset,
        styleId: plan.animationStyle,
        frameCount: cp.frameCount,
        fps: cp.fps,
      });
      const pngBytes = encodeRgbaToPng(packed.sheetRgba, packed.sheetWidth, packed.sheetHeight);
      const pngBase64 = Buffer.from(pngBytes).toString('base64');
      return {
        clipId: cp.clipId,
        clipName: cp.clipName,
        role: cp.role,
        motionPreset: cp.motionPreset,
        frameCount: packed.frameCount,
        sheetSize: { width: packed.sheetWidth, height: packed.sheetHeight },
        cellSize: { width: packed.frameWidth, height: packed.frameHeight },
        pngBase64,
        atlasJson: packed.atlasJson,
      };
    });

    const schedule = buildMasterVideoSchedule(
      plan.shots,
      plan.clipPlans.map((cp) => ({
        id: cp.clipId,
        name: cp.clipName,
        frameCount: cp.frameCount,
        fps: cp.fps,
      })),
      24,
      plan.animationStyle
    );

    let wavBase64: string | undefined;
    if (rawArgs.includeWav === true) {
      const sampleRate = 22050;
      const bgm = plan.enableBgm ? synthesizeRetroBgmSamples(4.0, sampleRate) : null;
      const mixed = mixVideoAudioBuffer({
        durationSec: Math.max(1, schedule.totalDurationSec),
        sampleRate,
        sfxEvents: schedule.sfxEvents,
        sfxGain: 0.9,
        voiceGain: 0,
        musicSamples: bgm,
        musicSampleRate: sampleRate,
        musicGain: bgm ? 0.45 : 0,
      });
      wavBase64 = Buffer.from(encodeMonoFloatToWavBytes(mixed, sampleRate)).toString('base64');
    }

    const leadPngBase64 = synthesizedClips[0]?.pngBase64;
    const leadFrames = synthesizedClips[0]?.frameCount ?? 8;

    const summary = {
      name: plan.actors[0]?.name || 'video_scene',
      title: plan.title,
      aspect: plan.aspect,
      animationStyle: plan.animationStyle,
      backdrop: plan.backdrop,
      particleMode: plan.particleMode,
      durationSec: schedule.totalDurationSec,
      frameCount: leadFrames,
      masterFrameCount: schedule.frames.length,
      shotCount: plan.shots.length,
      actors: plan.actors.map((a) => ({
        id: a.id,
        role: a.role,
        name: a.name,
        spritePrompt: a.spritePrompt,
      })),
      clipCount: synthesizedClips.length,
      clips: synthesizedClips.map(({ pngBase64: _omit, ...rest }) => rest),
      shots: plan.shots,
      sfxEvents: schedule.sfxEvents,
      fountainScript: plan.fountainScript,
      wavBase64,
      pngDataUrl: leadPngBase64 ? `data:image/png;base64,${leadPngBase64}` : undefined,
    };

    const content: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; data: string; mimeType: string }
    > = [{ type: 'text', text: JSON.stringify(summary, null, 2) }];

    if (leadPngBase64) {
      content.push({ type: 'image', data: leadPngBase64, mimeType: 'image/png' });
    }

    return {
      content,
      structuredContent: summary,
    };
  }

  throw new Error(`TOOL_NOT_FOUND:${name}`);
}

export function readMcpResource(uri: string): {
  contents: Array<{ uri: string; mimeType: string; text: string }>;
} {
  if (uri === 'sprite-wizard://catalog/motions') {
    return {
      contents: [
        {
          uri,
          mimeType: 'application/json',
          text: JSON.stringify(
            { categories: MOTION_CATEGORIES, presets: MOTION_PRESETS },
            null,
            2
          ),
        },
      ],
    };
  }
  if (uri === 'sprite-wizard://catalog/styles') {
    return {
      contents: [
        {
          uri,
          mimeType: 'application/json',
          text: JSON.stringify({ animationStyles: ANIMATION_STYLES }, null, 2),
        },
      ],
    };
  }
  if (uri === 'sprite-wizard://examples/screenplay-starters') {
    return {
      contents: [
        {
          uri,
          mimeType: 'application/json',
          text: JSON.stringify({ starters: SCREENPLAY_STARTERS }, null, 2),
        },
      ],
    };
  }
  throw new Error(`RESOURCE_NOT_FOUND:${uri}`);
}

export function getMcpPrompt(
  name: string,
  args: Record<string, unknown> = {}
): {
  description: string;
  messages: Array<{
    role: 'user';
    content: { type: 'text'; text: string };
  }>;
} {
  if (name === 'create-character-sheet') {
    const character = asNonEmptyString(args.character, 200) || 'crimson cyber knight';
    const activity = asNonEmptyString(args.activity, 60) || 'attack-lunge';
    return {
      description: 'Generate an animated character sprite sheet and engine atlas JSON.',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Use the generate_sprite_sheet tool for character "${character}" with motion "${activity}" in Pixar 3D or Anime Sakuga style, then return the sprite dimensions and atlas JSON keys.`,
          },
        },
      ],
    };
  }

  if (name === 'direct-cutscene') {
    const premise = asNonEmptyString(args.premise, 400) || 'hero sprints across rooftop and casts fireball';
    return {
      description: 'Choreograph a multi-shot animated sprite cutscene from a story premise.',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `First call choreograph_story with concept "${premise}", then pass its Fountain script to build_video_timeline to produce camera moves, shot transitions, and SFX cues.`,
          },
        },
      ],
    };
  }

  throw new Error(`PROMPT_NOT_FOUND:${name}`);
}

export async function handleMcpJsonRpcRequest(
  raw: unknown
): Promise<JsonRpcResponse | null> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Invalid JSON-RPC Request object.' },
    };
  }

  const req = raw as JsonRpcRequest;
  const id =
    req.id === undefined ? null : (req.id as string | number | null);

  if (req.jsonrpc !== '2.0' || typeof req.method !== 'string' || !req.method) {
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32600, message: 'Invalid JSON-RPC 2.0 envelope.' },
    };
  }

  // Notifications have no id and expect no response body
  if (req.method.startsWith('notifications/')) {
    return null;
  }

  const params =
    req.params && typeof req.params === 'object' && !Array.isArray(req.params)
      ? (req.params as Record<string, unknown>)
      : {};

  try {
    switch (req.method) {
      case 'initialize':
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: MCP_PROTOCOL_VERSION,
            capabilities: {
              tools: { listChanged: false },
              resources: { subscribe: false, listChanged: false },
              prompts: { listChanged: false },
            },
            serverInfo: MCP_SERVER_INFO,
          },
        };

      case 'ping':
        return { jsonrpc: '2.0', id, result: {} };

      case 'tools/list':
        return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };

      case 'tools/call': {
        const toolName = asNonEmptyString(params.name, 80);
        if (!toolName) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'Missing required "name" parameter for tools/call.' },
          };
        }
        const toolArgs =
          params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
            ? (params.arguments as Record<string, unknown>)
            : {};
        const result = await callMcpTool(toolName, toolArgs);
        return { jsonrpc: '2.0', id, result };
      }

      case 'resources/list':
        return { jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES } };

      case 'resources/read': {
        const uri = asNonEmptyString(params.uri, 240);
        if (!uri) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'Missing required "uri" parameter for resources/read.' },
          };
        }
        return { jsonrpc: '2.0', id, result: readMcpResource(uri) };
      }

      case 'prompts/list':
        return { jsonrpc: '2.0', id, result: { prompts: MCP_PROMPTS } };

      case 'prompts/get': {
        const promptName = asNonEmptyString(params.name, 80);
        if (!promptName) {
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32602, message: 'Missing required "name" parameter for prompts/get.' },
          };
        }
        const promptArgs =
          params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
            ? (params.arguments as Record<string, unknown>)
            : {};
        return { jsonrpc: '2.0', id, result: getMcpPrompt(promptName, promptArgs) };
      }

      default:
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${req.method}` },
        };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal MCP error';
    if (
      msg.startsWith('TOOL_NOT_FOUND:') ||
      msg.startsWith('RESOURCE_NOT_FOUND:') ||
      msg.startsWith('PROMPT_NOT_FOUND:')
    ) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: msg },
      };
    }
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: msg },
    };
  }
}
