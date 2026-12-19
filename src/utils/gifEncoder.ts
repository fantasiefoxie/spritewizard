export interface GifFrameInput {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  delayCs?: number;
}

class ByteBuffer {
  private bytes: number[] = [];

  writeByte(b: number) {
    this.bytes.push(b & 0xff);
  }

  writeShort(v: number) {
    this.bytes.push(v & 0xff, (v >> 8) & 0xff);
  }

  writeAscii(str: string) {
    for (let i = 0; i < str.length; i++) {
      this.bytes.push(str.charCodeAt(i) & 0xff);
    }
  }

  writeBytes(arr: ArrayLike<number>) {
    for (let i = 0; i < arr.length; i++) {
      this.bytes.push(arr[i] & 0xff);
    }
  }

  toUint8Array(): Uint8Array {
    return new Uint8Array(this.bytes);
  }
}

function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let nextCode = eoiCode + 1;
  let codeSize = minCodeSize + 1;
  const maxTableSize = 4096;

  // Trie-like dictionary keyed by (prefix << 8) | suffix -> code
  let dict = new Map<number, number>();
  const outBytes: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;

  const emitCode = (code: number) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      outBytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  const resetDict = () => {
    dict = new Map<number, number>();
    nextCode = eoiCode + 1;
    codeSize = minCodeSize + 1;
  };

  emitCode(clearCode);
  if (indices.length === 0) {
    emitCode(eoiCode);
    if (bitCount > 0) outBytes.push(bitBuf & 0xff);
    return new Uint8Array(outBytes);
  }

  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const existing = dict.get(key);
    if (existing !== undefined) {
      prefix = existing;
    } else {
      emitCode(prefix);
      if (nextCode < maxTableSize) {
        dict.set(key, nextCode++);
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        emitCode(clearCode);
        resetDict();
      }
      prefix = k;
    }
  }

  emitCode(prefix);
  emitCode(eoiCode);
  if (bitCount > 0) {
    outBytes.push(bitBuf & 0xff);
  }

  return new Uint8Array(outBytes);
}

function buildPaletteAndQuantizer(frames: GifFrameInput[]): {
  palette: Uint8Array; // 256 * 3 bytes
  hasTransparency: boolean;
  transparentIndex: number;
  mapRgba: (r: number, g: number, b: number, a: number) => number;
} {
  const uniqueColors = new Map<number, number>();
  let hasTransparency = false;

  for (const frame of frames) {
    const d = frame.rgba;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) {
        hasTransparency = true;
      } else if (uniqueColors.size <= 255) {
        const packed = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
        if (!uniqueColors.has(packed)) {
          uniqueColors.set(packed, uniqueColors.size);
        }
      }
    }
  }

  const palette = new Uint8Array(256 * 3);
  const transparentIndex = 255;

  // Lossless palette when total opaque colors <= 255 (ideal for pixel art)
  if (uniqueColors.size <= 255) {
    for (const [packed, idx] of uniqueColors.entries()) {
      palette[idx * 3] = (packed >> 16) & 0xff;
      palette[idx * 3 + 1] = (packed >> 8) & 0xff;
      palette[idx * 3 + 2] = packed & 0xff;
    }
    return {
      palette,
      hasTransparency,
      transparentIndex,
      mapRgba: (r, g, b, a) => {
        if (a < 128) return transparentIndex;
        const packed = (r << 16) | (g << 8) | b;
        return uniqueColors.get(packed) ?? 0;
      },
    };
  }

  // Uniform 6 x 7 x 6 RGB palette (252 colors, index 255 reserved for transparency)
  let idx = 0;
  for (let ri = 0; ri < 6; ri++) {
    for (let gi = 0; gi < 7; gi++) {
      for (let bi = 0; bi < 6; bi++) {
        palette[idx * 3] = Math.round((ri * 255) / 5);
        palette[idx * 3 + 1] = Math.round((gi * 255) / 6);
        palette[idx * 3 + 2] = Math.round((bi * 255) / 5);
        idx++;
      }
    }
  }

  return {
    palette,
    hasTransparency,
    transparentIndex,
    mapRgba: (r, g, b, a) => {
      if (a < 128) return transparentIndex;
      const ri = Math.round((r * 5) / 255);
      const gi = Math.round((g * 6) / 255);
      const bi = Math.round((b * 5) / 255);
      return ri * 42 + gi * 6 + bi;
    },
  };
}

export function encodeAnimatedGif(frames: GifFrameInput[], fps = 8): Uint8Array {
  if (frames.length === 0) {
    throw new Error('Cannot encode GIF with zero frames');
  }

  const width = Math.max(1, frames[0].width);
  const height = Math.max(1, frames[0].height);
  const defaultDelayCs = Math.max(2, Math.round(100 / Math.max(1, fps)));

  const { palette, hasTransparency, transparentIndex, mapRgba } =
    buildPaletteAndQuantizer(frames);

  const buf = new ByteBuffer();

  // Header
  buf.writeAscii('GIF89a');

  // Logical Screen Descriptor
  buf.writeShort(width);
  buf.writeShort(height);
  // Global Color Table Flag (1), Color Res (7), Sort (0), Size of GCT (7 -> 256 entries)
  buf.writeByte(0xf7);
  buf.writeByte(hasTransparency ? transparentIndex : 0); // Background color index
  buf.writeByte(0); // Pixel aspect ratio

  // Global Color Table (256 * 3 bytes)
  buf.writeBytes(palette);

  // Netscape 2.0 Application Extension (infinite loop)
  if (frames.length > 1) {
    buf.writeByte(0x21); // Extension Introducer
    buf.writeByte(0xff); // Application Extension Label
    buf.writeByte(11); // Block Size
    buf.writeAscii('NETSCAPE2.0');
    buf.writeByte(3); // Sub-block size
    buf.writeByte(1); // Sub-block ID
    buf.writeShort(0); // Loop count 0 = infinite
    buf.writeByte(0); // Block terminator
  }

  const minCodeSize = 8;

  for (const frame of frames) {
    const delayCs = frame.delayCs ?? defaultDelayCs;

    // Graphic Control Extension
    buf.writeByte(0x21);
    buf.writeByte(0xf9);
    buf.writeByte(4);
    // Disposal method = 2 (restore to background, essential for transparent frames), transparent flag = bit 0
    buf.writeByte(hasTransparency ? 0x09 : 0x08);
    buf.writeShort(delayCs);
    buf.writeByte(hasTransparency ? transparentIndex : 0);
    buf.writeByte(0);

    // Image Descriptor
    buf.writeByte(0x2c);
    buf.writeShort(0);
    buf.writeShort(0);
    buf.writeShort(width);
    buf.writeShort(height);
    buf.writeByte(0); // No local color table

    // Indexed pixels
    const pixelCount = width * height;
    const indices = new Uint8Array(pixelCount);
    const d = frame.rgba;
    for (let i = 0; i < pixelCount; i++) {
      const o = i * 4;
      indices[i] = mapRgba(d[o], d[o + 1], d[o + 2], d[o + 3]);
    }

    // LZW Compressed Image Data
    buf.writeByte(minCodeSize);
    const lzw = lzwEncode(indices, minCodeSize);
    let pos = 0;
    while (pos < lzw.length) {
      const chunkLen = Math.min(255, lzw.length - pos);
      buf.writeByte(chunkLen);
      buf.writeBytes(lzw.subarray(pos, pos + chunkLen));
      pos += chunkLen;
    }
    buf.writeByte(0); // Block terminator
  }

  // GIF Trailer
  buf.writeByte(0x3b);
  return buf.toUint8Array();
}
