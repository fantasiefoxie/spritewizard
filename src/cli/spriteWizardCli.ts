import fs from 'node:fs';
import path from 'node:path';
import type { AtlasFormat, MotionCategory, MotionPresetId, PackingLayout } from '../types/sprite';
import { ANIMATION_STYLES, type AnimationStyleId } from '../utils/animationStyles';
import { encodeAnimatedGif } from '../utils/gifEncoder';
import {
  encodeMonoFloatToWavBytes,
  packHeadlessRgbaFrames,
  rasterizeBlueprintToRgba,
  synthesizeHeadlessMotionSheet,
  type RgbaImage,
} from '../utils/headlessRaster';
import { MOTION_CATEGORIES, MOTION_PRESETS } from '../utils/motionSynthesizer';
import { decodePngToRgba, encodeRgbaToPng } from '../utils/nodePng';
import { parseScreenplayScript, storyProseToFountain } from '../utils/screenplayIngester';
import { choreographStoryPromptOffline } from '../utils/spriteCookAi';
import {
  generateProceduralSpriteFromText,
  normalizeAiSpriteJson,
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
} from '../utils/videoSequencer';
import { startMcpStdioServer } from '../mcp/mcpStdio';

export interface CliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  filesWritten?: string[];
}

export interface CliRunOptions {
  cwd?: string;
}

const VALID_PRESETS = new Set<string>(MOTION_PRESETS.map((p) => p.id));
const VALID_STYLES = new Set<string>(ANIMATION_STYLES.map((s) => s.id));
const VALID_CATEGORIES = new Set<string>(MOTION_CATEGORIES.map((c) => c.id));

/**
 * Normalizes user-supplied CLI paths and confines reads/writes strictly within the workspace directory.
 */
export function resolveConfinedPath(workspaceRoot: string, userPath: string): string {
  const base = path.resolve(workspaceRoot);
  const resolved = path.resolve(base, userPath);
  if (resolved !== base && !resolved.startsWith(base + path.sep)) {
    throw new Error(
      `Refused path outside workspace directory (${base}): "${userPath}"`
    );
  }
  return resolved;
}

interface ParsedCliArgs {
  command: string;
  positionals: string[];
  flags: Record<string, string | boolean>;
}

