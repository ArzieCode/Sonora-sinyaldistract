import { computeMagnitudeSpectrum } from './fft';
import { ReferenceComparisonMetrics, SignalMetrics } from '../types/sonora';

export function computeSignalMetrics(
  samples: Float32Array,
  sampleRate: number,
  channels: number
): SignalMetrics {
  const n = samples.length;
  if (n === 0) {
    return {
      durationSec: 0,
      sampleRate,
      channels,
      sampleCount: 0,
      maxAmplitude: 0,
      minAmplitude: 0,
      rmsAmplitude: 0,
      peakToPeak: 0,
      crestFactor: 0,
    };
  }

  let max = -Infinity;
  let min = Infinity;
  let sumSq = 0;

  for (let i = 0; i < n; i++) {
    const v = samples[i];
    if (v > max) max = v;
    if (v < min) min = v;
    sumSq += v * v;
  }

  const rms = Math.sqrt(sumSq / n);
  const peakAbs = Math.max(Math.abs(max), Math.abs(min));
  const crestFactor = rms > 1e-12 ? peakAbs / rms : 0;

  return {
    durationSec: n / sampleRate,
    sampleRate,
    channels,
    sampleCount: n,
    maxAmplitude: max,
    minAmplitude: min,
    rmsAmplitude: rms,
    peakToPeak: max - min,
    crestFactor,
  };
}

export interface AudioExtendedMetrics {
  rms: number;
  dbfs: number;
  zcr: number;
  zeroCrossingCount: number;
  dominantFreqHz: number | null;
  dominantPeakDb: number | null;
  bandLowPct: number;
  bandMidPct: number;
  bandHighPct: number;
  bandLowEnergy: number;
  bandMidEnergy: number;
  bandHighEnergy: number;
  totalSpectralEnergy: number;
}

/**
 * Computes extended acoustic time-domain & three-band spectral energy metrics:
 * RMS, dBFS (20*log10(RMS / 1.0)), ZCR, dominant FFT frequency, and 3-band energy distribution
 * (Low 20–300 Hz, Mid 300–2000 Hz, High 2000–Nyquist Hz).
 */
export function computeAudioExtendedMetrics(
  samples: Float32Array,
  sampleRate: number
): AudioExtendedMetrics {
  const n = samples.length;
  if (n < 2) {
    return {
      rms: 0,
      dbfs: -120,
      zcr: 0,
      zeroCrossingCount: 0,
      dominantFreqHz: null,
      dominantPeakDb: null,
      bandLowPct: 0,
      bandMidPct: 0,
      bandHighPct: 0,
      bandLowEnergy: 0,
      bandMidEnergy: 0,
      bandHighEnergy: 0,
      totalSpectralEnergy: 0,
    };
  }

  let sumSq = 0;
  let crossings = 0;
  for (let i = 0; i < n; i++) {
    const v = samples[i];
    sumSq += v * v;
    if (i > 0) {
      const prev = samples[i - 1];
      if ((prev >= 0 && v < 0) || (prev < 0 && v >= 0)) {
        crossings++;
      }
    }
  }

  const rms = Math.sqrt(sumSq / n);
  const dbfs = 20 * Math.log10(Math.max(rms, 1e-6) / 1.0);
  const zcr = crossings / (n - 1);

  const fftSize = n >= 4096 ? 4096 : n >= 1024 ? 1024 : 512;
  const spec = computeMagnitudeSpectrum(samples, sampleRate, fftSize, 'hann');
  const peak = spec.dominantPeaks[0] ?? null;

  let bandLowEnergy = 0;
  let bandMidEnergy = 0;
  let bandHighEnergy = 0;
  const nyquist = sampleRate / 2;

  for (let k = 0; k < spec.frequencies.length; k++) {
    const f = spec.frequencies[k];
    const e = spec.magnitudeLinear[k] * spec.magnitudeLinear[k];
    if (f >= 20 && f < 300) {
      bandLowEnergy += e;
    } else if (f >= 300 && f < 2000) {
      bandMidEnergy += e;
    } else if (f >= 2000 && f <= nyquist) {
      bandHighEnergy += e;
    }
  }

  const totalSpectralEnergy = bandLowEnergy + bandMidEnergy + bandHighEnergy;
  const bandLowPct = totalSpectralEnergy > 1e-18 ? (bandLowEnergy / totalSpectralEnergy) * 100 : 0;
  const bandMidPct = totalSpectralEnergy > 1e-18 ? (bandMidEnergy / totalSpectralEnergy) * 100 : 0;
  const bandHighPct = totalSpectralEnergy > 1e-18 ? (bandHighEnergy / totalSpectralEnergy) * 100 : 0;

  return {
    rms,
    dbfs,
    zcr,
    zeroCrossingCount: crossings,
    dominantFreqHz: peak ? peak.frequencyHz : null,
    dominantPeakDb: peak ? peak.magnitudeDb : null,
    bandLowPct,
    bandMidPct,
    bandHighPct,
    bandLowEnergy,
    bandMidEnergy,
    bandHighEnergy,
    totalSpectralEnergy,
  };
}

