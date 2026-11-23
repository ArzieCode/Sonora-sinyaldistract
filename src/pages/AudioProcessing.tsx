import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Pause, Play, Square, Upload, Wand2 } from 'lucide-react';
import { PlotlyChart } from '../components/charts/PlotlyChart';
import { MethodComparisonResult } from '../dsp/blockProcessor';
import { computeStftSpectrogram } from '../dsp/fft';
import { designDigitalFilter } from '../dsp/filters';
import { downsampleWaveform } from '../dsp/metrics';
import { DataScenario, SyntheticNoiseKind } from '../dsp/scenarios';
import { SpectralSubtractionConfig } from '../dsp/spectralSubtraction';
import { AudioSignalData, FilterConfig, FilterType, WindowType } from '../types/sonora';

interface AudioProcessingProps {
  noisyAudio: AudioSignalData | null;
  referenceAudio: AudioSignalData | null;
  results: MethodComparisonResult[];
  activeMethod: 'fir' | 'iir' | 'spectral';
  onChangeActiveMethod: (m: 'fir' | 'iir' | 'spectral') => void;
  scenario: DataScenario;
  syntheticNoiseKind: SyntheticNoiseKind;
  syntheticSnrDb: number;
  noiseSegmentSec: number;
  isRecording: boolean;
  recordingDurationSec: number;
  micLevelDb: number;
  micLevelPct: number;
  isRunningComparison: boolean;
  firConfig: FilterConfig;
  iirConfig: FilterConfig;
  spectralConfig: SpectralSubtractionConfig;
  isDark: boolean;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onUploadNoisy: (file: File) => void;
  onUploadReference: (file: File) => void;
  onSelectScenario: (s: DataScenario) => void;
  onChangeSyntheticNoise: (k: SyntheticNoiseKind) => void;
  onChangeSyntheticSnr: (db: number) => void;
  onApplyScenarioA: () => void;
  onChangeNoiseSegmentSec: (sec: number) => void;
  onUpdateFir: (patch: Partial<FilterConfig>) => void;
  onUpdateIir: (patch: Partial<FilterConfig>) => void;
  onUpdateSpectral: (patch: Partial<SpectralSubtractionConfig>) => void;
  onRunProcessing: () => void;
}

