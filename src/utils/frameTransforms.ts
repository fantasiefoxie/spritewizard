export function applyHitFlashToRgba(
  data: Uint8ClampedArray,
  strength = 1.0
): Uint8ClampedArray {
  const s = Math.max(0, Math.min(1, strength));
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 8) {
      data[i] = Math.round(data[i] + (255 - data[i]) * s);
      data[i + 1] = Math.round(data[i + 1] + (255 - data[i + 1]) * s);
      data[i + 2] = Math.round(data[i + 2] + (255 - data[i + 2]) * s);
    }
  }
  return data;
}

export function applyPixelOutlineToRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  color: [number, number, number] = [15, 23, 42],
  alphaThreshold = 16
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (data[idx + 3] > alphaThreshold) continue;

      const hasNeighbor =
        (x > 0 && data[idx - 4 + 3] > alphaThreshold) ||
        (x < width - 1 && data[idx + 4 + 3] > alphaThreshold) ||
        (y > 0 && data[idx - width * 4 + 3] > alphaThreshold) ||
        (y < height - 1 && data[idx + width * 4 + 3] > alphaThreshold);

      if (hasNeighbor) {
        out[idx] = color[0];
        out[idx + 1] = color[1];
        out[idx + 2] = color[2];
        out[idx + 3] = 255;
      }
    }
  }
  data.set(out);
  return data;
}

export function blendRgbaFrames(
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  t = 0.5
): Uint8ClampedArray {
  const len = Math.min(a.length, b.length);
  const out = new Uint8ClampedArray(len);
  const wB = Math.max(0, Math.min(1, t));
  const wA = 1 - wB;

  for (let i = 0; i < len; i += 4) {
    const aAlpha = a[i + 3] / 255;
    const bAlpha = b[i + 3] / 255;
    const outAlpha = aAlpha * wA + bAlpha * wB;
    if (outAlpha <= 0.004) {
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
    } else {
      // Premultiplied alpha blend prevents dark halo artifacts on semi-transparent edges
      const r = (a[i] * aAlpha * wA + b[i] * bAlpha * wB) / outAlpha;
      const g = (a[i + 1] * aAlpha * wA + b[i + 1] * bAlpha * wB) / outAlpha;
      const bl = (a[i + 2] * aAlpha * wA + b[i + 2] * bAlpha * wB) / outAlpha;
      out[i] = Math.round(r);
      out[i + 1] = Math.round(g);
      out[i + 2] = Math.round(bl);
      out[i + 3] = Math.round(outAlpha * 255);
    }
  }
  return out;
}
