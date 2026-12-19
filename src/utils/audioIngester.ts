import type { AudioFrameFeature } from './screenplayIngester';
import { clamp } from './motionSynthesizer';

export interface AnalyzedAudioTrack {
  name: string;
  durationSec: number;
  sampleRate: number;
  fps: number;
  tempoBpm: number;
  onsetCount: number;
  peakLevel: number;
  frames: AudioFrameFeature[];
  waveformBars: number[]; // downsampled 96 amplitude bars 0..1 for crisp timeline rendering
}

export interface DemoAudioPreset {
  id: 'battle-drums' | 'dialogue-cadence';
  label: string;
  subtitle: string;
}

export const DEMO_AUDIO_PRESETS: DemoAudioPreset[] = [
  {
    id: 'battle-drums',
    label: 'Battle Drum & Impact',
    subtitle: 'Punchy 120 BPM drum transients + weapon swooshes (3.0s)',
  },
  {
    id: 'dialogue-cadence',
    label: 'Dialogue & Spell SFX',
    subtitle: 'Speech syllable bursts + crisp magic chime impact (3.2s)',
  },
];

/**
 * Pure DSP analyzer over mono PCM Float32 samples (runs deterministically in browser and Node tests).
 */
export function analyzeAudioSamples(
  samples: Float32Array,
  sampleRate: number,
  fps = 12,
  name = 'audio_track'
): AnalyzedAudioTrack {
  const safeRate = Math.max(4000, Math.round(sampleRate || 44100));
  const safeFps = clamp(Math.round(fps || 12), 4, 30);
  const durationSec = samples.length / safeRate;
  const frameCount = clamp(Math.max(4, Math.round(durationSec * safeFps)), 4, 72);
  const samplesPerFrame = Math.max(1, Math.floor(samples.length / frameCount));

  // Step 1: Compute raw RMS, peak, and zero-crossing rate per animation frame
  const rawStats: Array<{
    rms: number;
    peak: number;
    brightness: number;
  }> = [];

  let globalMaxRms = 1e-6;
  let globalMaxPeak = 1e-6;

  for (let f = 0; f < frameCount; f++) {
    const start = f * samplesPerFrame;
    const end = f === frameCount - 1 ? samples.length : Math.min(samples.length, start + samplesPerFrame);
    const len = Math.max(1, end - start);

    let sumSq = 0;
    let maxAbs = 0;
    let zeroCrossings = 0;
    let prevSample = samples[start] ?? 0;

    for (let i = start; i < end; i++) {
      const s = samples[i] ?? 0;
      const abs = Math.abs(s);
      sumSq += s * s;
      if (abs > maxAbs) maxAbs = abs;
      if (i > start && ((prevSample >= 0 && s < 0) || (prevSample < 0 && s >= 0))) {
        zeroCrossings++;
      }
      prevSample = s;
    }

    const rms = Math.sqrt(sumSq / len);
    // Normalize ZCR against 4kHz Nyquist-ish speech/high threshold
    const zcrPerSec = (zeroCrossings / len) * safeRate;
    const brightness = clamp(zcrPerSec / 4500, 0, 1);

    if (rms > globalMaxRms) globalMaxRms = rms;
    if (maxAbs > globalMaxPeak) globalMaxPeak = maxAbs;

    rawStats.push({ rms, peak: maxAbs, brightness });
  }

  // Handle pure silence cleanly
  const isSilent = globalMaxPeak < 0.004;

  // Step 2: Normalize loudness + adaptive spectral-flux onset detector
  const normRms = rawStats.map((r) => (isSilent ? 0 : clamp(r.rms / globalMaxRms, 0, 1)));
  const normPeak = rawStats.map((r) => (isSilent ? 0 : clamp(r.peak / globalMaxPeak, 0, 1)));

  const onsetTimes: number[] = [];
  const frames: AudioFrameFeature[] = [];

  for (let f = 0; f < frameCount; f++) {
    const rms = normRms[f];
    const peak = normPeak[f];
    const prevRms = f > 0 ? normRms[f - 1] : 0;
    const localAvg =
      (prevRms + rms + (f + 1 < frameCount ? normRms[f + 1] : rms)) / 3;
    const flux = rms - prevRms;

    // Onset triggers when frame rises significantly above prior frame AND sits above local noise floor
    const isOnset =
      !isSilent &&
      ((flux > 0.19 && rms > 0.34) || (peak > 0.8 && rms > localAvg * 1.18 && f === 0));

    if (isOnset) {
      onsetTimes.push(f / safeFps);
    }

    let viseme: AudioFrameFeature['viseme'] = 'rest';
    if (!isSilent && rms >= 0.12) {
      if (rawStats[f].brightness > 0.45 && rms < 0.42) {
        viseme = 'closed'; // high-frequency consonant / fricative
      } else if (rms >= 0.56) {
        viseme = 'open'; // stressed vowel / shout
      } else {
        viseme = 'mid';
      }
    }

    frames.push({
      frameIndex: f,
      timeSec: Number((f / safeFps).toFixed(3)),
      rms: Number(rms.toFixed(3)),
      peak: Number(peak.toFixed(3)),
      brightness: Number(rawStats[f].brightness.toFixed(3)),
      isOnset,
      viseme,
    });
  }

  // Step 3: Estimate BPM from median inter-onset interval
  let tempoBpm = 120;
  if (onsetTimes.length >= 2) {
    const intervals: number[] = [];
    for (let i = 1; i < onsetTimes.length; i++) {
      const dt = onsetTimes[i] - onsetTimes[i - 1];
      if (dt >= 0.22 && dt <= 1.5) intervals.push(dt);
    }
    if (intervals.length > 0) {
      intervals.sort((a, b) => a - b);
      const medianDt = intervals[Math.floor(intervals.length / 2)];
      let bpm = Math.round(60 / medianDt);
      while (bpm < 70) bpm *= 2;
      while (bpm > 180) bpm = Math.round(bpm / 2);
      tempoBpm = clamp(bpm, 60, 190);
    }
  }

  // Step 4: Downsample to 96 waveform display bars
  const barCount = 96;
  const barStep = Math.max(1, Math.floor(samples.length / barCount));
  const waveformBars: number[] = [];
  for (let b = 0; b < barCount; b++) {
    const start = b * barStep;
    const end = Math.min(samples.length, start + barStep);
    let maxAbs = 0;
    for (let i = start; i < end; i++) {
      const a = Math.abs(samples[i] ?? 0);
      if (a > maxAbs) maxAbs = a;
    }
    waveformBars.push(isSilent ? 0 : Number(clamp(maxAbs / globalMaxPeak, 0, 1).toFixed(3)));
  }

  return {
    name,
    durationSec: Number(durationSec.toFixed(2)),
    sampleRate: safeRate,
    fps: safeFps,
    tempoBpm,
    onsetCount: onsetTimes.length,
    peakLevel: Number(globalMaxPeak.toFixed(3)),
    frames,
    waveformBars,
  };
}

