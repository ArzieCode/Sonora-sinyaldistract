import { fftRadix2, getWindowCoefficients } from './fft';
import { filterAudioChannel } from './filters';
import { RelationshipAnalysisResult, RelationshipConfig } from '../types/sonora';

/**
 * Extracts normalized amplitude envelope from an audio signal and resamples it to target EEG Fs.
 */
export function extractAudioEnvelope(
  samples: Float32Array,
  audioFs: number,
  targetFs: number,
  envelopeCutoffHz = 12
): Float32Array {
  if (samples.length === 0) return new Float32Array(0);

  // Full-wave rectification followed by zero-phase low-pass smoothing at audioFs
  const rectified = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    rectified[i] = Math.abs(samples[i]);
  }

  const lpCutoff = Math.max(2, Math.min(envelopeCutoffHz, targetFs * 0.45));
  const smoothed = filterAudioChannel(rectified, {
    architecture: 'IIR',
    type: 'lowpass',
    cutoffHz: lpCutoff,
    cutoffHighHz: lpCutoff + 10,
    order: 2,
    sampleRate: audioFs,
    windowType: 'hann',
    zeroPhase: true,
  });

  // Linear interpolation resampling from audioFs to targetFs
  const durationSec = samples.length / audioFs;
  const outLen = Math.max(32, Math.floor(durationSec * targetFs));
  const resampled = new Float32Array(outLen);
  const ratio = audioFs / targetFs;

  let mean = 0;
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx0 = Math.min(smoothed.length - 1, Math.floor(pos));
    const idx1 = Math.min(smoothed.length - 1, idx0 + 1);
    const frac = pos - idx0;
    const val = smoothed[idx0] * (1 - frac) + smoothed[idx1] * frac;
    resampled[i] = val;
    mean += val;
  }
  mean /= outLen;

  // Z-score normalize envelope
  let varSum = 0;
  for (let i = 0; i < outLen; i++) {
    resampled[i] -= mean;
    varSum += resampled[i] * resampled[i];
  }
  const std = Math.sqrt(varSum / outLen) || 1;
  for (let i = 0; i < outLen; i++) {
    resampled[i] /= std;
  }

  return resampled;
}

function zScore(arr: Float32Array): Float32Array {
  const n = arr.length;
  const out = new Float32Array(n);
  if (n === 0) return out;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += arr[i];
  mean /= n;
  let vSum = 0;
  for (let i = 0; i < n; i++) {
    out[i] = arr[i] - mean;
    vSum += out[i] * out[i];
  }
  const std = Math.sqrt(vSum / n) || 1;
  for (let i = 0; i < n; i++) out[i] /= std;
  return out;
}

function pearsonCorrelation(a: Float32Array, b: Float32Array): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += a[i] * b[i];
    da += a[i] * a[i];
    db += b[i] * b[i];
  }
  const denom = Math.sqrt(da * db);
  return denom > 1e-12 ? num / denom : 0;
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, idx) => [...row, b[idx]]);
  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(M[r][i]) > Math.abs(M[maxRow][i])) maxRow = r;
    }
    const tmp = M[i];
    M[i] = M[maxRow];
    M[maxRow] = tmp;

    const pivot = M[i][i];
    if (Math.abs(pivot) < 1e-12) continue;
    for (let j = i; j <= n; j++) M[i][j] /= pivot;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const factor = M[r][i];
      for (let j = i; j <= n; j++) {
        M[r][j] -= factor * M[i][j];
      }
    }
  }
  return M.map((row) => row[n]);
}

