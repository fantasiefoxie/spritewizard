import type {
  AnimationClip,
  EditorSettings,
  SavedProject,
  SerializedClip,
  SpriteFrame,
} from '../types/sprite';

export const PROJECTS_STORAGE_KEY = 'sprite_wizard_projects_v1';
export const AUTOSAVE_STORAGE_KEY = 'sprite_wizard_autosave_v1';

export function parseSavedProjectsJson(raw: string | null): SavedProject[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedProject =>
        Boolean(
          item &&
            typeof item.id === 'string' &&
            typeof item.name === 'string' &&
            typeof item.updatedAt === 'number' &&
            Array.isArray(item.clips) &&
            item.settings
        )
    );
  } catch {
    return [];
  }
}

export function upsertSavedProject(
  list: SavedProject[],
  project: SavedProject
): SavedProject[] {
  const filtered = list.filter((p) => p.id !== project.id);
  return [project, ...filtered].slice(0, 15);
}

export function serializeClipsForStorage(clips: AnimationClip[]): SerializedClip[] {
  return clips.map((clip) => ({
    id: clip.id,
    name: clip.name,
    fps: clip.fps,
    pingPong: clip.pingPong,
    frames: clip.frames.map((frame) => ({
      name: frame.name,
      enabled: frame.enabled,
      offsetX: frame.offsetX,
      offsetY: frame.offsetY,
      hold: frame.hold ?? 1,
      dataUrl: frame.canvas.toDataURL('image/png'),
    })),
  }));
}

export async function deserializeClipsFromStorage(
  serialized: SerializedClip[],
  nextId: () => number
): Promise<AnimationClip[]> {
  const decodeImage = (dataUrl: string): Promise<HTMLCanvasElement> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        c.getContext('2d')?.drawImage(img, 0, 0);
        resolve(c);
      };
      img.onerror = () => reject(new Error('Failed to decode saved frame'));
      img.src = dataUrl;
    });

  const clips: AnimationClip[] = [];
  for (const sClip of serialized) {
    const frames: SpriteFrame[] = [];
    for (const sFrame of sClip.frames) {
      try {
        const canvas = await decodeImage(sFrame.dataUrl);
        frames.push({
          id: nextId(),
          name: sFrame.name,
          enabled: sFrame.enabled,
          offsetX: sFrame.offsetX ?? 0,
          offsetY: sFrame.offsetY ?? 0,
          hold: typeof sFrame.hold === 'number' && sFrame.hold > 0 ? sFrame.hold : 1,
          canvas,
        });
      } catch {
        // Skip corrupted frame
      }
    }
    clips.push({
      id: sClip.id,
      name: sClip.name,
      fps: sClip.fps || 8,
      pingPong: Boolean(sClip.pingPong),
      frames,
    });
  }
  return clips;
}

export function loadSavedProjectsList(): SavedProject[] {
  try {
    return parseSavedProjectsJson(localStorage.getItem(PROJECTS_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function persistSavedProjectsList(projects: SavedProject[]): void {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function saveProjectSnapshot(
  project: {
    id: string;
    name: string;
    activeClipId: string;
    settings: EditorSettings;
    clips: AnimationClip[];
  }
): SavedProject[] {
  const saved: SavedProject = {
    id: project.id,
    name: project.name.trim() || 'Untitled Sprite Project',
    updatedAt: Date.now(),
    activeClipId: project.activeClipId,
    settings: project.settings,
    clips: serializeClipsForStorage(project.clips),
  };
  const updated = upsertSavedProject(loadSavedProjectsList(), saved);
  persistSavedProjectsList(updated);
  return updated;
}

export function deleteSavedProject(projectId: string): SavedProject[] {
  const updated = loadSavedProjectsList().filter((p) => p.id !== projectId);
  persistSavedProjectsList(updated);
  return updated;
}