export const AudioProcessing: React.FC<AudioProcessingProps> = ({
  noisyAudio,
  referenceAudio,
  results,
  activeMethod,
  onChangeActiveMethod,
  scenario,
  syntheticNoiseKind,
  syntheticSnrDb,
  noiseSegmentSec,
  isRecording,
  recordingDurationSec,
  micLevelDb,
  micLevelPct,
  isRunningComparison,
  firConfig,
  iirConfig,
  spectralConfig,
  isDark,
  onStartRecording,
  onStopRecording,
  onUploadNoisy,
  onUploadReference,
  onSelectScenario,
  onChangeSyntheticNoise,
  onChangeSyntheticSnr,
  onApplyScenarioA,
  onChangeNoiseSegmentSec,
  onUpdateFir,
  onUpdateIir,
  onUpdateSpectral,
  onRunProcessing,
}) => {
  const noisyInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);

  const [playbackTrack, setPlaybackTrack] = useState<'original' | 'processed'>('original');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playTimeSec, setPlayTimeSec] = useState(0);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const activeResult = useMemo(
    () => results.find((r) => r.methodId === activeMethod) ?? results[0] ?? null,
    [results, activeMethod]
  );

  const currentPlaybackUrl =
    playbackTrack === 'processed' && activeResult
      ? activeResult.outputAudio.blobUrl
      : noisyAudio?.blobUrl ?? '';

  useEffect(() => {
    const el = audioElRef.current;
    if (!el) return;
    el.pause();
    setIsPlaying(false);
    setPlayTimeSec(0);
  }, [currentPlaybackUrl]);

  const handlePlayPause = async () => {
    const el = audioElRef.current;
    if (!el || !currentPlaybackUrl) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      await el.play().catch(() => undefined);
      setIsPlaying(true);
    }
  };

  const handleStopPlayback = () => {
    const el = audioElRef.current;
    if (!el) return;
    el.pause();
    el.currentTime = 0;
    setIsPlaying(false);
    setPlayTimeSec(0);
  };

  // Waveforms
  const origWave = useMemo(
    () =>
      noisyAudio
        ? downsampleWaveform(noisyAudio.samples, noisyAudio.sampleRate, 2000)
        : { times: [], amplitudes: [] },
    [noisyAudio]
  );

  const procWave = useMemo(
    () =>
      activeResult
        ? downsampleWaveform(
            activeResult.outputAudio.samples,
            activeResult.outputAudio.sampleRate,
            2000
          )
        : { times: [], amplitudes: [] },
    [activeResult]
  );

  // Spectrograms
  const origSpec = useMemo(
    () =>
      noisyAudio
        ? computeStftSpectrogram(noisyAudio.samples, noisyAudio.sampleRate, 1024, 'hann', 140)
        : null,
    [noisyAudio]
  );

  const procSpec = useMemo(
    () =>
      activeResult
        ? computeStftSpectrogram(
            activeResult.outputAudio.samples,
            activeResult.outputAudio.sampleRate,
            1024,
            'hann',
            140
          )
        : null,
    [activeResult]
  );

  // Filter designs for FIR & IIR inspection
  const fs = noisyAudio?.sampleRate ?? 16000;
  const nyquist = Math.floor(fs / 2);

  const firDesign = useMemo(
    () => designDigitalFilter({ ...firConfig, architecture: 'FIR', sampleRate: fs }),
    [firConfig, fs]
  );
  const iirDesign = useMemo(
    () => designDigitalFilter({ ...iirConfig, architecture: 'IIR', sampleRate: fs }),
    [iirConfig, fs]
  );

  const unitTheta = useMemo(() => {
    const pts = 129;
    return {
      x: Array.from({ length: pts }, (_, i) => Math.cos((i / (pts - 1)) * 2 * Math.PI)),
      y: Array.from({ length: pts }, (_, i) => Math.sin((i / (pts - 1)) * 2 * Math.PI)),
    };
  }, []);

  const lineOrigColor = isDark ? '#98989F' : '#86868B';
  const lineProcColor = isDark ? '#4E8EF7' : '#3478F6';
  const lineAltColor = isDark ? '#38B87A' : '#30A46C';

  return (
    <div className="space-y-6">
      <audio
        ref={audioElRef}
        src={currentPlaybackUrl}
        onTimeUpdate={(e) => setPlayTimeSec(e.currentTarget.currentTime)}
        onEnded={() => setIsPlaying(false)}
      />

      {/* A. AUDIO INPUT & PLAYBACK CONTROLS */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                A. Input Audio &amp; Kontrol Pemutaran
              </h2>
              {noisyAudio?.isDemoData && (
                <span className="text-[11.5px] font-semibold text-[var(--warning)]">
                  DEMO DATA
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              Unggah berkas WAV/MP3/FLAC, tangkap sinyal mikrofon langsung, atau gunakan data demonstrasi terkendali.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => noisyInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
            >
              <Upload className="h-3.5 w-3.5" />
              Unggah Audio
            </button>
            <input
              ref={noisyInputRef}
              type="file"
              accept=".wav,.mp3,.flac,audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadNoisy(file);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => refInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
            >
              Referensi Bersih (Opsional)
            </button>
            <input
              ref={refInputRef}
              type="file"
              accept=".wav,.mp3,.flac,audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadReference(file);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={isRecording ? onStopRecording : onStartRecording}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[12.5px] font-medium text-white transition-colors ${
                isRecording
                  ? 'bg-[var(--error)] hover:opacity-90'
                  : 'bg-[var(--accent)] hover:opacity-90'
              }`}
            >
              {isRecording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              {isRecording
                ? `Berhenti (${recordingDurationSec.toFixed(1)}s)`
                : 'Rekam Mikrofon'}
            </button>
          </div>
        </div>

        {/* Metadata & Playback Bar */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Audio Info */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 sm:grid-cols-4 lg:col-span-7">
            <div>
              <div className="text-[11px] text-[var(--text-secondary)]">Berkas Aktif</div>
              <div className="mt-0.5 truncate font-mono text-[12.5px] font-medium text-[var(--text-primary)]">
                {noisyAudio ? noisyAudio.name : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--text-secondary)]">Sampling Rate</div>
              <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                {noisyAudio ? `${noisyAudio.sampleRate.toLocaleString('id-ID')} Hz` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--text-secondary)]">Durasi</div>
              <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                {noisyAudio ? `${noisyAudio.durationSec.toFixed(2)} s` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--text-secondary)]">Kanal / Sampel</div>
              <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                {noisyAudio
                  ? `${noisyAudio.channels} ch · ${noisyAudio.samples.length.toLocaleString('id-ID')}`
                  : '—'}
              </div>
            </div>

            {isRecording && (
              <div className="col-span-full mt-1 border-t border-[var(--border)] pt-2">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="font-medium text-[var(--error)]">Level Masukan Mikrofon</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    {micLevelDb.toFixed(1)} dBFS
                  </span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[var(--border)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-75"
                    style={{ width: `${micLevelPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Playback Compare Controls */}
          <div className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                Pemutaran Perbandingan Audio
              </span>

              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                <button
                  type="button"
                  onClick={() => setPlaybackTrack('original')}
                  className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium ${
                    playbackTrack === 'original'
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Audio Asli
                </button>
                <button
                  type="button"
                  disabled={!activeResult}
                  onClick={() => setPlaybackTrack('processed')}
                  className={`rounded-md px-2.5 py-1 text-[11.5px] font-medium disabled:opacity-40 ${
                    playbackTrack === 'processed'
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Hasil Filter
                </button>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                disabled={!currentPlaybackUrl}
                onClick={handlePlayPause}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {isPlaying ? 'Jeda' : 'Putar'}
              </button>
              <button
                type="button"
                disabled={!currentPlaybackUrl}
                onClick={handleStopPlayback}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </button>
              <span className="ml-auto font-mono text-[12px] tabular-nums text-[var(--text-secondary)]">
                {playTimeSec.toFixed(2)} s / {noisyAudio ? noisyAudio.durationSec.toFixed(2) : '0.00'} s
              </span>
            </div>
          </div>
        </div>

        {/* Scenario / Demo Data Quick Config */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 text-[12.5px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-medium text-[var(--text-primary)]">Skenario Uji:</span>
            <select
              value={scenario}
              onChange={(e) => onSelectScenario(e.target.value as DataScenario)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[12px]"
            >
              <option value="A">Skenario A — Referensi Bersih + Noise Sintetis (DEMO DATA)</option>
              <option value="B">Skenario B — Rekaman Bising Nyata (Segmen Noise Awal)</option>
              <option value="C">Skenario C — Dua Rekaman Terselaraskan</option>
            </select>

            {scenario === 'A' && (
              <>
                <select
                  value={syntheticNoiseKind}
                  onChange={(e) => onChangeSyntheticNoise(e.target.value as SyntheticNoiseKind)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[12px]"
                >
                  <option value="white">White Noise</option>
                  <option value="hum50">Dengung 50 Hz</option>
                </select>
                <select
                  value={syntheticSnrDb}
                  onChange={(e) => onChangeSyntheticSnr(Number(e.target.value))}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 font-mono text-[12px]"
                >
                  <option value={0}>SNR 0 dB</option>
                  <option value={5}>SNR 5 dB</option>
                  <option value={10}>SNR 10 dB</option>
                  <option value={15}>SNR 15 dB</option>
                </select>
                <button
                  type="button"
                  onClick={onApplyScenarioA}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[12px] font-medium text-[var(--accent)] hover:border-[var(--accent)]"
                >
                  Terapkan Sinyal Uji
                </button>
              </>
            )}

            {scenario === 'B' && (
              <div className="flex items-center gap-2">
                <span className="text-[var(--text-secondary)]">Segmen Noise Awal:</span>
                <input
                  type="number"
                  min={0.5}
                  max={5}
                  step={0.5}
                  value={noiseSegmentSec}
                  onChange={(e) => onChangeNoiseSegmentSec(Number(e.target.value) || 2)}
                  className="w-16 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-[12px]"
                />
                <span className="text-[11.5px] text-[var(--text-secondary)]">detik</span>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!noisyAudio || isRunningComparison || isRecording}
            onClick={onRunProcessing}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45"
          >
            <Wand2 className="h-3.5 w-3.5" />
            {isRunningComparison ? 'Memproses 3 Metode…' : 'Proses & Bandingkan 3 Metode'}
          </button>
        </div>
      </section>

      {/* B. NOISE REDUCTION METHOD CONFIGURATION */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              B. Metode Reduksi Noise Digital
            </h2>
            <p className="text-[12.5px] text-[var(--text-secondary)]">
              Atur parameter untuk Filter FIR, Filter IIR Butterworth, dan Spectral Subtraction.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1">
            {(
              [
                { id: 'fir', label: '1. Filter FIR' },
                { id: 'iir', label: '2. Filter IIR Butterworth' },
                { id: 'spectral', label: '3. Spectral Subtraction' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeActiveMethod(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                  activeMethod === tab.id
                    ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeMethod === 'fir' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">Jenis Filter</label>
              <select
                value={firConfig.type}
                onChange={(e) => onUpdateFir({ type: e.target.value as FilterType })}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[13px]"
              >
                <option value="lowpass">Low-pass</option>
                <option value="highpass">High-pass</option>
                <option value="bandpass">Band-pass</option>
                <option value="bandstop">Band-stop</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">Fungsi Window</label>
              <select
                value={firConfig.windowType}
                onChange={(e) => onUpdateFir({ windowType: e.target.value as WindowType })}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[13px]"
              >
                <option value="hamming">Hamming</option>
                <option value="hann">Hann</option>
                <option value="blackman">Blackman</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Orde Filter ({firConfig.order})
              </label>
              <input
                type="range"
                min={8}
                max={128}
                step={2}
                value={firConfig.order}
                onChange={(e) => onUpdateFir({ order: Number(e.target.value) })}
                className="sonora-slider mt-2.5 w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Cutoff f₁ (Hz)
              </label>
              <input
                type="number"
                min={20}
                max={nyquist - 50}
                value={firConfig.cutoffHz}
                onChange={(e) => onUpdateFir({ cutoffHz: Number(e.target.value) || 200 })}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-[13px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Cutoff f₂ (Hz)
              </label>
              <input
                type="number"
                min={firConfig.cutoffHz + 20}
                max={nyquist - 10}
                disabled={firConfig.type === 'lowpass' || firConfig.type === 'highpass'}
                value={firConfig.cutoffHighHz}
                onChange={(e) => onUpdateFir({ cutoffHighHz: Number(e.target.value) || 3000 })}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-[13px] disabled:opacity-45"
              />
            </div>
          </div>
        )}

        {activeMethod === 'iir' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">Jenis Filter</label>
              <select
                value={iirConfig.type}
                onChange={(e) => onUpdateIir({ type: e.target.value as FilterType })}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[13px]"
              >
                <option value="bandpass">Band-pass</option>
                <option value="highpass">High-pass</option>
                <option value="lowpass">Low-pass</option>
                <option value="bandstop">Band-stop</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Orde Butterworth ({iirConfig.order})
              </label>
              <input
                type="range"
                min={1}
                max={8}
                step={1}
                value={iirConfig.order}
                onChange={(e) => onUpdateIir({ order: Number(e.target.value) })}
                className="sonora-slider mt-2.5 w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">Cutoff f₁ (Hz)</label>
              <input
                type="number"
                min={20}
                max={nyquist - 50}
                value={iirConfig.cutoffHz}
                onChange={(e) => onUpdateIir({ cutoffHz: Number(e.target.value) || 120 })}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-[13px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">Cutoff f₂ (Hz)</label>
              <input
                type="number"
                min={iirConfig.cutoffHz + 20}
                max={nyquist - 10}
                disabled={iirConfig.type === 'lowpass' || iirConfig.type === 'highpass'}
                value={iirConfig.cutoffHighHz}
                onChange={(e) => onUpdateIir({ cutoffHighHz: Number(e.target.value) || 1400 })}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-[13px] disabled:opacity-45"
              />
            </div>
          </div>
        )}

        {activeMethod === 'spectral' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">Ukuran Frame STFT</label>
              <select
                value={spectralConfig.frameSize}
                onChange={(e) =>
                  onUpdateSpectral({
                    frameSize: Number(e.target.value) as SpectralSubtractionConfig['frameSize'],
                  })
                }
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-[13px]"
              >
                <option value={256}>256 sampel</option>
                <option value={512}>512 sampel</option>
                <option value={1024}>1024 sampel</option>
                <option value={2048}>2048 sampel</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">Overlap</label>
              <select
                value={spectralConfig.overlapRatio}
                onChange={(e) =>
                  onUpdateSpectral({ overlapRatio: Number(e.target.value) as 0.5 | 0.75 })
                }
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 font-mono text-[13px]"
              >
                <option value={0.5}>50%</option>
                <option value={0.75}>75%</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Faktor Pengurangan α ({spectralConfig.subtractionFactor.toFixed(1)})
              </label>
              <input
                type="range"
                min={0.5}
                max={3.5}
                step={0.1}
                value={spectralConfig.subtractionFactor}
                onChange={(e) => onUpdateSpectral({ subtractionFactor: Number(e.target.value) })}
                className="sonora-slider mt-2.5 w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Sumber Estimasi Noise
              </label>
              <select
                value={spectralConfig.noiseSource}
                onChange={(e) =>
                  onUpdateSpectral({
                    noiseSource: e.target.value as SpectralSubtractionConfig['noiseSource'],
                  })
                }
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-[13px]"
              >
                <option value="initial-segment">Segmen Noise Awal</option>
                <option value="minimum-percentile">Persentil Minimum (15%)</option>
              </select>
            </div>
          </div>
        )}
      </section>

      {/* C. SYNCHRONIZED VISUALIZATIONS */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Waveform Comparison */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
            Gelombang Asli vs. Hasil Pemrosesan
          </h3>
          <p className="mb-2 text-[12px] text-[var(--text-secondary)]">
            Sumbu waktu tersinkronisasi untuk sinyal masukan bising, hasil filter aktif, dan referensi bersih bila tersedia.
          </p>
          <PlotlyChart
            isDark={isDark}
            height={250}
            data={[
              {
                x: origWave.times,
                y: origWave.amplitudes,
                type: 'scatter',
                mode: 'lines',
                name: 'Audio Asli (Bising)',
                line: { color: lineOrigColor, width: 1.1 },
              },
              ...(activeResult
                ? [
                    {
                      x: procWave.times,
                      y: procWave.amplitudes,
                      type: 'scatter' as const,
                      mode: 'lines' as const,
                      name: activeResult.methodLabel,
                      line: { color: lineProcColor, width: 1.4 },
                    },
                  ]
                : []),
              ...(referenceAudio && scenario !== 'B'
                ? [
                    {
                      x: downsampleWaveform(referenceAudio.samples, referenceAudio.sampleRate, 1600)
                        .times,
                      y: downsampleWaveform(referenceAudio.samples, referenceAudio.sampleRate, 1600)
                        .amplitudes,
                      type: 'scatter' as const,
                      mode: 'lines' as const,
                      name: 'Referensi Bersih',
                      line: { color: lineAltColor, width: 1, dash: 'dot' as const },
                    },
                  ]
                : []),
            ]}
            layout={{
              xaxis: { title: { text: 'Waktu (detik)' } },
              yaxis: { title: { text: 'Amplitudo' }, range: [-1.05, 1.05] },
            }}
          />
        </div>

        {/* Method Diagnostic Plot: Impulse / Pole-Zero / Frequency Response */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          {activeMethod === 'fir' && (
            <>
              <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                Respons Impuls h[n] &amp; Respons Frekuensi FIR
              </h3>
              <p className="mb-2 text-[12px] text-[var(--text-secondary)]">
                Magnitudo |H(f)| dalam dB dan koefisien impuls simetris window {firConfig.windowType}.
              </p>
              <PlotlyChart
                isDark={isDark}
                height={250}
                data={[
                  {
                    x: firDesign.frequencies,
                    y: firDesign.magnitudeDb,
                    type: 'scatter',
                    mode: 'lines',
                    name: 'FIR |H(f)| (dB)',
                    line: { color: lineProcColor, width: 1.8 },
                  },
                  {
                    x: iirDesign.frequencies,
                    y: iirDesign.magnitudeDb,
                    type: 'scatter',
                    mode: 'lines',
                    name: 'Pembanding IIR (dB)',
                    line: { color: lineAltColor, width: 1.2, dash: 'dash' },
                  },
                ]}
                layout={{
                  xaxis: { title: { text: 'Frekuensi (Hz)' } },
                  yaxis: { title: { text: 'Magnitudo (dB)' }, range: [-85, 5] },
                }}
              />
            </>
          )}

          {activeMethod === 'iir' && (
            <>
              <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                Diagram Pole–Zero Bidang-Z (IIR Butterworth)
              </h3>
              <p className="mb-2 text-[12px] text-[var(--text-secondary)]">
                Stabilitas sistem terpenuhi bila seluruh pole (×) berada di dalam lingkaran satuan |z| &lt; 1 (maks |p| = {iirDesign.maxPoleMagnitude.toFixed(4)}).
              </p>
              <PlotlyChart
                isDark={isDark}
                height={250}
                data={[
                  {
                    x: unitTheta.x,
                    y: unitTheta.y,
                    type: 'scatter',
                    mode: 'lines',
                    name: '|z| = 1',
                    line: { color: lineOrigColor, width: 1, dash: 'dot' },
                  },
                  {
                    x: iirDesign.zeros.map((z) => z.re),
                    y: iirDesign.zeros.map((z) => z.im),
                    type: 'scatter',
                    mode: 'markers',
                    name: 'Zeros (○)',
                    marker: { size: 8, color: lineProcColor, symbol: 'circle-open' },
                  },
                  {
                    x: iirDesign.poles.map((p) => p.re),
                    y: iirDesign.poles.map((p) => p.im),
                    type: 'scatter',
                    mode: 'markers',
                    name: 'Poles (×)',
                    marker: { size: 9, color: '#D94F4F', symbol: 'x' },
                  },
                ]}
                layout={{
                  xaxis: { title: { text: 'Real(z)' }, range: [-1.3, 1.3] },
                  yaxis: { title: { text: 'Imag(z)' }, range: [-1.3, 1.3], scaleanchor: 'x' },
                }}
              />
            </>
          )}

          {activeMethod === 'spectral' && (
            <>
              <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                Perbandingan Filter FIR vs. IIR (Respons Frekuensi)
              </h3>
              <p className="mb-2 text-[12px] text-[var(--text-secondary)]">
                Overlay respons magnitudo filter digital sebagai acuan karakteristik pita spektral.
              </p>
              <PlotlyChart
                isDark={isDark}
                height={250}
                data={[
                  {
                    x: firDesign.frequencies,
                    y: firDesign.magnitudeDb,
                    type: 'scatter',
                    mode: 'lines',
                    name: 'FIR Windowed-Sinc',
                    line: { color: lineProcColor, width: 1.6 },
                  },
                  {
                    x: iirDesign.frequencies,
                    y: iirDesign.magnitudeDb,
                    type: 'scatter',
                    mode: 'lines',
                    name: 'IIR Butterworth',
                    line: { color: lineAltColor, width: 1.6 },
                  },
                ]}
                layout={{
                  xaxis: { title: { text: 'Frekuensi (Hz)' } },
                  yaxis: { title: { text: 'Magnitudo (dB)' }, range: [-85, 5] },
                }}
              />
            </>
          )}
        </div>

        {/* Original Spectrogram */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
            Spektrogram STFT Sebelum Pemrosesan
          </h3>
          <p className="mb-2 text-[12px] text-[var(--text-secondary)]">
            Distribusi energi waktu-frekuensi sinyal masukan asli (dB).
          </p>
          {origSpec && (
            <PlotlyChart
              isDark={isDark}
              height={240}
              data={[
                {
                  x: origSpec.times,
                  y: origSpec.frequencies,
                  z: origSpec.zDb,
                  type: 'heatmap',
                  colorscale: 'Viridis',
                  zmin: -95,
                  zmax: -10,
                  colorbar: { thickness: 10, title: { text: 'dB' } },
                },
              ]}
              layout={{
                xaxis: { title: { text: 'Waktu (detik)' } },
                yaxis: { title: { text: 'Frekuensi (Hz)' } },
              }}
            />
          )}
        </div>

        {/* Processed Spectrogram */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
            Spektrogram STFT Sesudah Pemrosesan
          </h3>
          <p className="mb-2 text-[12px] text-[var(--text-secondary)]">
            {activeResult
              ? `Output metode: ${activeResult.methodLabel}`
              : 'Klik "Proses & Bandingkan 3 Metode" untuk melihat spektrogram hasil reduksi noise.'}
          </p>
          {procSpec ? (
            <PlotlyChart
              isDark={isDark}
              height={240}
              data={[
                {
                  x: procSpec.times,
                  y: procSpec.frequencies,
                  z: procSpec.zDb,
                  type: 'heatmap',
                  colorscale: 'Viridis',
                  zmin: -95,
                  zmax: -10,
                  colorbar: { thickness: 10, title: { text: 'dB' } },
                },
              ]}
              layout={{
                xaxis: { title: { text: 'Waktu (detik)' } },
                yaxis: { title: { text: 'Frekuensi (Hz)' } },
              }}
            />
          ) : (
            <div className="flex h-[240px] items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-subtle)] text-[13px] text-[var(--text-secondary)]">
              Belum ada output terfilter untuk ditampilkan.
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
