import type { DetectedIsland, IslandDetectionConfig } from '../types/sprite';

/**
 * Pure RGBA connected-component sprite island detector.
 * Uses fast O(W*H) 2-pass box dilation solely for grouping detached sprite parts
 * (e.g., floating hat/particles within `mergeGap`), while tightening final bounding boxes
 * strictly to real foreground pixels.
 */
export function detectSpriteIslandsFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  config: Partial<IslandDetectionConfig> = {},
  alphaThreshold = 12
): DetectedIsland[] {
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) {
    return [];
  }

  const mergeGap = Math.max(0, Math.min(32, Math.round(config.mergeGap ?? 3)));
  const minSize = Math.max(1, Math.round(config.minSize ?? 6));
  const rowTolerance = Math.max(4, Math.round(config.rowTolerance ?? 24));

  const n = width * height;
  const fg = new Uint8Array(n);
  let hasAnyFg = false;
  for (let i = 0; i < n; i++) {
    if (rgba[i * 4 + 3] > alphaThreshold) {
      fg[i] = 1;
      hasAnyFg = true;
    }
  }
  if (!hasAnyFg) return [];

  // Build grouping mask via fast O(W*H) horizontal + vertical countdown dilation
  let groupMask = fg;
  if (mergeGap > 0) {
    const horiz = new Uint8Array(n);
    for (let y = 0; y < height; y++) {
      const rowOffset = y * width;
      let dist = 0;
      for (let x = 0; x < width; x++) {
        if (fg[rowOffset + x]) {
          dist = mergeGap + 1;
        } else if (dist > 0) {
          dist--;
        }
        if (dist > 0) horiz[rowOffset + x] = 1;
      }
      dist = 0;
      for (let x = width - 1; x >= 0; x--) {
        if (fg[rowOffset + x]) {
          dist = mergeGap + 1;
        } else if (dist > 0) {
          dist--;
        }
        if (dist > 0) horiz[rowOffset + x] = 1;
      }
    }

    const vert = new Uint8Array(n);
    for (let x = 0; x < width; x++) {
      let dist = 0;
      for (let y = 0; y < height; y++) {
        const idx = y * width + x;
        if (horiz[idx]) {
          dist = mergeGap + 1;
        } else if (dist > 0) {
          dist--;
        }
        if (dist > 0) vert[idx] = 1;
      }
      dist = 0;
      for (let y = height - 1; y >= 0; y--) {
        const idx = y * width + x;
        if (horiz[idx]) {
          dist = mergeGap + 1;
        } else if (dist > 0) {
          dist--;
        }
        if (dist > 0) vert[idx] = 1;
      }
    }
    groupMask = vert;
  }

  // BFS flood-fill connected components on groupMask, tracking bounds of actual `fg` pixels
  const visited = new Uint8Array(n);
  const queue = new Int32Array(n);
  const rawBoxes: Array<{ x: number; y: number; w: number; h: number }> = [];

  for (let start = 0; start < n; start++) {
    if (!groupMask[start] || visited[start]) continue;

    visited[start] = 1;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;

    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    while (head < tail) {
      const p = queue[head++];
      const x = p % width;
      const y = (p - x) / width;

      if (fg[p]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }

      if (x > 0) {
        const left = p - 1;
        if (groupMask[left] && !visited[left]) {
          visited[left] = 1;
          queue[tail++] = left;
        }
      }
      if (x < width - 1) {
        const right = p + 1;
        if (groupMask[right] && !visited[right]) {
          visited[right] = 1;
          queue[tail++] = right;
        }
      }
      if (y > 0) {
        const up = p - width;
        if (groupMask[up] && !visited[up]) {
          visited[up] = 1;
          queue[tail++] = up;
        }
      }
      if (y < height - 1) {
        const down = p + width;
        if (groupMask[down] && !visited[down]) {
          visited[down] = 1;
          queue[tail++] = down;
        }
      }
    }

    if (maxX >= minX && maxY >= minY) {
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw >= minSize && bh >= minSize) {
        rawBoxes.push({ x: minX, y: minY, w: bw, h: bh });
      }
    }
  }

  // Row-aware reading-order sort (group vertical centers within rowTolerance, then left-to-right)
  rawBoxes.sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: Array<Array<{ x: number; y: number; w: number; h: number }>> = [];
  for (const box of rawBoxes) {
    const centerY = box.y + box.h / 2;
    const matchingRow = rows.find((row) => {
      const avgY =
        row.reduce((acc, item) => acc + item.y + item.h / 2, 0) / row.length;
      return Math.abs(centerY - avgY) <= rowTolerance;
    });
    if (matchingRow) {
      matchingRow.push(box);
    } else {
      rows.push([box]);
    }
  }

  const ordered: DetectedIsland[] = [];
  let idx = 0;
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x || a.y - b.y);
    for (const box of row) {
      ordered.push({ index: idx++, ...box });
    }
  }

  return ordered;
}
