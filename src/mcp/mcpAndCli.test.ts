import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { handleMcpJsonRpcRequest, MCP_TOOLS } from './mcpServer';
import { resolveConfinedPath, runSpriteWizardCli } from '../cli/spriteWizardCli';
import { decodePngToRgba } from '../utils/nodePng';

test('MCP server handles initialize, tools/list, tools/call generate_sprite_sheet, resources, prompts, and errors', async () => {
  const initRes = await handleMcpJsonRpcRequest({
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {},
  });
  assert.equal(initRes?.error, undefined);
  assert.equal((initRes?.result as { serverInfo: { name: string } }).serverInfo.name, 'sprite-wizard-mcp');

  const notifyRes = await handleMcpJsonRpcRequest({
    jsonrpc: '2.0',
    method: 'notifications/initialized',
  });
  assert.equal(notifyRes, null);

  const listRes = await handleMcpJsonRpcRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  const listedTools = (listRes?.result as { tools: unknown[] }).tools;
  assert.equal(listedTools.length, MCP_TOOLS.length);
  assert.equal(listedTools.length, 8);

  const genRes = await handleMcpJsonRpcRequest({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: {
      name: 'generate_sprite_sheet',
      arguments: {
        prompt: 'emerald ninja slime',
        motion: 'double-flip',
        animStyle: 'anime-sakuga',
        frameCount: 6,
        fps: 12,
        includeGif: true,
      },
    },
  });
  assert.equal(genRes?.error, undefined);
  const genOut = genRes?.result as {
    content: Array<{ type: string; data?: string; mimeType?: string }>;
    structuredContent: {
      frameCount: number;
      motion: string;
      gifBase64?: string;
      atlasJson: { frames: Record<string, unknown> };
    };
  };
  assert.equal(genOut.structuredContent.frameCount, 6);
  assert.equal(genOut.structuredContent.motion, 'double-flip');
  assert.ok(genOut.structuredContent.gifBase64 && genOut.structuredContent.gifBase64.length > 50);
  const imgBlock = genOut.content.find((c) => c.type === 'image');
  assert.equal(imgBlock?.mimeType, 'image/png');
  const pngBuf = Buffer.from(imgBlock!.data!, 'base64');
  const decoded = decodePngToRgba(pngBuf);
  assert.ok(decoded.width > 100 && decoded.height > 20);

  const timelineRes = await handleMcpJsonRpcRequest({
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: {
      name: 'build_video_timeline',
      arguments: {
        script: 'Hero sprints toward the gate.\n\nWizard casts a fireball!',
        fps: 12,
      },
    },
  });
  const timelineOut = (timelineRes?.result as { structuredContent: { shotCount: number } }).structuredContent;
  assert.equal(timelineOut.shotCount, 2);

  const ttvRes = await handleMcpJsonRpcRequest({
    jsonrpc: '2.0',
    id: 41,
    method: 'tools/call',
    params: {
      name: 'text_to_video',
      arguments: {
        prompt: 'Emerald slime hops across a meadow and celebrates!',
        includeWav: true,
      },
    },
  });
  assert.equal(ttvRes?.error, undefined);
  const ttvOut = (
    ttvRes?.result as {
      structuredContent: {
        backdrop: string;
        shotCount: number;
        clipCount: number;
        wavBase64?: string;
        pngDataUrl?: string;
      };
    }
  ).structuredContent;
  assert.equal(ttvOut.backdrop, 'pixel-meadow');
  assert.ok(ttvOut.shotCount >= 2);
  assert.ok(ttvOut.clipCount >= 1);
  assert.ok(ttvOut.wavBase64 && ttvOut.wavBase64.length > 100);
  assert.ok(ttvOut.pngDataUrl?.startsWith('data:image/png;base64,'));

  const readRes = await handleMcpJsonRpcRequest({
    jsonrpc: '2.0',
    id: 5,
    method: 'resources/read',
    params: { uri: 'sprite-wizard://catalog/motions' },
  });
  assert.ok((readRes?.result as { contents: Array<{ text: string }> }).contents[0].text.includes('double-flip'));

  const promptRes = await handleMcpJsonRpcRequest({
    jsonrpc: '2.0',
    id: 6,
    method: 'prompts/get',
    params: { name: 'create-character-sheet', arguments: { character: 'knight' } },
  });
  assert.ok((promptRes?.result as { messages: Array<{ content: { text: string } }> }).messages[0].content.text.includes('knight'));

  const badMethod = await handleMcpJsonRpcRequest({ jsonrpc: '2.0', id: 7, method: 'unknown/method' });
  assert.equal(badMethod?.error?.code, -32601);

  const badTool = await handleMcpJsonRpcRequest({
    jsonrpc: '2.0',
    id: 8,
    method: 'tools/call',
    params: { name: 'missing_tool', arguments: {} },
  });
  assert.equal(badTool?.error?.code, -32602);
});

