export type SfxKind = 'none' | 'impact' | 'whoosh' | 'laser' | 'jump' | 'chime';

export interface SfxTriggerEvent {
  timeSec: number;
  kind: SfxKind;
  gain?: number;
}

export const SFX_OPTIONS: Array<{ id: SfxKind; label: string }> = [
  { id: 'none', label: 'No SFX' },
  { id: 'impact', label: 'Impact Crash' },
  { id: 'whoosh', label: 'Blade Whoosh' },
  { id: 'laser', label: 'Cyber Zap' },
  { id: 'jump', label: 'Jump Spring' },
  { id: 'chime', label: 'Aura Chime' },
];

export function classifySfxFromText(text: string): SfxKind {
  const t = text.toLowerCase();
  if (/crash|boom|thud|impact|slam|explosion|smash|clang|hit/.test(t)) return 'impact';
  if (/laser|zap|blast|arcane|electric|shock|sizzle|beam/.test(t)) return 'laser';
  if (/whoosh|slash|whirr|swipe|dash|slice|spin/.test(t)) return 'whoosh';
  if (/jump|leap|hop|spring|bounce/.test(t)) return 'jump';
  if (/hum|charge|aura|chime|glow|sparkle|power|recover/.test(t)) return 'chime';
  return 'none';
}

function pseudoNoise(index: number): number {
  const x = Math.sin(index * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

/**
 * Deterministic Foley SFX synthesizer returning normalized mono Float32 PCM samples.
 */
export function synthesizeSfxMono(kind: SfxKind, sampleRate = 44100): Float32Array {
  if (kind === 'none') return new Float32Array(0);
  const safeSr = Math.max(8000, sampleRate);

  if (kind === 'impact') {
    const len = Math.round(safeSr * 0.36);
    const out = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const t = i / safeSr;
      const env = Math.exp(-t * 11);
      const subFreq = 135 * Math.exp(-t * 8) + 42;
      const sub = Math.sin(2 * Math.PI * subFreq * t) * 0.78;
      const crunch = pseudoNoise(i) * Math.exp(-t * 22) * 0.55;
      out[i] = Math.tanh((sub + crunch) * env * 1.35) * 0.88;
    }
    return out;
  }

  if (kind === 'whoosh') {
    const len = Math.round(safeSr * 0.28);
    const out = new Float32Array(len);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / safeSr;
      const ratio = i / len;
      const env = Math.sin(Math.PI * ratio);
      const sweep = 0.08 + 0.35 * Math.sin(Math.PI * ratio);
      lp = lp * (1 - sweep) + pseudoNoise(i) * sweep;
      const tone = Math.sin(2 * Math.PI * (240 + 420 * ratio) * t) * 0.2;
      out[i] = (lp * 1.4 + tone) * env * 0.72;
    }
    return out;
  }

  if (kind === 'laser') {
    const len = Math.round(safeSr * 0.3);
    const out = new Float32Array(len);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / safeSr;
      const env = Math.exp(-t * 9.5);
      const freq = 980 * Math.exp(-t * 7.2) + 160;
      phase += (2 * Math.PI * freq) / safeSr;
      const sq = Math.sin(phase) >= 0 ? 0.5 : -0.5;
      out[i] = (Math.sin(phase) * 0.65 + sq * 0.35) * env * 0.72;
    }
    return out;
  }

  if (kind === 'jump') {
    const len = Math.round(safeSr * 0.24);
    const out = new Float32Array(len);
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / safeSr;
      const ratio = i / len;
      const env = Math.sin(Math.PI * Math.min(1, ratio * 1.1)) * (1 - ratio * 0.25);
      const freq = 240 + 440 * ratio;
      phase += (2 * Math.PI * freq) / safeSr;
      out[i] = Math.sin(phase) * env * 0.68;
    }
    return out;
  }

  // chime / aura
  const len = Math.round(safeSr * 0.48);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / safeSr;
    const env = Math.min(1, t * 25) * Math.exp(-t * 5.2);
    const sig =
      Math.sin(2 * Math.PI * 523.25 * t) * 0.45 +
      Math.sin(2 * Math.PI * 659.25 * t) * 0.35 +
      Math.sin(2 * Math.PI * 783.99 * t) * 0.25;
    out[i] = sig * env * 0.7;
  }
  return out;
}

/**
 * Generates a crisp loopable chiptune/synthwave backing loop for instant video BGM testing.
 */