/**
 * Computes SNR, MSE, and RMSE strictly from an aligned clean reference signal.
 * Never invents or estimates values when reference is unavailable.
 */
export function computeReferenceMetrics(
  noisy: Float32Array,
  processed: Float32Array,
  reference: Float32Array | null
): ReferenceComparisonMetrics {
  if (!reference || reference.length === 0) {
    return {
      hasReference: false,
      inputSnrDb: null,
      outputSnrDb: null,
      snrImprovementDb: null,
      mse: null,
      rmse: null,
      alignedSamples: 0,
    };
  }

  const len = Math.min(noisy.length, processed.length, reference.length);
  if (len === 0) {
    return {
      hasReference: false,
      inputSnrDb: null,
      outputSnrDb: null,
      snrImprovementDb: null,
      mse: null,
      rmse: null,
      alignedSamples: 0,
    };
  }

  let refPower = 0;
  let inputNoisePower = 0;
  let outputErrorPower = 0;

  for (let i = 0; i < len; i++) {
    const r = reference[i];
    const eIn = noisy[i] - r;
    const eOut = processed[i] - r;
    refPower += r * r;
    inputNoisePower += eIn * eIn;
    outputErrorPower += eOut * eOut;
  }

  const mse = outputErrorPower / len;
  const rmse = Math.sqrt(mse);

  const inputSnrDb =
    inputNoisePower > 1e-15 ? 10 * Math.log10(refPower / inputNoisePower) : 100;
  const outputSnrDb =
    outputErrorPower > 1e-15 ? 10 * Math.log10(refPower / outputErrorPower) : 100;

  return {
    hasReference: true,
    inputSnrDb,
    outputSnrDb,
    snrImprovementDb: outputSnrDb - inputSnrDb,
    mse,
    rmse,
    alignedSamples: len,
  };
}

export interface DownsampledWaveform {
  times: number[];
  amplitudes: number[];
}

/**
 * Min-max envelope decimation so long audio files render crisply in Plotly without dropping transients.
 */
export function downsampleWaveform(
  samples: Float32Array,
  sampleRate: number,
  maxPoints = 2400
): DownsampledWaveform {
  const n = samples.length;
  if (n === 0) return { times: [], amplitudes: [] };

  if (n <= maxPoints) {
    const times = new Array<number>(n);
    const amplitudes = new Array<number>(n);
    for (let i = 0; i < n; i++) {
      times[i] = i / sampleRate;
      amplitudes[i] = samples[i];
    }
    return { times, amplitudes };
  }

  const buckets = Math.floor(maxPoints / 2);
  const bucketSize = n / buckets;
  const times: number[] = [];
  const amplitudes: number[] = [];

  for (let b = 0; b < buckets; b++) {
    const start = Math.floor(b * bucketSize);
    const end = Math.min(n, Math.floor((b + 1) * bucketSize));
    let minVal = Infinity;
    let maxVal = -Infinity;
    let minIdx = start;
    let maxIdx = start;

    for (let i = start; i < end; i++) {
      const v = samples[i];
      if (v < minVal) {
        minVal = v;
        minIdx = i;
      }
      if (v > maxVal) {
        maxVal = v;
        maxIdx = i;
      }
    }

    if (minIdx <= maxIdx) {
      times.push(minIdx / sampleRate, maxIdx / sampleRate);
      amplitudes.push(minVal, maxVal);
    } else {
      times.push(maxIdx / sampleRate, minIdx / sampleRate);
      amplitudes.push(maxVal, minVal);
    }
  }

  return { times, amplitudes };
}