/**
 * Generates clean deterministic synthetic PCM audio for instant testing without uploading files.
 */
export function synthesizeDemoAudioSamples(
  preset: 'battle-drums' | 'dialogue-cadence',
  sampleRate = 22050
): Float32Array {
  const durationSec = preset === 'battle-drums' ? 3.0 : 3.2;
  const totalSamples = Math.round(durationSec * sampleRate);
  const out = new Float32Array(totalSamples);

  if (preset === 'battle-drums') {
    // 120 BPM kicks (0.0s, 0.5s, 1.0s, 1.5s, 2.0s, 2.5s) + sharp sword swooshes at 1.25s & 2.25s
    const beatTimes = [0.05, 0.5, 1.0, 1.5, 2.0, 2.5];
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      let val = 0;
      for (const bt of beatTimes) {
        const dt = t - bt;
        if (dt >= 0 && dt < 0.24) {
          const env = Math.exp(-dt * 18);
          const freq = 140 - dt * 260;
          val += Math.sin(2 * Math.PI * Math.max(48, freq) * dt) * env * 0.85;
        }
      }
      // Snappy bright snare/slash transients at 1.25s and 2.25s
      for (const st of [1.25, 2.25]) {
        const dt = t - st;
        if (dt >= 0 && dt < 0.14) {
          const env = Math.exp(-dt * 28);
          const chirp = Math.sin(2 * Math.PI * (1400 + dt * 2200) * dt);
          val += chirp * env * 0.65;
        }
      }
      out[i] = clamp(val, -0.95, 0.95);
    }
    return out;
  }

  // Dialogue syllables + rising sparkle chime
  const syllables = [
    { start: 0.12, dur: 0.22, f0: 190, amp: 0.65 },
    { start: 0.42, dur: 0.18, f0: 230, amp: 0.72 },
    { start: 0.72, dur: 0.3, f0: 265, amp: 0.88 },
    { start: 1.25, dur: 0.24, f0: 210, amp: 0.7 },
    { start: 1.62, dur: 0.34, f0: 295, amp: 0.92 },
  ];
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    let val = 0;
    for (const sy of syllables) {
      const dt = t - sy.start;
      if (dt >= 0 && dt < sy.dur) {
        const env = Math.sin((dt / sy.dur) * Math.PI);
        val +=
          (0.65 * Math.sin(2 * Math.PI * sy.f0 * dt) +
            0.35 * Math.sin(2 * Math.PI * sy.f0 * 2.5 * dt)) *
          env *
          sy.amp;
      }
    }
    // Crisp spell impact chime at 2.25s
    const chimeDt = t - 2.25;
    if (chimeDt >= 0 && chimeDt < 0.75) {
      const env = Math.exp(-chimeDt * 5);
      val +=
        (0.5 * Math.sin(2 * Math.PI * 880 * chimeDt) +
          0.4 * Math.sin(2 * Math.PI * 1320 * chimeDt)) *
        env;
    }
    out[i] = clamp(val, -0.95, 0.95);
  }
  return out;
}

/**
 * Encodes mono Float32 PCM samples into standard 16-bit PCM RIFF WAV bytes so Web Audio,
 * HTML5 <audio>, and WebM audio mixing all work seamlessly for both uploaded & demo tracks.
 */
export function encodeMonoFloatToWavBytes(samples: Float32Array, sampleRate: number): Uint8Array {
  const byteRate = sampleRate * 2;
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

export function encodeMonoFloatToWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const bytes = encodeMonoFloatToWavBytes(samples, sampleRate);
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' });
}

export async function decodeAudioBlobToMonoSamples(blob: Blob): Promise<{
  samples: Float32Array;
  sampleRate: number;
  durationSec: number;
}> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API is not supported in this browser.');
  }
  const arrayBuffer = await blob.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const len = decoded.length;
    const chCount = decoded.numberOfChannels;
    const mono = new Float32Array(len);
    for (let ch = 0; ch < chCount; ch++) {
      const chData = decoded.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        mono[i] += chData[i] / chCount;
      }
    }
    return {
      samples: mono,
      sampleRate: decoded.sampleRate,
      durationSec: decoded.duration,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}
