export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(normalized, 16);
  if (Number.isNaN(num)) return [0, 255, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export interface BgRemovalOptions {
  autoCorner: boolean;
  bgColor: string;
  tolerance: number;
  floodFill: boolean;
}

export function removeBackgroundFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options: BgRemovalOptions
): Uint8ClampedArray {
  if (width <= 0 || height <= 0 || data.length < width * height * 4) {
    return data;
  }

  const targetRgb: [number, number, number] = options.autoCorner
    ? [data[0], data[1], data[2]]
    : hexToRgb(options.bgColor);

  const tol = Math.max(1, options.tolerance);
  const tolSq = tol * tol * 3;

  const matches = (idx: number): boolean => {
    if (data[idx + 3] === 0) return true;
    const dr = data[idx] - targetRgb[0];
    const dg = data[idx + 1] - targetRgb[1];
    const db = data[idx + 2] - targetRgb[2];
    return dr * dr + dg * dg + db * db <= tolSq;
  };

  if (options.floodFill) {
    const visited = new Uint8Array(width * height);
    const queue = new Int32Array(width * height);
    let head = 0;
    let tail = 0;

    const enqueue = (x: number, y: number) => {
      const p = y * width + x;
      if (visited[p]) return;
      if (matches(p * 4)) {
        visited[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < width; x++) {
      enqueue(x, 0);
      enqueue(x, height - 1);
    }
    for (let y = 0; y < height; y++) {
      enqueue(0, y);
      enqueue(width - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      data[p * 4 + 3] = 0;
      const x = p % width;
      const y = (p - x) / width;
      if (x > 0) enqueue(x - 1, y);
      if (x < width - 1) enqueue(x + 1, y);
      if (y > 0) enqueue(x, y - 1);
      if (y < height - 1) enqueue(x, y + 1);
    }
  } else {
    for (let i = 0; i < data.length; i += 4) {
      if (matches(i)) {
        data[i + 3] = 0;
      }
    }
  }

  return data;
}

export interface TrimBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function findTrimBoundsFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 8
): TrimBounds | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

export function hasVisiblePixelsInRgba(data: Uint8ClampedArray, alphaThreshold = 8): boolean {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] > alphaThreshold) return true;
  }
  return false;
}
