export type WorkspaceTab = 'studio' | 'director' | 'video' | 'nano';
export type ImportMode = 'frames' | 'grid';
export type AnchorMode = 'bottom-center' | 'center' | 'top-left';
export type ScalingMode = 'pixel' | 'smooth';
export type CellSizeMode = 'auto' | '32' | '64' | '128' | '256' | 'custom';
export type PackingLayout = 'row' | 'grid' | 'pot';
export type AtlasFormat = 'hash' | 'phaser3' | 'simple';
export type BackdropMode = 'check' | 'dark' | 'light';
export type NanoBgMode = 'transparent' | 'chroma';
export type SheetPreviewMode = 'packed' | 'source-grid' | 'source-islands';
export type PackScope = 'active-clip' | 'all-clips';
export type SnippetTarget = 'css' | 'canvas' | 'phaser3' | 'pixijs' | 'godot4' | 'unity';

export type MotionCategory =
  | 'idle'
  | 'locomotion'
  | 'aerial'
  | 'combat'
  | 'magic'
  | 'damage'
  | 'emote'
  | 'utility';

export type MotionPresetId =
  // Idle & Everyday
  | 'idle-breathe'
  | 'crouch-stealth'
  | 'look-around'
  | 'sit-rest'
  // Locomotion & Traversal
  | 'walk-hop'
  | 'run-sprint'
  | 'dash-afterimage'
  | 'climb-scramble'
  | 'swim-glide'
  // Aerial & Acrobatics
  | 'jump-bounce'
  | 'double-flip'
  | 'wall-kick'
  | 'float-hover'
  | 'glide-parachute'
  // Melee & Combat
  | 'attack-lunge'
  | 'combo-flurry'
  | 'squash-slam'
  | 'block-parry'
  | 'dodge-roll'
  // Ranged, Magic & Special
  | 'charge-powerup'
  | 'cast-spell'
  | 'bow-shoot'
  | 'throw-toss'
  // Damage & Status
  | 'hit-recoil'
  | 'knockout-fall'
  | 'dizzy-stun'
  // Emote & Expression
  | 'victory-hop'
  | 'rubber-dance'
  | 'talk-emote'
  | 'laugh-shrug'
  // Utility & Camera FX
  | 'turntable-spin'
  | 'interact-pickup'
  | 'spawn-warp';

export type MotionEasing = 'smooth' | 'elastic' | 'snappy' | 'linear';

export interface MotionSynthesisConfig {
  preset: MotionPresetId;
  frameCount: number;
  intensity: number; // 0.25 .. 2.0
  squashStretch: number; // 0 .. 1.0 (volume-preserving factor)
  secondaryTilt: number; // 0 .. 1.0 (rotational follow-through & skew)
  easing: MotionEasing;
  smearFrames: boolean;
  groundShadow: boolean;
  sourceFrameIndex: number;
  styleId?: 'pixar-3d' | 'anime-sakuga' | 'spider-verse' | 'retro-arcade' | 'rubberhose' | 'cinematic-noir';
}

export interface IslandDetectionConfig {
  mergeGap: number; // pixels to dilate/merge nearby sprite pieces
  minSize: number; // minimum width/height px to ignore dust specs
  rowTolerance: number; // vertical band threshold for top-to-bottom left-to-right sorting
}

export interface DetectedIsland {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SpriteFrame {
  id: number;
  name: string;
  canvas: HTMLCanvasElement;
  enabled: boolean;
  offsetX: number;
  offsetY: number;
  hold: number; // timing multiplier relative to 1000/fps (e.g. 0.5, 1, 2, 3)
}

export interface ClipAudioTrack {
  name: string;
  objectUrl: string;
  durationSec: number;
}

export interface AnimationClip {
  id: string;
  name: string;
  fps: number;
  pingPong: boolean;
  frames: SpriteFrame[];
  audioTrack?: ClipAudioTrack;
}

export interface GridSliceConfig {
  cols: number;
  rows: number;
  margin: number;
  gutter: number;
}

export interface AtlasRect {
  key: string;
  clipName: string;
  sourceName: string;
  x: number;
  y: number;
  w: number;
  h: number;
  hold?: number;
  durationMs?: number;
}

export interface EditorSettings {
  importMode: ImportMode;
  slice: GridSliceConfig;
  islandConfig: IslandDetectionConfig;
  removeBg: boolean;
  autoCorner: boolean;
  bgColor: string;
  bgTolerance: number;
  floodFill: boolean;
  autoTrim: boolean;
  anchor: AnchorMode;
  scaling: ScalingMode;
  cellSizeMode: CellSizeMode;
  customW: number;
  customH: number;
  padding: number;
  layout: PackingLayout;
  packCols: number;
  packScope: PackScope;
  prefix: string;
  atlasFormat: AtlasFormat;
  showGridOverlay: boolean;
}

export interface PlayerSettings {
  playing: boolean;
  fps: number;
  zoom: number;
  pingPong: boolean;
  onionSkin: boolean;
  floorGuide: boolean;
  backdrop: BackdropMode;
}

export interface NanoPromptConfig {
  subject: string;
  style: string;
  action: string;
  grid: string;
  bgMode: NanoBgMode;
}

export interface SerializedFrame {
  name: string;
  enabled: boolean;
  offsetX: number;
  offsetY: number;
  hold?: number;
  dataUrl: string;
}

export interface SerializedClip {
  id: string;
  name: string;
  fps: number;
  pingPong: boolean;
  frames: SerializedFrame[];
}

export interface SavedProject {
  id: string;
  name: string;
  updatedAt: number;
  activeClipId: string;
  settings: EditorSettings;
  clips: SerializedClip[];
}
