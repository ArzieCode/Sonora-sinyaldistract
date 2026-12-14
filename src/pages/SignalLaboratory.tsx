import React, { useEffect, useMemo, useState } from 'react';
import { Activity, AudioWaveform, Sliders, Sparkles } from 'lucide-react';
import { PlotlyChart } from '../components/charts/PlotlyChart';
import { ProvNumber } from '../components/provenance/ProvNumber';
import { useProvenance } from '../context/ProvenanceContext';
import { EegDataset } from '../dsp/eegOffline';
import { computeMagnitudeSpectrum, computeStftSpectrogram } from '../dsp/fft';
import { filterAudioChannel } from '../dsp/filters';
import { buildLabProvenance } from '../dsp/provenance';
import { spectralSubtractChannel } from '../dsp/spectralSubtraction';
import {
  AudioSignalData,
  FilterType,
  LabTopicId,
  NavPageId,
  SignalLabParams,
} from '../types/sonora';
import { getCssVar } from '../utils/themeVars';

type LabSourceMode = 'synthetic' | 'audio' | 'eeg';

interface SignalLaboratoryProps {
  params: SignalLabParams;
  noisyAudio: AudioSignalData | null;
  eegDataset: EegDataset | null;
  eegFocusChannel: string;
  isDark: boolean;
  onUpdateParams: (patch: Partial<SignalLabParams>) => void;
  onNavigate?: (page: NavPageId) => void;
}

const TOPICS: Array<{ id: LabTopicId; label: string }> = [
  { id: 'sampling', label: 'Sampling & Kuantisasi' },
  { id: 'sinusoidal', label: 'Sinyal Sinusoidal & Komposit' },
  { id: 'fourier', label: 'Transformasi Fourier (FFT & STFT)' },
  { id: 'filtering', label: 'Filter FIR & IIR' },
  { id: 'spectral-subtraction', label: 'Spectral Subtraction & Rekonstruksi' },
];