function computeWelchCoherence(
  x: Float32Array,
  y: Float32Array,
  fs: number,
  fftSize = 128
): { freqs: number[]; coherence: number[] } {
  const n = Math.min(fftSize, x.length);
  const pow2 = Math.pow(2, Math.floor(Math.log2(Math.max(32, n))));
  const half = pow2 >> 1;
  const hop = Math.max(16, pow2 >> 1);
  const win = getWindowCoefficients(pow2, 'hann');

  const pxx = new Float64Array(half + 1);
  const pyy = new Float64Array(half + 1);
  const pxyRe = new Float64Array(half + 1);
  const pxyIm = new Float64Array(half + 1);

  const rx = new Float64Array(pow2);
  const ix = new Float64Array(pow2);
  const ry = new Float64Array(pow2);
  const iy = new Float64Array(pow2);

  let segments = 0;
  for (let start = 0; start + pow2 <= x.length; start += hop) {
    rx.fill(0);
    ix.fill(0);
    ry.fill(0);
    iy.fill(0);
    for (let i = 0; i < pow2; i++) {
      rx[i] = x[start + i] * win[i];
      ry[i] = y[start + i] * win[i];
    }
    fftRadix2(rx, ix);
    fftRadix2(ry, iy);

    for (let k = 0; k <= half; k++) {
      pxx[k] += rx[k] * rx[k] + ix[k] * ix[k];
      pyy[k] += ry[k] * ry[k] + iy[k] * iy[k];
      // X * conj(Y)
      pxyRe[k] += rx[k] * ry[k] + ix[k] * iy[k];
      pxyIm[k] += ix[k] * ry[k] - rx[k] * iy[k];
    }
    segments++;
  }

  const freqs: number[] = [];
  const coherence: number[] = [];
  for (let k = 0; k <= half; k++) {
    const f = (k * fs) / pow2;
    if (f > 30) break;
    freqs.push(Number(f.toFixed(2)));
    if (segments === 0) {
      coherence.push(0);
    } else {
      const num = pxyRe[k] * pxyRe[k] + pxyIm[k] * pxyIm[k];
      const den = pxx[k] * pyy[k];
      coherence.push(den > 1e-15 ? Math.min(1, num / den) : 0);
    }
  }

  return { freqs, coherence };
}

/**
 * Computes real temporal alignment, cross-correlation, Welch coherence,
 * ridge-regularized TRF (forward model audio envelope -> EEG), and circular-shift permutation p-value.
 */