export function parseCliArgs(argv: string[]): ParsedCliArgs {
  const flags: Record<string, string | boolean> = {};
  const positionals: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok === '--help' || tok === '-h') {
      flags.help = true;
    } else if (tok === '--') {
      continue;
    } else if (tok.startsWith('--')) {
      const eq = tok.indexOf('=');
      if (eq !== -1) {
        flags[tok.slice(2, eq)] = tok.slice(eq + 1);
      } else {
        const key = tok.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('-')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else if (tok.startsWith('-') && tok.length === 2) {
      const key = tok.slice(1);
      const next = argv[i + 1];
      if (next && !next.startsWith('-')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positionals.push(tok);
    }
  }
  const command = (positionals[0] || 'help').toLowerCase();
  return { command, positionals: positionals.slice(1), flags };
}

export function getCliHelpText(): string {
  return [
    'Sprite Wizard CLI — Procedural Sprites, Motion Physics, Script & Audio, Video Timelines & MCP',
    '',
    'Usage:',
    '  sprite-wizard <command> [arguments] [options]',
    '',
    'Commands:',
    '  actions   [--category <cat>] [--json]',
    '            List all 33 sprite activities (8 categories) and 6 studio animation styles.',
    '',
    '  generate  "<prompt>" [--style pixel-16|pixel-24|vector-cel] [--motion <id>]',
    '            [--anim-style pixar-3d|anime-sakuga|spider-verse|retro-arcade|rubberhose|cinematic-noir]',
    '            [--frames 10] [--fps 12] [--scale 2] [--layout row|grid|pot]',
    '            [--atlas-format hash|phaser3|simple] [--gif] [--out <dir>] [--json]',
    '            Generate a sprite, synthesize motion loop frames, and export PNG + Atlas JSON + optional GIF/SVG.',
    '',
    '  animate   <input.png|input.json> [--motion <id>] [--anim-style <style>]',
    '            [--frames 12] [--fps 12] [--gif] [--out <dir>] [--json]',
    '            Animate an existing PNG sprite or blueprint JSON into a packed PNG sheet & atlas.',
    '',
    '  direct    "<story-or-fountain-or-file>" [--fps 12] [--wav] [--out <dir>] [--json]',
    '            Choreograph story/Fountain screenplay into timed motion beats, shots & WAV SFX stem.',
    '',
    '  text-to-video "<prompt>" [--aspect 16:9|9:16|1:1] [--anim-style <style>]',
    '            [--style pixel-16|pixel-24|vector-cel] [--fps 12] [--scale 2] [--wav] [--out <dir>] [--json]',
    '            Generate complete multi-actor sprite sheets, Fountain script, video storyboard & mixed WAV audio.',
    '',
    '  pack      <frames-dir> [--clip run] [--layout row|grid|pot] [--atlas-format hash|phaser3|simple]',
    '            [--padding 2] [--fps 12] [--out <dir>] [--json]',
    '            Pack a directory of PNG frames cleanly into a sprite sheet + engine Atlas JSON.',
    '',
    '  mcp       Start Model Context Protocol (MCP) JSON-RPC 2.0 server over stdio.',
  ].join('\n');
}

function clampNum(raw: string | boolean | undefined, min: number, max: number, fallback: number): number {
  if (typeof raw !== 'string') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
}

export async function runSpriteWizardCli(
  argv: string[],
  options: CliRunOptions = {}
): Promise<CliResult> {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const parsed = parseCliArgs(argv);
  const { command, positionals, flags } = parsed;
  const asJson = Boolean(flags.json);

  if (flags.help || command === 'help' || command === '--help' || command === '-h') {
    return { exitCode: 0, stdout: getCliHelpText() + '\n', stderr: '' };
  }

  try {
    if (command === 'mcp') {
      startMcpStdioServer();
      return { exitCode: 0, stdout: '', stderr: '' };
    }

    if (command === 'actions') {
      const cat = typeof flags.category === 'string' ? flags.category.trim() : '';
      if (cat && !VALID_CATEGORIES.has(cat)) {
        return {
          exitCode: 1,
          stdout: '',
          stderr: `Unknown category "${cat}". Valid categories: ${Array.from(VALID_CATEGORIES).join(', ')}\n`,
        };
      }
      const filtered = cat
        ? MOTION_PRESETS.filter((p) => p.category === (cat as MotionCategory))
        : MOTION_PRESETS;
      if (asJson) {
        return {
          exitCode: 0,
          stdout:
            JSON.stringify(
              { categories: MOTION_CATEGORIES, presets: filtered, styles: ANIMATION_STYLES },
              null,
              2
            ) + '\n',
          stderr: '',
        };
      }
      const lines: string[] = [
        `Sprite Wizard Motion Catalog (${filtered.length} activities across ${MOTION_CATEGORIES.length} categories):`,
        '',
      ];
      for (const category of MOTION_CATEGORIES) {
        const items = filtered.filter((p) => p.category === category.id);
        if (items.length === 0) continue;
        lines.push(`${category.label} [${category.id}]:`);
        for (const p of items) {
          lines.push(`  - ${p.id.padEnd(18)} ${p.label} (${p.defaultFrames}f)`);
        }
      }
      lines.push('', 'Animation Styles:');
      for (const st of ANIMATION_STYLES) {
        lines.push(`  - ${st.id.padEnd(16)} ${st.label}`);
      }
      return { exitCode: 0, stdout: lines.join('\n') + '\n', stderr: '' };
    }

    if (command === 'generate') {
      const prompt = positionals.join(' ').trim();
      if (!prompt) {
        return {
          exitCode: 1,
          stdout: '',
          stderr: 'Missing prompt. Usage: sprite-wizard generate "cyber ninja" [--out outdir]\n',
        };
      }
      const rawStyle = typeof flags.style === 'string' ? flags.style : 'pixel-16';
      const style: TextSpriteStyle =
        rawStyle === 'pixel-24' || rawStyle === 'vector-cel' ? rawStyle : 'pixel-16';
      const blueprint = generateProceduralSpriteFromText(prompt, style);

      const rawMotion = typeof flags.motion === 'string' ? flags.motion.trim() : '';
      if (rawMotion && !VALID_PRESETS.has(rawMotion)) {
        return { exitCode: 1, stdout: '', stderr: `Unknown motion preset "${rawMotion}".\n` };
      }
      const motion: MotionPresetId = (rawMotion as MotionPresetId) || blueprint.recommendedMotion;

      const rawAnimStyle = typeof flags['anim-style'] === 'string' ? flags['anim-style'].trim() : '';
      if (rawAnimStyle && !VALID_STYLES.has(rawAnimStyle)) {
        return { exitCode: 1, stdout: '', stderr: `Unknown anim-style "${rawAnimStyle}".\n` };
      }
      const animStyle: AnimationStyleId = (rawAnimStyle as AnimationStyleId) || 'pixar-3d';

      const frameCount = clampNum(flags.frames, 2, 32, 10);
      const fps = clampNum(flags.fps, 1, 60, 12);
      const scale = clampNum(flags.scale, 1, 8, 2);
      const padding = clampNum(flags.padding, 0, 32, 2);
      const layout: PackingLayout =
        flags.layout === 'grid' || flags.layout === 'pot' ? flags.layout : 'row';
      const atlasFormat: AtlasFormat =
        flags['atlas-format'] === 'phaser3' || flags['atlas-format'] === 'simple'
          ? flags['atlas-format']
          : 'hash';

      const baseRgba = rasterizeBlueprintToRgba(blueprint, scale);
      const sheet = synthesizeHeadlessMotionSheet({
        sourceImage: baseRgba,
        clipName: blueprint.name,
        prefix: blueprint.name,
        preset: motion,
        styleId: animStyle,
        frameCount,
        fps,
        padding,
        layout,
        atlasFormat,
      });

      const outDirInput =
        typeof flags.out === 'string' ? flags.out : `sprite-output/${blueprint.name}`;
      const outDir = resolveConfinedPath(cwd, outDirInput);
      fs.mkdirSync(outDir, { recursive: true });

      const filesWritten: string[] = [];
      const pngPath = path.join(outDir, `${blueprint.name}_sheet.png`);
      fs.writeFileSync(pngPath, encodeRgbaToPng(sheet.sheetRgba, sheet.sheetWidth, sheet.sheetHeight));
      filesWritten.push(path.relative(cwd, pngPath));

      const atlasPath = path.join(outDir, `${blueprint.name}_atlas.json`);
      fs.writeFileSync(atlasPath, JSON.stringify(sheet.atlasJson, null, 2) + '\n', 'utf8');
      filesWritten.push(path.relative(cwd, atlasPath));

      const blueprintPath = path.join(outDir, `${blueprint.name}_blueprint.json`);
      fs.writeFileSync(blueprintPath, JSON.stringify(blueprint, null, 2) + '\n', 'utf8');
      filesWritten.push(path.relative(cwd, blueprintPath));

      if (blueprint.kind === 'vector') {
        const svgPath = path.join(outDir, `${blueprint.name}.svg`);
        fs.writeFileSync(svgPath, blueprint.svgMarkup, 'utf8');
        filesWritten.push(path.relative(cwd, svgPath));
      }

      if (flags.gif) {
        const gifBytes = encodeAnimatedGif(
          sheet.frames.map((f) => ({
            width: f.image.width,
            height: f.image.height,
            rgba: f.image.rgba,
            delayCs: Math.max(2, Math.round((100 / fps) * f.hold)),
          }))
        );
        const gifPath = path.join(outDir, `${blueprint.name}.gif`);
        fs.writeFileSync(gifPath, gifBytes);
        filesWritten.push(path.relative(cwd, gifPath));
      }

      const summary = {
        name: blueprint.name,
        style,
        motion,
        animStyle,
        frameCount: sheet.frameCount,
        fps: sheet.fps,
        sheetSize: { width: sheet.sheetWidth, height: sheet.sheetHeight },
        cellSize: { width: sheet.frameWidth, height: sheet.frameHeight },
        filesWritten,
      };
      return {
        exitCode: 0,
        filesWritten,
        stdout: asJson
          ? JSON.stringify(summary, null, 2) + '\n'
          : `Generated "${blueprint.name}" (${motion} / ${animStyle}, ${sheet.frameCount}f @ ${fps}fps, ${sheet.sheetWidth}x${sheet.sheetHeight}px)\nFiles:\n${filesWritten.map((f) => `  - ${f}`).join('\n')}\n`,
        stderr: '',
      };
    }

    if (command === 'animate') {
      const inputArg = positionals[0];
      if (!inputArg) {
        return {
          exitCode: 1,
          stdout: '',
          stderr: 'Missing input path. Usage: sprite-wizard animate <sprite.png|blueprint.json> [--motion jump-bounce]\n',
        };
      }
      const inPath = resolveConfinedPath(cwd, inputArg);
      if (!fs.existsSync(inPath)) {
        return { exitCode: 1, stdout: '', stderr: `Input file not found: ${inputArg}\n` };
      }

      let sourceImg: RgbaImage;
      let stem = path.basename(inPath, path.extname(inPath));
      if (inPath.toLowerCase().endsWith('.json')) {
        const jsonData = JSON.parse(fs.readFileSync(inPath, 'utf8')) as Record<string, unknown>;
        const bp = normalizeAiSpriteJson(jsonData);
        stem = bp.name || stem;
        sourceImg = rasterizeBlueprintToRgba(bp, clampNum(flags.scale, 1, 8, 2));
      } else {
        sourceImg = decodePngToRgba(fs.readFileSync(inPath));
      }

      const rawMotion = typeof flags.motion === 'string' ? flags.motion.trim() : 'idle-breathe';
      if (!VALID_PRESETS.has(rawMotion)) {
        return { exitCode: 1, stdout: '', stderr: `Unknown motion preset "${rawMotion}".\n` };
      }
      const motion = rawMotion as MotionPresetId;

      const rawAnimStyle = typeof flags['anim-style'] === 'string' ? flags['anim-style'].trim() : 'pixar-3d';
      if (!VALID_STYLES.has(rawAnimStyle)) {
        return { exitCode: 1, stdout: '', stderr: `Unknown anim-style "${rawAnimStyle}".\n` };
      }
      const animStyle = rawAnimStyle as AnimationStyleId;

      const frameCount = clampNum(flags.frames, 2, 32, 12);
      const fps = clampNum(flags.fps, 1, 60, 12);
      const sheet = synthesizeHeadlessMotionSheet({
        sourceImage: sourceImg,
        clipName: stem,
        prefix: `${stem}_${motion}`,
        preset: motion,
        styleId: animStyle,
        frameCount,
        fps,
      });

      const outDir = resolveConfinedPath(
        cwd,
        typeof flags.out === 'string' ? flags.out : `sprite-output/${stem}_${motion}`
      );
      fs.mkdirSync(outDir, { recursive: true });
      const filesWritten: string[] = [];

      const pngPath = path.join(outDir, `${stem}_${motion}_sheet.png`);
      fs.writeFileSync(pngPath, encodeRgbaToPng(sheet.sheetRgba, sheet.sheetWidth, sheet.sheetHeight));
      filesWritten.push(path.relative(cwd, pngPath));

      const atlasPath = path.join(outDir, `${stem}_${motion}_atlas.json`);
      fs.writeFileSync(atlasPath, JSON.stringify(sheet.atlasJson, null, 2) + '\n', 'utf8');
      filesWritten.push(path.relative(cwd, atlasPath));

      if (flags.gif) {
        const gifBytes = encodeAnimatedGif(
          sheet.frames.map((f) => ({
            width: f.image.width,
            height: f.image.height,
            rgba: f.image.rgba,
            delayCs: Math.max(2, Math.round((100 / fps) * f.hold)),
          }))
        );
        const gifPath = path.join(outDir, `${stem}_${motion}.gif`);
        fs.writeFileSync(gifPath, gifBytes);
        filesWritten.push(path.relative(cwd, gifPath));
      }

      const summary = {
        source: path.relative(cwd, inPath),
        motion,
        animStyle,
        frameCount: sheet.frameCount,
        fps,
        sheetSize: { width: sheet.sheetWidth, height: sheet.sheetHeight },
        filesWritten,
      };
      return {
        exitCode: 0,
        filesWritten,
        stdout: asJson
          ? JSON.stringify(summary, null, 2) + '\n'
          : `Animated "${stem}" with ${motion} (${sheet.frameCount}f, ${sheet.sheetWidth}x${sheet.sheetHeight}px)\nFiles:\n${filesWritten.map((f) => `  - ${f}`).join('\n')}\n`,
        stderr: '',
      };
    }

    if (command === 'direct') {
      const input = positionals.join(' ').trim();
      if (!input) {
        return {
          exitCode: 1,
          stdout: '',
          stderr: 'Missing screenplay or story prompt. Usage: sprite-wizard direct "Hero leaps and casts a fireball"\n',
        };
      }
      const fps = clampNum(flags.fps, 1, 60, 12);
      let rawText = input;
      if (input.endsWith('.fountain') || input.endsWith('.txt')) {
        const candidatePath = resolveConfinedPath(cwd, input);
        if (fs.existsSync(candidatePath)) {
          rawText = fs.readFileSync(candidatePath, 'utf8');
        }
      }

      const isRawProse =
        !/^(TITLE:|INT\.|EXT\.|\[SFX:)/m.test(rawText) && !rawText.includes('\n\n');
      const choreo = isRawProse ? choreographStoryPromptOffline(rawText) : null;
      const fountain = choreo ? choreo.script : storyProseToFountain(rawText);
      const parsedScript = parseScreenplayScript(fountain, fps);
      const shots = importScreenplayIntoVideoShots(fountain, [
        { id: 'hero', name: 'hero', frameCount: 10, fps },
      ]);

      const payload = {
        title: parsedScript.title,
        fps,
        beatCount: parsedScript.beats.length,
        shotCount: shots.length,
        suggestedPalette: choreo?.suggestedPalette ?? 'source-lock',
        suggestedStackDepth: choreo?.suggestedStackDepth ?? 0,
        fountainScript: fountain,
        beats: parsedScript.beats,
        shots,
      };

      const filesWritten: string[] = [];
      if (typeof flags.out === 'string' || flags.wav) {
        const outDir = resolveConfinedPath(
          cwd,
          typeof flags.out === 'string' ? flags.out : 'sprite-output/director'
        );
        fs.mkdirSync(outDir, { recursive: true });
        const scriptOut = path.join(outDir, 'screenplay.fountain');
        fs.writeFileSync(scriptOut, fountain + '\n', 'utf8');
        filesWritten.push(path.relative(cwd, scriptOut));

        const planOut = path.join(outDir, 'director_plan.json');
        fs.writeFileSync(planOut, JSON.stringify(payload, null, 2) + '\n', 'utf8');
        filesWritten.push(path.relative(cwd, planOut));

        if (flags.wav) {
          let cursor = 0;
          const sfxEvents = shots.map((s) => {
            const dur = Math.max(0.4, (s.repeatCount * 10) / fps);
            const ev = { timeSec: cursor, kind: s.sfxCue };
            cursor += dur;
            return ev;
          });
          const samples = mixVideoAudioBuffer({
            durationSec: Math.max(1, cursor),
            sampleRate: 22050,
            sfxEvents,
            sfxGain: 0.9,
            voiceGain: 0,
            musicGain: 0,
          });
          const wavPath = path.join(outDir, 'soundtrack_sfx.wav');
          fs.writeFileSync(wavPath, encodeMonoFloatToWavBytes(samples, 22050));
          filesWritten.push(path.relative(cwd, wavPath));
        }
      }

      return {
        exitCode: 0,
        filesWritten,
        stdout: asJson
          ? JSON.stringify({ ...payload, filesWritten }, null, 2) + '\n'
          : `Directed "${parsedScript.title}": ${parsedScript.beats.length} beats -> ${shots.length} Video Studio shots\n${shots.map((s, i) => `  Shot ${i + 1}: ${s.label} [${s.cameraPreset}, ${s.transition || 'cut'}, sfx=${s.sfxCue}]`).join('\n')}\n${filesWritten.length ? `Files:\n${filesWritten.map((f) => `  - ${f}`).join('\n')}\n` : ''}`,
        stderr: '',
      };
    }

    if (command === 'text-to-video') {
      const prompt = positionals.join(' ').trim();
      if (!prompt) {
        return {
          exitCode: 1,
          stdout: '',
          stderr: 'Missing prompt. Usage: sprite-wizard text-to-video "Cyber ninja dodges drone lasers and celebrates!" --wav --out sprite-output/scene\n',
        };
      }

      const rawAspect = typeof flags.aspect === 'string' ? flags.aspect.trim() : 'auto';
      const aspect: VideoAspectPreset | 'auto' =
        rawAspect === '16:9' || rawAspect === '9:16' || rawAspect === '1:1' ? rawAspect : 'auto';

      const rawAnimStyle = typeof flags['anim-style'] === 'string' ? flags['anim-style'].trim() : '';
      if (rawAnimStyle && !VALID_STYLES.has(rawAnimStyle)) {
        return { exitCode: 1, stdout: '', stderr: `Unknown anim-style "${rawAnimStyle}".\n` };
      }
      const animStyle: AnimationStyleId | 'auto' = (rawAnimStyle as AnimationStyleId) || 'auto';

      const rawStyle = typeof flags.style === 'string' ? flags.style : '';
      const spriteStyle: TextSpriteStyle | undefined =
        rawStyle === 'pixel-24' || rawStyle === 'vector-cel' || rawStyle === 'pixel-16'
          ? rawStyle
          : undefined;
      const fps = clampNum(flags.fps, 6, 24, 12);
      const scale = clampNum(flags.scale, 1, 6, 2);

      const plan = buildTextToVideoPlan({
        prompt,
        aspect,
        animationStyle: animStyle,
        spriteStyle,
        fps,
      });

      const outDir = resolveConfinedPath(
        cwd,
        typeof flags.out === 'string' ? flags.out : `sprite-output/${plan.actors[0]?.name || 'video_scene'}`
      );
      fs.mkdirSync(outDir, { recursive: true });
      const filesWritten: string[] = [];

      const actorRgbaCache = new Map(
        plan.actors.map((actor) => [actor.id, rasterizeBlueprintToRgba(actor.blueprint, scale)])
      );

      for (const cp of plan.clipPlans) {
        const sourceImg = actorRgbaCache.get(cp.actorId)!;
        const sheet = synthesizeHeadlessMotionSheet({
          sourceImage: sourceImg,
          clipName: cp.clipName,
          prefix: cp.clipName,
          preset: cp.motionPreset,
          styleId: plan.animationStyle,
          frameCount: cp.frameCount,
          fps: cp.fps,
        });
        const pngPath = path.join(outDir, `${cp.clipName}_sheet.png`);
        fs.writeFileSync(pngPath, encodeRgbaToPng(sheet.sheetRgba, sheet.sheetWidth, sheet.sheetHeight));
        filesWritten.push(path.relative(cwd, pngPath));

        const atlasPath = path.join(outDir, `${cp.clipName}_atlas.json`);
        fs.writeFileSync(atlasPath, JSON.stringify(sheet.atlasJson, null, 2) + '\n', 'utf8');
        filesWritten.push(path.relative(cwd, atlasPath));
      }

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

      const scriptPath = path.join(outDir, 'screenplay.fountain');
      fs.writeFileSync(scriptPath, plan.fountainScript + '\n', 'utf8');
      filesWritten.push(path.relative(cwd, scriptPath));

      const storyboardPath = path.join(outDir, 'video_storyboard.json');
      fs.writeFileSync(
        storyboardPath,
        JSON.stringify(
          {
            title: plan.title,
            aspect: plan.aspect,
            animationStyle: plan.animationStyle,
            backdrop: plan.backdrop,
            particleMode: plan.particleMode,
            durationSec: schedule.totalDurationSec,
            masterFrameCount: schedule.frames.length,
            actors: plan.actors.map((a) => ({
              id: a.id,
              role: a.role,
              name: a.name,
              spritePrompt: a.spritePrompt,
            })),
            shots: plan.shots,
            sfxEvents: schedule.sfxEvents,
          },
          null,
          2
        ) + '\n',
        'utf8'
      );
      filesWritten.push(path.relative(cwd, storyboardPath));

      if (flags.wav !== false) {
        const sampleRate = 22050;
        const bgm = plan.enableBgm ? synthesizeRetroBgmSamples(4.0, sampleRate) : null;
        const samples = mixVideoAudioBuffer({
          durationSec: Math.max(1, schedule.totalDurationSec),
          sampleRate,
          sfxEvents: schedule.sfxEvents,
          sfxGain: 0.9,
          voiceGain: 0,
          musicSamples: bgm,
          musicSampleRate: sampleRate,
          musicGain: bgm ? 0.45 : 0,
        });
        const wavPath = path.join(outDir, 'soundtrack.wav');
        fs.writeFileSync(wavPath, encodeMonoFloatToWavBytes(samples, sampleRate));
        filesWritten.push(path.relative(cwd, wavPath));
      }

      const summary = {
        title: plan.title,
        aspect: plan.aspect,
        animationStyle: plan.animationStyle,
        backdrop: plan.backdrop,
        actors: plan.actors.map((a) => a.name),
        clipCount: plan.clipPlans.length,
        shotCount: plan.shots.length,
        durationSec: schedule.totalDurationSec,
        filesWritten,
      };
      return {
        exitCode: 0,
        filesWritten,
        stdout: asJson
          ? JSON.stringify(summary, null, 2) + '\n'
          : `Text-to-Video "${plan.title}" (${plan.aspect}, ${plan.animationStyle}, ${plan.shots.length} shots, ${schedule.totalDurationSec}s)\nFiles:\n${filesWritten.map((f) => `  - ${f}`).join('\n')}\n`,
        stderr: '',
      };
    }

    if (command === 'pack') {
      const dirArg = positionals[0];
      if (!dirArg) {
        return {
          exitCode: 1,
          stdout: '',
          stderr: 'Missing frames directory. Usage: sprite-wizard pack <frames-dir> [--out outdir]\n',
        };
      }
      const framesDir = resolveConfinedPath(cwd, dirArg);
      if (!fs.existsSync(framesDir) || !fs.statSync(framesDir).isDirectory()) {
        return { exitCode: 1, stdout: '', stderr: `Directory not found: ${dirArg}\n` };
      }

      const pngFiles = fs
        .readdirSync(framesDir)
        .filter((f) => f.toLowerCase().endsWith('.png'))
        .sort();
      if (pngFiles.length === 0) {
        return { exitCode: 1, stdout: '', stderr: `No .png files found in ${dirArg}\n` };
      }

      const clipName = typeof flags.clip === 'string' ? flags.clip : path.basename(framesDir);
      const layout: PackingLayout =
        flags.layout === 'grid' || flags.layout === 'pot' ? flags.layout : 'row';
      const atlasFormat: AtlasFormat =
        flags['atlas-format'] === 'phaser3' || flags['atlas-format'] === 'simple'
          ? flags['atlas-format']
          : 'hash';
      const padding = clampNum(flags.padding, 0, 32, 2);
      const fps = clampNum(flags.fps, 1, 60, 12);

      const loaded = pngFiles.map((file) => ({
        name: path.basename(file, '.png'),
        image: decodePngToRgba(fs.readFileSync(path.join(framesDir, file))),
      }));

      const packed = packHeadlessRgbaFrames({
        frames: loaded,
        clipName,
        prefix: clipName,
        layout,
        atlasFormat,
        padding,
        fps,
      });

      const outDir = resolveConfinedPath(
        cwd,
        typeof flags.out === 'string' ? flags.out : path.join(dirArg, 'packed')
      );
      fs.mkdirSync(outDir, { recursive: true });
      const filesWritten: string[] = [];

      const sheetPath = path.join(outDir, `${clipName}.png`);
      fs.writeFileSync(sheetPath, encodeRgbaToPng(packed.sheetRgba, packed.sheetWidth, packed.sheetHeight));
      filesWritten.push(path.relative(cwd, sheetPath));

      const atlasPath = path.join(outDir, `${clipName}.json`);
      fs.writeFileSync(atlasPath, JSON.stringify(packed.atlasJson, null, 2) + '\n', 'utf8');
      filesWritten.push(path.relative(cwd, atlasPath));

      const summary = {
        clipName,
        frameCount: packed.frameCount,
        sheetSize: { width: packed.sheetWidth, height: packed.sheetHeight },
        cellSize: { width: packed.frameWidth, height: packed.frameHeight },
        filesWritten,
      };
      return {
        exitCode: 0,
        filesWritten,
        stdout: asJson
          ? JSON.stringify(summary, null, 2) + '\n'
          : `Packed ${packed.frameCount} PNG frames into ${packed.sheetWidth}x${packed.sheetHeight}px\nFiles:\n${filesWritten.map((f) => `  - ${f}`).join('\n')}\n`,
        stderr: '',
      };
    }

    return {
      exitCode: 1,
      stdout: '',
      stderr: `Unknown command "${command}". Run "sprite-wizard --help" for usage.\n`,
    };
  } catch (err) {
    return {
      exitCode: 1,
      stdout: '',
      stderr: (err instanceof Error ? err.message : 'CLI error') + '\n',
    };
  }
}

const isDirectEntry =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('spriteWizardCli.ts');

if (isDirectEntry) {
  runSpriteWizardCli(process.argv.slice(2)).then((res) => {
    if (res.stdout) process.stdout.write(res.stdout);
    if (res.stderr) process.stderr.write(res.stderr);
    if (parseCliArgs(process.argv.slice(2)).command !== 'mcp') {
      process.exit(res.exitCode);
    }
  });
}