export function synthesizeRetroBgmSamples(
  durationSec = 4.0,
  sampleRate = 44100
): Float32Array {
  const safeSr = Math.max(8000, sampleRate);
  const len = Math.max(1, Math.round(durationSec * safeSr));
  const out = new Float32Array(len);
  const bassNotes = [110, 110, 130.81, 146.83, 164.81, 146.83, 130.81, 98];
  const stepSec = 0.25; // 120 BPM eighth-notes

  for (let i = 0; i < len; i++) {
    const t = i / safeSr;
    const stepIdx = Math.floor(t / stepSec);
    const stepLocal = t - stepIdx * stepSec;
    const bassFreq = bassNotes[stepIdx % bassNotes.length];
    const arpFreq = bassFreq * (stepIdx % 2 === 0 ? 2 : 3);

    const bassEnv = Math.exp(-stepLocal * 6.5);
    const bass = Math.sin(2 * Math.PI * bassFreq * t) * 0.42 * bassEnv;

    const arpEnv = Math.exp(-stepLocal * 12);
    const arp =
      (Math.sin(2 * Math.PI * arpFreq * t) >= 0 ? 0.14 : -0.14) * arpEnv;

    // Gentle 4-on-floor kick every 0.5s
    const beatLocal = t % 0.5;
    const kick =
      beatLocal < 0.12
        ? Math.sin(2 * Math.PI * (120 * Math.exp(-beatLocal * 22) + 45) * beatLocal) *
          Math.exp(-beatLocal * 16) *
          0.45
        : 0;

    out[i] = Math.tanh((bass + arp + kick) * 0.9) * 0.72;
  }
  return out;
}

export function resampleMonoPcm(
  input: Float32Array,
  fromRate: number,
  toRate: number
): Float32Array {
  if (input.length === 0 || fromRate === toRate || fromRate <= 0) return input;
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const a = input[Math.min(idx, input.length - 1)];
    const b = input[Math.min(idx + 1, input.length - 1)];
    out[i] = a + (b - a) * frac;
  }
  return out;
}

export interface MixAudioOptions {
  durationSec: number;
  sampleRate?: number;
  sfxEvents: SfxTriggerEvent[];
  sfxGain: number;
  voiceSamples?: Float32Array | null;
  voiceSampleRate?: number;
  voiceGain: number;
  musicSamples?: Float32Array | null;
  musicSampleRate?: number;
  musicGain: number;
}

/**
 * Mixes multi-track audio (BGM loop + Voice/Dialogue + timestamped Auto-SFX)
 * into a single soft-clipped Float32 PCM master bus.
 */
export function mixVideoAudioBuffer(opts: MixAudioOptions): Float32Array {
  const sr = opts.sampleRate ?? 44100;
  const totalSamples = Math.max(1, Math.round(Math.max(0.25, opts.durationSec) * sr));
  const master = new Float32Array(totalSamples);

  if (opts.musicSamples && opts.musicSamples.length > 0 && opts.musicGain > 0.005) {
    const music = resampleMonoPcm(opts.musicSamples, opts.musicSampleRate ?? sr, sr);
    for (let i = 0; i < totalSamples; i++) {
      master[i] += music[i % music.length] * opts.musicGain;
    }
  }

  if (opts.voiceSamples && opts.voiceSamples.length > 0 && opts.voiceGain > 0.005) {
    const voice = resampleMonoPcm(opts.voiceSamples, opts.voiceSampleRate ?? sr, sr);
    const copyLen = Math.min(totalSamples, voice.length);
    for (let i = 0; i < copyLen; i++) {
      master[i] += voice[i] * opts.voiceGain;
    }
  }

  if (opts.sfxGain > 0.005 && opts.sfxEvents.length > 0) {
    const cache = new Map<SfxKind, Float32Array>();
    for (const ev of opts.sfxEvents) {
      if (ev.kind === 'none') continue;
      let pcm = cache.get(ev.kind);
      if (!pcm) {
        pcm = synthesizeSfxMono(ev.kind, sr);
        cache.set(ev.kind, pcm);
      }
      const startSample = Math.max(0, Math.round(ev.timeSec * sr));
      const gain = opts.sfxGain * (ev.gain ?? 1);
      for (let k = 0; k < pcm.length && startSample + k < totalSamples; k++) {
        master[startSample + k] += pcm[k] * gain;
      }
    }
  }

  // Smooth fade-out tail (25ms) & soft-clip limiter
  const fadeSamples = Math.min(totalSamples, Math.round(sr * 0.025));
  for (let i = 0; i < totalSamples; i++) {
    let val = Math.tanh(master[i]);
    if (i >= totalSamples - fadeSamples) {
      val *= (totalSamples - i) / Math.max(1, fadeSamples);
    }
    master[i] = val;
  }

  return master;
}