test('CLI commands execute generate, animate, direct, pack, actions, and enforce path confinement', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sprite-wizard-cli-'));
  try {
    assert.throws(() => resolveConfinedPath(tmpRoot, '../outside.png'), /Refused path outside/);

    const actionsRes = await runSpriteWizardCli(['actions', '--category', 'magic', '--json'], { cwd: tmpRoot });
    assert.equal(actionsRes.exitCode, 0);
    const actionsJson = JSON.parse(actionsRes.stdout) as { presets: Array<{ id: string }> };
    assert.equal(actionsJson.presets.length, 4);

    const genRes = await runSpriteWizardCli(
      ['generate', 'cyan cyber ranger', '--motion', 'bow-shoot', '--frames', '6', '--gif', '--out', 'out/ranger', '--json'],
      { cwd: tmpRoot }
    );
    assert.equal(genRes.exitCode, 0, genRes.stderr);
    const genJson = JSON.parse(genRes.stdout) as { filesWritten: string[]; motion: string };
    assert.equal(genJson.motion, 'bow-shoot');
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out/ranger/cyan_cyber_ranger_sheet.png')));
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out/ranger/cyan_cyber_ranger_atlas.json')));
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out/ranger/cyan_cyber_ranger.gif')));

    const animRes = await runSpriteWizardCli(
      ['animate', 'out/ranger/cyan_cyber_ranger_blueprint.json', '--motion', 'spawn-warp', '--frames', '8', '--out', 'out/warp', '--json'],
      { cwd: tmpRoot }
    );
    assert.equal(animRes.exitCode, 0, animRes.stderr);
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out/warp/cyan_cyber_ranger_spawn-warp_sheet.png')));

    const directRes = await runSpriteWizardCli(
      ['direct', 'Knight sprints into battle and parries a meteor!', '--wav', '--out', 'out/cutscene', '--json'],
      { cwd: tmpRoot }
    );
    assert.equal(directRes.exitCode, 0, directRes.stderr);
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out/cutscene/director_plan.json')));
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out/cutscene/soundtrack_sfx.wav')));

    const ttvCliRes = await runSpriteWizardCli(
      ['text-to-video', 'Cyber ninja dodges a crimson drone laser and celebrates!', '--out', 'out/ttv', '--json'],
      { cwd: tmpRoot }
    );
    assert.equal(ttvCliRes.exitCode, 0, ttvCliRes.stderr);
    const ttvCliJson = JSON.parse(ttvCliRes.stdout) as { shotCount: number; clipCount: number; filesWritten: string[] };
    assert.ok(ttvCliJson.shotCount >= 2);
    assert.ok(ttvCliJson.clipCount >= 2);
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out/ttv/screenplay.fountain')));
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out/ttv/video_storyboard.json')));
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out/ttv/soundtrack.wav')));

    // Pack two standalone PNGs into an atlas sheet
    const packInputDir = path.join(tmpRoot, 'frames');
    fs.mkdirSync(packInputDir, { recursive: true });
    const generatedSheetBytes = fs.readFileSync(path.join(tmpRoot, 'out/ranger/cyan_cyber_ranger_sheet.png'));
    fs.writeFileSync(path.join(packInputDir, 'f_01.png'), generatedSheetBytes);
    fs.writeFileSync(path.join(packInputDir, 'f_02.png'), generatedSheetBytes);
    const packRes = await runSpriteWizardCli(
      ['pack', 'frames', '--atlas-format', 'phaser3', '--out', 'out/packed', '--json'],
      { cwd: tmpRoot }
    );
    assert.equal(packRes.exitCode, 0, packRes.stderr);
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out/packed/frames.png')));
    assert.ok(fs.existsSync(path.join(tmpRoot, 'out/packed/frames.json')));

    // Confirm traversal rejected on generate --out
    const escapeRes = await runSpriteWizardCli(['generate', 'hero', '--out', '../escape'], { cwd: tmpRoot });
    assert.equal(escapeRes.exitCode, 1);
    assert.ok(escapeRes.stderr.includes('Refused path outside'));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