export function runAudioEegRelationshipAnalysis(
  audioSamples: Float32Array,
  audioSampleRate: number,
  eegChannelSamples: Float32Array,
  eegSampleRate: number,
  config: RelationshipConfig
): RelationshipAnalysisResult {
  const t0 = performance.now();

  const rawEnv = extractAudioEnvelope(
    audioSamples,
    audioSampleRate,
    eegSampleRate,
    config.envelopeCutoffHz
  );

  // Align starting offset if trigger offset specified
  const offsetSamples = Math.max(0, Math.round(config.triggerOffsetSec * eegSampleRate));
  const slicedEeg =
    offsetSamples < eegChannelSamples.length
      ? eegChannelSamples.subarray(offsetSamples)
      : eegChannelSamples;

  const alignedLen = Math.min(rawEnv.length, slicedEeg.length);
  if (alignedLen < 32) {
    throw new Error('Durasi tumpang tindih antara envelope audio dan EEG terlalu pendek (< 32 sampel).');
  }

  const envAligned = zScore(rawEnv.subarray(0, alignedLen));
  const eegAligned = zScore(slicedEeg.subarray(0, alignedLen));

  // Cross-correlation across [-maxLagMs, +maxLagMs]
  const maxLagSamples = Math.min(
    Math.floor(alignedLen / 3),
    Math.max(4, Math.round((config.maxLagMs / 1000) * eegSampleRate))
  );
  const lagsMs: number[] = [];
  const crossCorrelation: number[] = [];
  let peakCorrelation = 0;
  let peakAbs = -1;
  let peakLagMs = 0;

  for (let lag = -maxLagSamples; lag <= maxLagSamples; lag++) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < alignedLen; i++) {
      const j = i + lag;
      if (j >= 0 && j < alignedLen) {
        sum += envAligned[i] * eegAligned[j];
        count++;
      }
    }
    const r = count > 0 ? sum / alignedLen : 0;
    const ms = (lag / eegSampleRate) * 1000;
    lagsMs.push(Number(ms.toFixed(1)));
    crossCorrelation.push(Number(r.toFixed(4)));
    if (Math.abs(r) > peakAbs) {
      peakAbs = Math.abs(r);
      peakCorrelation = r;
      peakLagMs = ms;
    }
  }

  // Welch magnitude-squared coherence
  const coh = computeWelchCoherence(envAligned, eegAligned, eegSampleRate, 128);
  const lowBandVals = coh.coherence.filter((_, idx) => coh.freqs[idx] >= 1 && coh.freqs[idx] <= 12);
  const meanCoherenceLowBand =
    lowBandVals.length > 0
      ? lowBandVals.reduce((acc, v) => acc + v, 0) / lowBandVals.length
      : 0;

  // Forward Ridge-Regularized TRF across causal window adapted to maxLagMs / overlap length
  const trfSteps = 15;
  const targetTrfSec = Math.min(0.5, Math.max(0.15, config.maxLagMs / 1000));
  const maxTrfSamples = Math.max(
    trfSteps - 1,
    Math.min(Math.floor(alignedLen / 4), Math.round(targetTrfSec * eegSampleRate))
  );
  const stepSamples = Math.max(1, Math.floor(maxTrfSamples / (trfSteps - 1)));
  const trfLagIndices = Array.from({ length: trfSteps }, (_, k) => k * stepSamples);
  const trfLagsMs = trfLagIndices.map((idx) => Number(((idx / eegSampleRate) * 1000).toFixed(1)));

  // Build Toeplitz normal equations (X^T X + lambda * I) w = X^T y
  const XTX: number[][] = Array.from({ length: trfSteps }, () => new Array(trfSteps).fill(0));
  const XTy: number[] = new Array(trfSteps).fill(0);

  const validStart = trfLagIndices[trfSteps - 1];
  const evalLen = Math.max(1, alignedLen - validStart);
  for (let t = validStart; t < alignedLen; t++) {
    const yVal = eegAligned[t];
    for (let a = 0; a < trfSteps; a++) {
      const xa = envAligned[t - trfLagIndices[a]];
      XTy[a] += xa * yVal;
      for (let b = a; b < trfSteps; b++) {
        XTX[a][b] += xa * envAligned[t - trfLagIndices[b]];
      }
    }
  }
  for (let a = 0; a < trfSteps; a++) {
    for (let b = 0; b < a; b++) XTX[a][b] = XTX[b][a];
    XTX[a][a] += config.trfRidgeLambda * evalLen;
  }

  const trfWeights = solveLinearSystem(XTX, XTy);

  // Evaluate out-of-fold-style prediction on second half using TRF weights
  const predicted = new Float32Array(alignedLen);
  for (let t = validStart; t < alignedLen; t++) {
    let acc = 0;
    for (let k = 0; k < trfSteps; k++) {
      acc += trfWeights[k] * envAligned[t - trfLagIndices[k]];
    }
    predicted[t] = acc;
  }
  const predictionScoreR = pearsonCorrelation(
    predicted.subarray(validStart),
    eegAligned.subarray(validStart)
  );

  // Circular-shift permutation test preserving autocorrelation structure
  const numPerms = Math.max(20, Math.min(200, config.permutations));
  let exceedCount = 0;
  const obsAbs = Math.abs(predictionScoreR);
  const shifted = new Float32Array(alignedLen);
  for (let p = 0; p < numPerms; p++) {
    const shift = Math.floor(((p + 1) / (numPerms + 1)) * (alignedLen * 0.7)) + Math.floor(alignedLen * 0.15);
    for (let i = 0; i < alignedLen; i++) {
      shifted[i] = envAligned[(i + shift) % alignedLen];
    }
    const rNull = Math.abs(pearsonCorrelation(shifted, eegAligned));
    if (rNull >= obsAbs) exceedCount++;
  }
  const permutationPValue = (exceedCount + 1) / (numPerms + 1);

  const timeSec = Array.from({ length: alignedLen }, (_, i) =>
    Number((i / eegSampleRate).toFixed(3))
  );

  return {
    sampleRateHz: eegSampleRate,
    alignedSamples: alignedLen,
    durationSec: alignedLen / eegSampleRate,
    timeSec,
    audioEnvelope: Array.from(envAligned),
    eegSignal: Array.from(eegAligned),
    lagsMs,
    crossCorrelation,
    peakCorrelation,
    peakLagMs,
    coherenceFreqsHz: coh.freqs,
    coherenceValues: coh.coherence,
    meanCoherenceLowBand,
    trfLagsMs,
    trfWeights: trfWeights.map((w) => Number(w.toFixed(4))),
    predictionScoreR,
    permutationPValue,
    hasTriggerAlignment: config.hasTriggerAlignment,
    processingTimeMs: performance.now() - t0,
  };
}