export const SignalLaboratory: React.FC<SignalLaboratoryProps> = ({
  params,
  noisyAudio,
  eegDataset,
  eegFocusChannel,
  isDark,
  onUpdateParams,
  onNavigate,
}) => {
  const { registerRecords } = useProvenance();

  const [sourceMode, setSourceMode] = useState<LabSourceMode>(() => {
    if (noisyAudio && !noisyAudio.isDemoData) return 'audio';
    if (eegDataset && !eegDataset.isSyntheticCalibration) return 'eeg';
    if (noisyAudio) return 'audio';
    if (eegDataset) return 'eeg';
    return 'synthetic';
  });
  const [userLockedSource, setUserLockedSource] = useState<boolean>(false);

  const [selectedEegCh, setSelectedEegCh] = useState<string>(
    eegFocusChannel || eegDataset?.channelNames[0] || ''
  );
  const [windowStartSec, setWindowStartSec] = useState<number>(0);
  const [windowDurSec, setWindowDurSec] = useState<number>(2.0);
  const [showFullFreqAxis, setShowFullFreqAxis] = useState<boolean>(false);

  // Auto-prefer newly uploaded real Audio or EEG dataset unless user explicitly locked source mode
  useEffect(() => {
    if (userLockedSource) return;
    if (noisyAudio && !noisyAudio.isDemoData) {
      setSourceMode('audio');
      onUpdateParams({ noiseStd: 0 });
    } else if (eegDataset && !eegDataset.isSyntheticCalibration) {
      setSourceMode('eeg');
      onUpdateParams({ noiseStd: 0 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noisyAudio?.id, eegDataset?.id]);

  // Fallback safely if active dataset is cleared
  useEffect(() => {
    if (sourceMode === 'audio' && !noisyAudio) {
      setSourceMode(eegDataset ? 'eeg' : 'synthetic');
    } else if (sourceMode === 'eeg' && !eegDataset) {
      setSourceMode(noisyAudio ? 'audio' : 'synthetic');
    }
  }, [sourceMode, noisyAudio, eegDataset]);

  // Keep EEG channel valid
  const activeEegChannel = useMemo(() => {
    if (!eegDataset || eegDataset.channelNames.length === 0) return '';
    if (selectedEegCh && eegDataset.channelNames.includes(selectedEegCh)) return selectedEegCh;
    if (eegFocusChannel && eegDataset.channelNames.includes(eegFocusChannel)) return eegFocusChannel;
    return eegDataset.channelNames[0];
  }, [eegDataset, selectedEegCh, eegFocusChannel]);

  const activeDurationSec = useMemo(() => {
    if (sourceMode === 'audio' && noisyAudio) return noisyAudio.durationSec;
    if (sourceMode === 'eeg' && eegDataset) return eegDataset.durationSec;
    return 1.0;
  }, [sourceMode, noisyAudio, eegDataset]);

  // Clamp window & filter cutoffs when source changes
  useEffect(() => {
    if (sourceMode === 'synthetic') {
      setWindowStartSec(0);
      setWindowDurSec(1.0);
      return;
    }
    const maxDur = activeDurationSec;
    const defaultDur = sourceMode === 'eeg' ? Math.min(4.0, maxDur) : Math.min(1.5, maxDur);
    setWindowStartSec(0);
    setWindowDurSec(Number(Math.max(0.25, defaultDur).toFixed(2)));

    const fs =
      sourceMode === 'audio' && noisyAudio
        ? noisyAudio.sampleRate
        : sourceMode === 'eeg' && eegDataset
          ? eegDataset.samplingRateHz
          : params.sampleRateHz;
    const nyq = fs / 2;
    const nextLow =
      sourceMode === 'eeg'
        ? Math.max(0.5, Math.min(params.cutoffHz, Math.max(1, nyq * 0.25)))
        : Math.max(20, Math.min(params.cutoffHz, Math.floor(nyq * 0.75)));
    const nextHigh =
      sourceMode === 'eeg'
        ? Math.max(nextLow + 1, Math.min(Math.max(params.cutoffHighHz, 30), nyq - 1))
        : Math.max(nextLow + 40, Math.min(params.cutoffHighHz, Math.floor(nyq * 0.9)));
    onUpdateParams({
      cutoffHz: Number(nextLow.toFixed(1)),
      cutoffHighHz: Number(nextHigh.toFixed(1)),
      ...(sourceMode === 'eeg' && fs <= 512 && params.topic === 'sinusoidal'
        ? { topic: 'filtering' }
        : {}),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceMode, noisyAudio?.id, eegDataset?.id]);

  const effectiveFs = useMemo(() => {
    if (sourceMode === 'audio' && noisyAudio) return noisyAudio.sampleRate;
    if (sourceMode === 'eeg' && eegDataset) return eegDataset.samplingRateHz;
    return params.sampleRateHz;
  }, [sourceMode, noisyAudio, eegDataset, params.sampleRateHz]);

  const nyquist = effectiveFs / 2;
  const isDemoActive =
    sourceMode === 'synthetic' ||
    (sourceMode === 'audio' && Boolean(noisyAudio?.isDemoData)) ||
    (sourceMode === 'eeg' && Boolean(eegDataset?.isSyntheticCalibration));

  const isRealDataMode = sourceMode !== 'synthetic';

  useEffect(() => {
    registerRecords(
      buildLabProvenance(params, {
        sourceMode,
        datasetName:
          sourceMode === 'audio'
            ? noisyAudio?.name
            : sourceMode === 'eeg'
              ? eegDataset?.name
              : undefined,
        channelName: sourceMode === 'eeg' ? activeEegChannel : undefined,
        isDemoData: isDemoActive,
        effectiveFs,
        windowStartSec,
        windowDurSec,
      })
    );
  }, [
    params,
    sourceMode,
    noisyAudio?.name,
    eegDataset?.name,
    activeEegChannel,
    isDemoActive,
    effectiveFs,
    windowStartSec,
    windowDurSec,
    registerRecords,
  ]);

  const sim = useMemo(() => {
    const fs = effectiveFs;

    let clean: Float32Array;
    let time: number[];

    if (sourceMode === 'audio' && noisyAudio) {
      const total = noisyAudio.samples.length;
      const startIdx = Math.max(0, Math.min(total - 64, Math.floor(windowStartSec * fs)));
      const endIdx = Math.min(
        total,
        Math.max(startIdx + 64, Math.floor((windowStartSec + windowDurSec) * fs))
      );
      clean = noisyAudio.samples.slice(startIdx, endIdx);
      time = Array.from({ length: clean.length }, (_, i) =>
        Number(((startIdx + i) / fs).toFixed(4))
      );
    } else if (sourceMode === 'eeg' && eegDataset && activeEegChannel) {
      const chVec = eegDataset.channels[activeEegChannel];
      const total = chVec.length;
      const startIdx = Math.max(0, Math.min(total - 32, Math.floor(windowStartSec * fs)));
      const endIdx = Math.min(
        total,
        Math.max(startIdx + 32, Math.floor((windowStartSec + windowDurSec) * fs))
      );
      clean = chVec.slice(startIdx, endIdx);
      time = Array.from({ length: clean.length }, (_, i) =>
        Number(((startIdx + i) / fs).toFixed(4))
      );
    } else {
      const durationSec = 1.0;
      const n = Math.floor(fs * durationSec);
      time = new Array<number>(n);
      clean = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / fs;
        time[i] = Number(t.toFixed(4));
        const s1 =
          params.amplitude * Math.sin(2 * Math.PI * params.freq1Hz * t + params.phaseRad);
        const s2 =
          params.topic === 'sinusoidal' ||
          params.topic === 'fourier' ||
          params.topic === 'filtering'
            ? 0.45 * params.amplitude * Math.sin(2 * Math.PI * params.freq2Hz * t)
            : 0;
        clean[i] = s1 + s2;
      }
    }

    const n = clean.length;
    const noisy = new Float32Array(n);
    const quantized = new Float32Array(n);

    // Measure peak & std so quantization & additive test noise scale faithfully to EEG (µV) or Audio ([-1,1])
    let maxAbs = 0;
    let mean = 0;
    for (let i = 0; i < n; i++) {
      mean += clean[i];
      const a = Math.abs(clean[i]);
      if (a > maxAbs) maxAbs = a;
    }
    mean /= Math.max(1, n);
    let varSum = 0;
    for (let i = 0; i < n; i++) {
      const d = clean[i] - mean;
      varSum += d * d;
    }
    const signalStd = Math.sqrt(varSum / Math.max(1, n));
    const maxRange =
      sourceMode === 'synthetic'
        ? Math.max(1.2, params.amplitude * 1.6)
        : Math.max(1e-4, maxAbs * 1.05);
    const noiseScale = sourceMode === 'eeg' ? Math.max(1, signalStd * 1.5) : 1;

    // Deterministic LCG PRNG for reproducible test noise
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296 - 0.5;
    };

    const qLevels = Math.pow(2, params.quantizationBits) - 1;
    for (let i = 0; i < n; i++) {
      const val = clean[i];
      const norm = Math.max(0, Math.min(1, (val + maxRange) / (2 * maxRange)));
      quantized[i] = (Math.round(norm * qLevels) / qLevels) * 2 * maxRange - maxRange;
      noisy[i] = val + (params.noiseStd > 0 ? nextRand() * 2 * params.noiseStd * noiseScale : 0);
    }

    const minCut = fs <= 512 ? 0.5 : 10;
    const c1 = Math.max(minCut, Math.min(params.cutoffHz, fs * 0.45));
    const c2 = Math.max(c1 + (fs <= 512 ? 1 : 20), Math.min(params.cutoffHighHz, fs * 0.48));

    let processed: Float32Array = quantized;
    if (params.topic === 'filtering') {
      processed = filterAudioChannel(
        noisy,
        {
          architecture: params.filterArchitecture,
          type: params.filterType,
          cutoffHz: c1,
          cutoffHighHz: c2,
          order: params.filterOrder,
          sampleRate: fs,
          windowType: 'hamming',
          zeroPhase: true,
        },
        { unclamped: sourceMode === 'eeg' }
      );
    } else if (params.topic === 'spectral-subtraction') {
      const specFrame = n >= 512 && fs > 1000 ? 512 : n >= 256 ? 256 : 128;
      processed = spectralSubtractChannel(noisy, fs, {
        frameSize: specFrame as 256 | 512,
        overlapRatio: 0.5,
        subtractionFactor: params.subtractionAlpha,
        noiseSource: 'minimum-percentile',
        noiseSegmentSec: Math.min(0.25, n / fs / 2),
      });
    }

    const activeVec =
      params.topic === 'sampling'
        ? quantized
        : params.topic === 'filtering' || params.topic === 'spectral-subtraction'
          ? processed
          : noisy;

    // Choose adaptive FFT size up to 2048 fitting signal length
    const maxPow2 = Math.pow(2, Math.floor(Math.log2(Math.max(64, n))));
    const fftSize = Math.max(64, Math.min(fs > 2000 ? 2048 : 1024, maxPow2));
    const fftRaw = computeMagnitudeSpectrum(
      params.topic === 'sampling' ? clean : noisy,
      fs,
      fftSize,
      'hann'
    );
    const fftActive = computeMagnitudeSpectrum(activeVec, fs, fftSize, 'hann');

    const stftWin = Math.max(64, Math.min(fs <= 512 ? 256 : 512, maxPow2));
    const stftRaw = computeStftSpectrogram(activeVec, fs, stftWin, 'hann', 110);
    const tOffset = time[0] ?? 0;

    // Downsample time-domain plot points for smooth rendering on 44.1kHz+ audio
    const maxPlotPts = 2200;
    const stride = Math.max(1, Math.floor(n / maxPlotPts));
    const plotTime: number[] = [];
    const plotClean: number[] = [];
    const plotNoisy: number[] = [];
    const plotActive: number[] = [];
    for (let i = 0; i < n; i += stride) {
      plotTime.push(time[i]);
      plotClean.push(clean[i]);
      plotNoisy.push(noisy[i]);
      plotActive.push(activeVec[i]);
    }

    // Frequency display limit (especially crisp for EEG 0-60 Hz)
    const maxDisplayFreq =
      !showFullFreqAxis && sourceMode === 'eeg'
        ? Math.min(60, nyquist)
        : !showFullFreqAxis && sourceMode === 'audio'
          ? Math.min(8000, nyquist)
          : nyquist;

    const fftCutIdx = fftRaw.frequencies.findIndex((f) => f > maxDisplayFreq);
    const fftSliceEnd = fftCutIdx === -1 ? fftRaw.frequencies.length : fftCutIdx;

    const stftCutIdx = stftRaw.frequencies.findIndex((f) => f > maxDisplayFreq);
    const stftSliceEnd = stftCutIdx === -1 ? stftRaw.frequencies.length : stftCutIdx;

    return {
      plotTime,
      plotClean,
      plotNoisy,
      plotActive,
      fftFreqs: fftRaw.frequencies.slice(0, fftSliceEnd),
      fftRawMag: fftRaw.magnitudeLinear.slice(0, fftSliceEnd),
      fftActiveMag: fftActive.magnitudeLinear.slice(0, fftSliceEnd),
      stftTimes: stftRaw.times.map((t) => Number((t + tOffset).toFixed(2))),
      stftFreqs: stftRaw.frequencies.slice(0, stftSliceEnd),
      stftZDb: stftRaw.zDb.slice(0, stftSliceEnd),
      maxDisplayFreq,
      amplitudeUnit: sourceMode === 'eeg' ? 'Amplitudo (µV)' : 'Amplitudo',
      fftUnit: sourceMode === 'eeg' ? 'Magnitudo (µV)' : 'Magnitudo Linear',
    };
  }, [
    effectiveFs,
    sourceMode,
    noisyAudio,
    eegDataset,
    activeEegChannel,
    windowStartSec,
    windowDurSec,
    params,
    showFullFreqAxis,
    nyquist,
  ]);

  const isAliasing =
    sourceMode === 'synthetic' && (params.freq1Hz >= nyquist || params.freq2Hz >= nyquist);

  const plotColors = useMemo(() => {
    void isDark;
    return {
      primary: getCssVar('--signal-denoised', '#1B9AAA'),
      muted: getCssVar('--signal-noisy', '#5E6E7B'),
      alt: getCssVar('--signal-reference', '#4C8F47'),
    };
  }, [isDark]);

  const linePrimary = plotColors.primary;
  const lineMuted = plotColors.muted;
  const lineAlt = plotColors.alt;

  const fsKind = isDemoActive ? 'DEMO' : 'Terukur';
  const minCut = effectiveFs <= 512 ? 0.5 : 20;
  const maxCut = Math.max(minCut + 2, Number((nyquist * 0.9).toFixed(1)));
  const cutStep = effectiveFs <= 512 ? 0.5 : 10;

  const handleSelectSource = (mode: LabSourceMode) => {
    setUserLockedSource(true);
    setSourceMode(mode);
    if (mode !== 'synthetic') {
      onUpdateParams({ noiseStd: 0 });
    } else if (params.noiseStd === 0) {
      onUpdateParams({ noiseStd: 0.25 });
    }
  };

  return (
    <div className="space-y-6">
      {/* DEMO Banner ONLY when synthetic simulation or demo dataset is active */}
      {isDemoActive && (
        <div
          role="status"
          className="sonora-demo-banner flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13.5px] font-bold"
        >
          <span>
            {sourceMode === 'synthetic'
              ? 'SIMULASI EDUKASIONAL · Sinyal di laboratorium ini dibangkitkan secara sintetis untuk pembelajaran DSP'
              : 'DATA DEMO AKTIF · Dataset contoh sedang diperiksa pada Laboratorium Sinyal'}
          </span>
          <span className="font-mono text-[12px] uppercase tracking-wider opacity-95">DEMO DATA</span>
        </div>
      )}

      {/* Source Selector & Parameter Controls */}
      <section className="sonora-card sonora-accent-ocean p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b sonora-divider pb-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[18px] sm:text-[20px] text-[var(--heading)]">
                Laboratorium Sinyal Interaktif
              </h2>
              <span
                data-prov-ignore="true"
                className={`rounded-full px-3 py-0.5 text-[11.5px] font-bold ${
                  !isDemoActive
                    ? 'bg-[var(--success)]/15 text-[var(--success)]'
                    : 'bg-[var(--demo-bg)] text-[var(--demo-text)]'
                }`}
              >
                {sourceMode === 'audio'
                  ? `Audio: ${noisyAudio?.name}`
                  : sourceMode === 'eeg'
                    ? `EEG: ${eegDataset?.name} (${activeEegChannel})`
                    : 'Simulasi Sintetis'}
              </span>
            </div>
            <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">
              {isRealDataMode
                ? 'Setiap perubahan slider filter, kuantisasi, atau jendela waktu langsung memproses ulang data Audio/EEG aktif secara seketika.'
                : 'Mode pembelajaran matematis untuk menguji aliasing, kuantisasi, FFT/STFT, dan filtering secara langsung, atau beralih ke Audio/EEG unggahan Anda.'}
            </p>
          </div>

          {isAliasing && (
            <span className="rounded-full border-2 border-[var(--accent-warm)] bg-[var(--accent-warm)]/20 px-3.5 py-1 text-[12.5px] font-bold text-[var(--heading)]">
              Peringatan Aliasing · f ≥ Fs/
              <span data-prov-ignore="true">2</span> (
              <ProvNumber id="lab.metric.nyquist" kind="Dihitung" compact>
                {nyquist} Hz
              </ProvNumber>
              )
            </span>
          )}
        </div>

        {/* Signal Source Switcher */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] font-bold text-[var(--heading)]">Sumber Sinyal:</span>
            <button
              type="button"
              disabled={!noisyAudio}
              onClick={() => handleSelectSource('audio')}
              className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-[12.5px] font-bold transition-colors disabled:opacity-45 ${
                sourceMode === 'audio'
                  ? 'border-[var(--accent-text)] bg-[var(--accent-text)] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <AudioWaveform className="h-3.5 w-3.5" />
              Audio Input {noisyAudio ? 'Aktif' : '(Kosong)'}
            </button>
            <button
              type="button"
              disabled={!eegDataset}
              onClick={() => handleSelectSource('eeg')}
              className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-[12.5px] font-bold transition-colors disabled:opacity-45 ${
                sourceMode === 'eeg'
                  ? 'border-[var(--accent-text)] bg-[var(--accent-text)] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Activity className="h-3.5 w-3.5" />
              Dataset EEG {eegDataset ? 'Aktif' : '(Kosong)'}
            </button>
            <button
              type="button"
              onClick={() => handleSelectSource('synthetic')}
              className={`inline-flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-[12.5px] font-bold transition-colors ${
                sourceMode === 'synthetic'
                  ? 'border-[var(--accent-coral)] bg-[var(--accent-coral)] text-white'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Simulasi Sintetis (Demo)
            </button>
          </div>

          {(!noisyAudio || !eegDataset) && onNavigate && (
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              {!noisyAudio && (
                <button
                  type="button"
                  onClick={() => onNavigate('audio')}
                  className="rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-bold text-[var(--accent-text)] hover:border-[var(--accent)]"
                >
                  + Unggah / Rekam Audio
                </button>
              )}
              {!eegDataset && (
                <button
                  type="button"
                  onClick={() => onNavigate('eeg')}
                  className="rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-bold text-[var(--accent-coral)] hover:border-[var(--accent-coral)]"
                >
                  + Unggah Dataset EEG
                </button>
              )}
            </div>
          )}
        </div>

        {/* Topic Selector */}
        <div className="mt-4 flex flex-wrap gap-2">
          {TOPICS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onUpdateParams({ topic: t.id })}
              className={`rounded-full border-2 px-4 py-1.5 text-[12.5px] font-bold transition-colors duration-150 ${
                params.topic === t.id
                  ? 'border-[var(--accent-text)] bg-[var(--accent-text)] text-white'
                  : 'border-[var(--border)] bg-[var(--surface-alt)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Dynamic Sliders Adapted to Active Data Source */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {isRealDataMode ? (
            <>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                  <span className="text-[var(--text-secondary)]">Sampling Rate Dataset (Fs)</span>
                  <ProvNumber id="lab.param.fs" kind={fsKind} compact className="font-mono font-semibold">
                    {effectiveFs} Hz
                  </ProvNumber>
                </div>
                <div className="mt-2 flex items-center justify-between rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3 py-1.5 font-mono text-[12px]">
                  <span className="text-[var(--text-secondary)]">Nyquist:</span>
                  <ProvNumber id="lab.metric.nyquist" kind="Dihitung" compact>
                    {nyquist} Hz
                  </ProvNumber>
                </div>
              </div>

              {sourceMode === 'eeg' && eegDataset ? (
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                    <span className="text-[var(--text-secondary)]">Kanal EEG Fokus</span>
                    <span data-prov-ignore="true" className="font-mono font-semibold text-[var(--heading)]">
                      {activeEegChannel}
                    </span>
                  </div>
                  <select
                    data-prov-ignore="true"
                    value={activeEegChannel}
                    onChange={(e) => setSelectedEegCh(e.target.value)}
                    className="sonora-select mt-1.5 w-full px-3 py-1.5 font-mono text-[12.5px]"
                  >
                    {eegDataset.channelNames.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                    <span className="text-[var(--text-secondary)]">Durasi Total Sumber</span>
                    <span data-prov-ignore="true" className="font-mono font-semibold text-[var(--heading)]">
                      {activeDurationSec.toFixed(2)} s
                    </span>
                  </div>
                  <div
                    data-prov-ignore="true"
                    className="mt-2 truncate rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3 py-1.5 font-mono text-[12px] text-[var(--text-secondary)]"
                  >
                    {noisyAudio?.channels ?? 1} kanal · {noisyAudio?.format ?? 'AUDIO'}
                  </div>
                </div>
              )}

              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                  <span className="text-[var(--text-secondary)]">Mulai Jendela Waktu</span>
                  <span data-prov-ignore="true" className="font-mono font-semibold">
                    {windowStartSec.toFixed(2)} s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, Number((activeDurationSec - 0.25).toFixed(2)))}
                  step={Math.max(0.05, Number((activeDurationSec / 100).toFixed(2)))}
                  value={windowStartSec}
                  onChange={(e) => {
                    const nextStart = Number(e.target.value);
                    setWindowStartSec(nextStart);
                    if (nextStart + windowDurSec > activeDurationSec) {
                      setWindowDurSec(Math.max(0.25, Number((activeDurationSec - nextStart).toFixed(2))));
                    }
                  }}
                  className="sonora-slider mt-2.5 w-full"
                />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                  <span className="text-[var(--text-secondary)]">Lebar Jendela Inspeksi</span>
                  <span data-prov-ignore="true" className="font-mono font-semibold">
                    {windowDurSec.toFixed(2)} s
                  </span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={Math.max(0.25, Number(Math.min(12, activeDurationSec - windowStartSec).toFixed(2)))}
                  step={0.05}
                  value={windowDurSec}
                  onChange={(e) => setWindowDurSec(Number(e.target.value))}
                  className="sonora-slider mt-2.5 w-full"
                />
              </div>
            </>
          ) : (
            <>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                  <span className="text-[var(--text-secondary)]">Sampling Rate (Fs)</span>
                  <ProvNumber id="lab.param.fs" kind="DEMO" compact className="font-mono font-semibold">
                    {params.sampleRateHz} Hz
                  </ProvNumber>
                </div>
                <input
                  type="range"
                  min={200}
                  max={4000}
                  step={100}
                  value={params.sampleRateHz}
                  onChange={(e) => onUpdateParams({ sampleRateHz: Number(e.target.value) })}
                  className="sonora-slider mt-2 w-full"
                />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                  <span className="text-[var(--text-secondary)]">Frekuensi Sinyal f₁</span>
                  <ProvNumber id="lab.param.f1" kind="DEMO" compact className="font-mono font-semibold">
                    {params.freq1Hz} Hz
                  </ProvNumber>
                </div>
                <input
                  type="range"
                  min={5}
                  max={1200}
                  step={5}
                  value={params.freq1Hz}
                  onChange={(e) => onUpdateParams({ freq1Hz: Number(e.target.value) })}
                  className="sonora-slider mt-2 w-full"
                />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                  <span className="text-[var(--text-secondary)]">Frekuensi Komposit f₂</span>
                  <ProvNumber id="lab.param.f2" kind="DEMO" compact className="font-mono font-semibold">
                    {params.freq2Hz} Hz
                  </ProvNumber>
                </div>
                <input
                  type="range"
                  min={10}
                  max={1500}
                  step={10}
                  value={params.freq2Hz}
                  onChange={(e) => onUpdateParams({ freq2Hz: Number(e.target.value) })}
                  className="sonora-slider mt-2 w-full"
                />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                  <span className="text-[var(--text-secondary)]">Amplitudo &amp; Fase</span>
                  <ProvNumber id="lab.param.amp_phase" kind="DEMO" compact className="font-mono font-semibold">
                    {params.amplitude.toFixed(2)} · {params.phaseRad.toFixed(2)} rad
                  </ProvNumber>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input
                    type="range"
                    min={0.2}
                    max={1.0}
                    step={0.05}
                    value={params.amplitude}
                    onChange={(e) => onUpdateParams({ amplitude: Number(e.target.value) })}
                    className="sonora-slider w-full"
                  />
                  <input
                    type="range"
                    min={0}
                    max={6.28}
                    step={0.1}
                    value={params.phaseRad}
                    onChange={(e) => onUpdateParams({ phaseRad: Number(e.target.value) })}
                    className="sonora-slider w-full"
                  />
                </div>
              </div>
            </>
          )}

          {/* Row 2: Processing Controls shared across Synthetic / Audio / EEG */}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
              <span className="text-[var(--text-secondary)]">Resolusi Kuantisasi</span>
              <ProvNumber id="lab.param.bits" kind="Parameter" compact className="font-mono font-semibold">
                {params.quantizationBits}-bit
              </ProvNumber>
            </div>
            <input
              type="range"
              min={2}
              max={16}
              step={1}
              value={params.quantizationBits}
              onChange={(e) => onUpdateParams({ quantizationBits: Number(e.target.value) })}
              className="sonora-slider mt-2 w-full"
            />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
              <span className="text-[var(--text-secondary)]">
                {isRealDataMode ? 'Injeksi Noise Uji (σ)' : 'Level Noise (σ)'}
              </span>
              <ProvNumber id="lab.param.noise" kind="Parameter" compact className="font-mono font-semibold">
                {params.noiseStd.toFixed(2)}
              </ProvNumber>
            </div>
            <input
              type="range"
              min={0}
              max={0.8}
              step={0.05}
              value={params.noiseStd}
              onChange={(e) => onUpdateParams({ noiseStd: Number(e.target.value) })}
              className="sonora-slider mt-2 w-full"
            />
          </div>

          {params.topic === 'spectral-subtraction' ? (
            <div className="min-w-0 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                <span className="text-[var(--text-secondary)]">Faktor Pengurangan Spektral (α)</span>
                <span data-prov-ignore="true" className="font-mono font-semibold text-[var(--heading)]">
                  α = {params.subtractionAlpha.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={3.5}
                step={0.1}
                value={params.subtractionAlpha}
                onChange={(e) => onUpdateParams({ subtractionAlpha: Number(e.target.value) })}
                className="sonora-slider mt-2 w-full"
              />
            </div>
          ) : (
            <>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                  <span className="text-[var(--text-secondary)]">
                    Cutoff f₁ {params.filterType === 'bandpass' || params.filterType === 'bandstop' ? '& f₂' : ''}
                  </span>
                  <ProvNumber id="lab.param.cutoff" kind="Parameter" compact className="font-mono font-semibold">
                    {params.cutoffHz}
                    {params.filterType === 'bandpass' || params.filterType === 'bandstop'
                      ? `–${params.cutoffHighHz}`
                      : ''}{' '}
                    Hz
                  </ProvNumber>
                </div>
                <div className="mt-1.5 space-y-1.5">
                  <input
                    type="range"
                    min={minCut}
                    max={maxCut}
                    step={cutStep}
                    value={Math.min(params.cutoffHz, maxCut)}
                    onChange={(e) => {
                      const nextLow = Number(e.target.value);
                      onUpdateParams({
                        cutoffHz: nextLow,
                        cutoffHighHz: Math.max(nextLow + cutStep * 2, params.cutoffHighHz),
                      });
                    }}
                    className="sonora-slider w-full"
                  />
                  {(params.filterType === 'bandpass' || params.filterType === 'bandstop') && (
                    <input
                      type="range"
                      min={Math.min(maxCut, params.cutoffHz + cutStep)}
                      max={Math.max(minCut + 2, Number((nyquist * 0.96).toFixed(1)))}
                      step={cutStep}
                      value={Math.min(params.cutoffHighHz, nyquist * 0.96)}
                      onChange={(e) => onUpdateParams({ cutoffHighHz: Number(e.target.value) })}
                      className="sonora-slider w-full"
                    />
                  )}
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                  <span className="text-[var(--text-secondary)]">Jenis, Arsitektur &amp; Orde</span>
                  <ProvNumber id="lab.param.order" kind="Parameter" compact className="font-mono font-semibold">
                    {params.filterArchitecture} · Ord {params.filterOrder}
                  </ProvNumber>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <select
                    data-prov-ignore="true"
                    value={params.filterType}
                    onChange={(e) => onUpdateParams({ filterType: e.target.value as FilterType })}
                    className="sonora-select px-2.5 py-1 text-[11.5px]"
                  >
                    <option value="lowpass">LPF</option>
                    <option value="highpass">HPF</option>
                    <option value="bandpass">BPF</option>
                    <option value="bandstop">Notch</option>
                  </select>
                  <select
                    data-prov-ignore="true"
                    value={params.filterArchitecture}
                    onChange={(e) =>
                      onUpdateParams({
                        filterArchitecture: e.target.value as 'FIR' | 'IIR',
                        filterOrder: e.target.value === 'FIR' ? 32 : 4,
                      })
                    }
                    className="sonora-select px-2.5 py-1 text-[11.5px]"
                  >
                    <option value="FIR">FIR</option>
                    <option value="IIR">IIR</option>
                  </select>
                  <input
                    type="range"
                    min={2}
                    max={params.filterArchitecture === 'FIR' ? 64 : 8}
                    step={params.filterArchitecture === 'FIR' ? 2 : 1}
                    value={params.filterOrder}
                    onChange={(e) => onUpdateParams({ filterOrder: Number(e.target.value) })}
                    className="sonora-slider min-w-[70px] flex-1"
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Immediate Live Visualizations + Cream Legend Card */}
      <section className="space-y-4">
        <div
          className="sonora-card-cream flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-[13px]"
          data-prov-ignore="true"
        >
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-bold text-[var(--heading)]">Legenda Kurva Laboratorium:</span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: lineAlt }} />
              {isRealDataMode ? 'Sinyal Asli Segmen' : 'Sinyal Ideal'}
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: lineMuted }} />
              Sinyal Masukan (+ Noise Uji)
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: linePrimary }} />
              Hasil Pemrosesan Aktif
            </span>
          </div>

          {isRealDataMode && (
            <button
              type="button"
              onClick={() => setShowFullFreqAxis((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[12px] font-bold text-[var(--heading)] hover:border-[var(--accent)]"
            >
              <Sliders className="h-3 w-3" />
              {showFullFreqAxis ? 'Fokus Pita Utama' : `Rentang Penuh (${nyquist} Hz)`}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <div className="sonora-card sonora-accent-coral p-4 sm:p-5">
            <h3 className="text-[16px] sm:text-[16.5px] text-[var(--heading)]">
              <span data-prov-ignore="true">Gambar 1. </span>
              Domain Waktu (
              <span data-prov-ignore="true">
                {sim.plotTime[0]?.toFixed(2) ?? '0.00'}–
                {sim.plotTime[sim.plotTime.length - 1]?.toFixed(2) ?? '1.00'} detik
              </span>
              )
            </h3>
            <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
              Perbandingan gelombang masukan dan hasil pemrosesan interaktif secara langsung.
            </p>
            <PlotlyChart
              isDark={isDark}
              height={240}
              data={[
                ...(params.noiseStd > 0 || !isRealDataMode
                  ? [
                      {
                        x: sim.plotTime,
                        y: sim.plotClean,
                        type: 'scatter' as const,
                        mode: 'lines' as const,
                        name: isRealDataMode ? 'Sinyal Asli' : 'Sinyal Ideal',
                        line: { color: lineAlt, width: 1.2, dash: 'dot' as const },
                      },
                    ]
                  : []),
                {
                  x: sim.plotTime,
                  y: sim.plotNoisy,
                  type: 'scatter',
                  mode: 'lines',
                  name: params.noiseStd > 0 ? 'Sinyal + Noise Uji' : 'Sinyal Asli',
                  line: { color: lineMuted, width: 1.2 },
                },
                {
                  x: sim.plotTime,
                  y: sim.plotActive,
                  type: 'scatter',
                  mode: 'lines',
                  name: 'Hasil Pemrosesan Aktif',
                  line: { color: linePrimary, width: 1.8 },
                },
              ]}
              layout={{
                xaxis: { title: { text: 'Waktu (detik)' } },
                yaxis: { title: { text: sim.amplitudeUnit } },
              }}
            />
          </div>

          <div className="sonora-card sonora-accent-warm p-4 sm:p-5">
            <h3 className="text-[16px] sm:text-[16.5px] text-[var(--heading)]">
              <span data-prov-ignore="true">Gambar 2. </span>
              Spektrum Magnitudo FFT (
              <ProvNumber id="lab.metric.nyquist" kind="Dihitung" compact>
                0–{sim.maxDisplayFreq} Hz
              </ProvNumber>
              )
            </h3>
            <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
              Distribusi magnitudo frekuensi satu sisi sebelum dan sesudah kuantisasi atau filtering digital.
            </p>
            <PlotlyChart
              isDark={isDark}
              height={240}
              data={[
                {
                  x: sim.fftFreqs,
                  y: sim.fftRawMag,
                  type: 'scatter',
                  mode: 'lines',
                  name: 'Sebelum Proses',
                  line: { color: lineMuted, width: 1.3 },
                },
                {
                  x: sim.fftFreqs,
                  y: sim.fftActiveMag,
                  type: 'scatter',
                  mode: 'lines',
                  name: 'Sesudah Proses',
                  line: { color: linePrimary, width: 1.8 },
                },
              ]}
              layout={{
                xaxis: { title: { text: 'Frekuensi (Hz)' } },
                yaxis: { title: { text: sim.fftUnit } },
              }}
            />
          </div>

          <div className="sonora-card sonora-accent-ocean p-4 sm:p-5 xl:col-span-2">
            <h3 className="text-[16px] sm:text-[16.5px] text-[var(--heading)]">
              <span data-prov-ignore="true">Gambar 3. </span>
              Spektrogram STFT Sinyal Aktif
            </h3>
            <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
              Peta energi waktu-frekuensi (dB) pada segmen yang sedang diinspeksi untuk mengamati perubahan komponen spektral.
            </p>
            <PlotlyChart
              isDark={isDark}
              height={225}
              data={[
                {
                  x: sim.stftTimes,
                  y: sim.stftFreqs,
                  z: sim.stftZDb,
                  type: 'heatmap',
                  colorscale: 'Viridis',
                  colorbar: { thickness: 10, title: { text: 'dB' } },
                },
              ]}
              layout={{
                xaxis: { title: { text: 'Waktu (detik)' } },
                yaxis: { title: { text: 'Frekuensi (Hz)' } },
              }}
            />
          </div>
        </div>
      </section>
    </div>
  );
};
