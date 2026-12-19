import type { AtlasRect, SnippetTarget } from '../types/sprite';

export interface SnippetParams {
  target: SnippetTarget;
  prefix: string;
  clipName: string;
  fps: number;
  cellWidth: number;
  cellHeight: number;
  sheetWidth: number;
  sheetHeight: number;
  padding: number;
  pingPong: boolean;
  pixelArt: boolean;
  rects: AtlasRect[];
}

export function generateEngineSnippet(params: SnippetParams): string {
  const safePrefix = params.prefix.trim() || 'sprite';
  const safeClip = params.clipName.trim() || 'anim';
  const clipRects = params.rects.filter((r) => r.clipName === safeClip);
  const activeRects = clipRects.length > 0 ? clipRects : params.rects;
  const count = Math.max(1, activeRects.length);
  const fps = Math.max(1, params.fps || 8);
  const totalSec = (
    activeRects.reduce((acc, r) => acc + (r.hold ?? 1), 0) / fps
  ).toFixed(2);
  const firstRect = activeRects[0] ?? {
    key: `${safePrefix}_00`,
    clipName: safeClip,
    sourceName: 'frame_0',
    x: params.padding,
    y: params.padding,
    w: params.cellWidth,
    h: params.cellHeight,
  };
  const lastRect = activeRects[activeRects.length - 1] ?? firstRect;

  if (params.target === 'css') {
    const endX = -(lastRect.x + params.cellWidth);
    const frameRectLines = activeRects
      .map((r, i) => {
        const pct = ((i / count) * 100).toFixed(1);
        return `  ${pct}% { background-position: -${r.x}px -${r.y}px; }`;
      })
      .join('\n');

    const usesSingleRow = activeRects.every((r) => r.y === firstRect.y);
    const keyframeBody = usesSingleRow
      ? `  from { background-position: -${firstRect.x}px -${firstRect.y}px; }\n  to { background-position: ${endX}px -${firstRect.y}px; }`
      : `${frameRectLines}\n  100% { background-position: -${firstRect.x}px -${firstRect.y}px; }`;

    return `/* Sprite Wizard — CSS Sprite Sheet Animation */
.${safePrefix}-${safeClip} {
  width: ${params.cellWidth}px;
  height: ${params.cellHeight}px;
  background-image: url('${safePrefix}.png');
  background-repeat: no-repeat;
  background-size: ${params.sheetWidth}px ${params.sheetHeight}px;${
      params.pixelArt ? '\n  image-rendering: pixelated;' : ''
    }
  animation: ${safePrefix}_${safeClip} ${totalSec}s ${
      usesSingleRow ? `steps(${count})` : 'step-end'
    } infinite${params.pingPong ? ' alternate' : ''};
}

@keyframes ${safePrefix}_${safeClip} {
${keyframeBody}
}`;
  }

  if (params.target === 'canvas') {
    const coordsArray = JSON.stringify(
      activeRects.map((r) => ({
        x: r.x,
        y: r.y,
        w: r.w,
        h: r.h,
        hold: r.hold ?? 1,
      }))
    );

    return `// Sprite Wizard — HTML5 Canvas 2D Loop (${safeClip} @ ${fps} FPS)
const sheet = new Image();
sheet.src = '${safePrefix}.png';

const frames = ${coordsArray};
let idx = 0;
let accMs = 0;
let lastTime = 0;
const baseStepMs = ${Math.round(1000 / fps)};

function renderLoop(ts) {
  const dt = lastTime ? ts - lastTime : 0;
  lastTime = ts;
  accMs += dt;

  const current = frames[idx];
  const frameDuration = baseStepMs * (current.hold || 1);
  if (accMs >= frameDuration) {
    accMs -= frameDuration;
    idx = (idx + 1) % frames.length;
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);${
    params.pixelArt ? '\n  ctx.imageSmoothingEnabled = false;' : ''
  }
  ctx.drawImage(
    sheet,
    current.x, current.y, current.w, current.h,
    0, 0, current.w * 2, current.h * 2
  );
  requestAnimationFrame(renderLoop);
}

sheet.onload = () => requestAnimationFrame(renderLoop);`;
  }

  if (params.target === 'phaser3') {
    const frameKeys = activeRects.map((r) => `{ key: '${safePrefix}', frame: '${r.key}.png' }`).join(',\n    ');
    return `// Sprite Wizard — Phaser 3 Atlas & Animation
// In preload():
this.load.atlas('${safePrefix}', '${safePrefix}.png', '${safePrefix}.json');

// In create():
this.anims.create({
  key: '${safePrefix}_${safeClip}',
  frames: [
    ${frameKeys}
  ],
  frameRate: ${fps},
  yoyo: ${params.pingPong},
  repeat: -1,
});

const sprite = this.add.sprite(200, 200, '${safePrefix}');
sprite.play('${safePrefix}_${safeClip}');`;
  }

  if (params.target === 'godot4') {
    const subResources = activeRects
      .map(
        (r, i) => `[sub_resource type="AtlasTexture" id="AtlasTexture_${i + 1}"]
atlas = ExtResource("1_${safePrefix}")
region = Rect2(${r.x}, ${r.y}, ${r.w}, ${r.h})`
      )
      .join('\n\n');

    const frameEntries = activeRects
      .map(
        (r, i) => `{
"duration": ${(r.hold ?? 1).toFixed(1)},
"texture": SubResource("AtlasTexture_${i + 1}")
}`
      )
      .join(', ');

    return `; Sprite Wizard — Godot 4 SpriteFrames (.tres) for AnimatedSprite2D
; Tip: Set Texture Filter -> Nearest on AnimatedSprite2D for crisp pixel snap.
[gd_resource type="SpriteFrames" load_steps=${activeRects.length + 2} format=3]

[ext_resource type="Texture2D" path="res://sprites/${safePrefix}.png" id="1_${safePrefix}"]

${subResources}

[resource]
animations = [{
"frames": [${frameEntries}],
"loop": true,
"name": &"${safeClip}",
"speed": ${fps.toFixed(1)}
}]`;
  }

  if (params.target === 'unity') {
    const rectLines = activeRects
      .map((r, i) => {
        // Unity uses bottom-left origin Y coordinates
        const unityY = Math.max(0, params.sheetHeight - (r.y + r.h));
        return `            new SpriteMetaData { name = "${safePrefix}_${safeClip}_${String(i).padStart(2, '0')}", rect = new Rect(${r.x}, ${unityY}, ${r.w}, ${r.h}), alignment = (int)SpriteAlignment.BottomCenter, pivot = new Vector2(0.5f, 0f) }`;
      })
      .join(',\n');

    return `// Sprite Wizard — Unity Editor Sprite Sheet Setup (${safePrefix}_${safeClip})
// Place in Assets/Editor/${safePrefix}Importer.cs & reimport ${safePrefix}.png
using UnityEngine;
using UnityEditor;

public class ${safePrefix.replace(/[^a-zA-Z0-9]/g, '_')}Importer : AssetPostprocessor
{
    void OnPreprocessTexture()
    {
        if (!assetPath.EndsWith("${safePrefix}.png")) return;
        var importer = (TextureImporter)assetImporter;
        importer.textureType = TextureImporterType.Sprite;
        importer.spriteImportMode = SpriteImportMode.Multiple;
        importer.filterMode = ${params.pixelArt ? 'FilterMode.Point' : 'FilterMode.Bilinear'};
        importer.textureCompression = TextureImporterCompression.Uncompressed;
        importer.spritePixelsPerUnit = ${Math.max(16, Math.min(128, params.cellHeight))};
        importer.spritesheet = new SpriteMetaData[]
        {
${rectLines}
        };
    }
}
// Clip FPS: ${fps} | Loop Ping-Pong: ${params.pingPong}`;
  }

  // PixiJS v8
  return `// Sprite Wizard — PixiJS v8 AnimatedSprite
import { Assets, AnimatedSprite } from 'pixi.js';

const sheet = await Assets.load('${safePrefix}.json');
const anim = new AnimatedSprite(sheet.animations['${safeClip}'] ?? Object.values(sheet.textures));

anim.animationSpeed = ${(fps / 60).toFixed(3)}; // ${fps} FPS at 60Hz ticker
anim.loop = true;${params.pixelArt ? `\nsheet.textureSource.scaleMode = 'nearest';` : ''}
anim.play();
app.stage.addChild(anim);`;
}
