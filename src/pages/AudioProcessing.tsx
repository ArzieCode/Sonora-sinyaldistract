import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Pause, Play, Square, Upload, Wand2 } from 'lucide-react';
import { PlotlyChart } from '../components/charts/PlotlyChart';
import { ProvNumber } from '../components/provenance/ProvNumber';
import { useProvenance } from '../context/ProvenanceContext';
import { MethodComparisonResult } from '../dsp/blockProcessor';
import { computeStftSpectrogram } from '../dsp/fft';
import { designDigitalFilter } from '../dsp/filters';
import { computeAudioExtendedMetrics, downsampleWaveform } from '../dsp/metrics';
import { buildAudioInputProvenance, buildComparisonProvenance } from '../dsp/provenance';
import { DataScenario, SyntheticNoiseKind } from '../dsp/scenarios';
import { SpectralSubtractionConfig } from '../dsp/spectralSubtraction';
import { AudioSignalData, FilterConfig, FilterType, WindowType } from '../types/sonora';
import { getCssVar } from '../utils/themeVars';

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
  blockSize: number;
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
  onLoadDemoAudio: () => void;
  onClearAudio: () => void;
  onSelectScenario: (s: DataScenario) => void;
  onChangeSyntheticNoise: (k: SyntheticNoiseKind) => void;
  onChangeSyntheticSnr: (db: number) => void;
  onApplyScenarioA: () => void;
  onChangeNoiseSegmentSec: (sec: number) => void;
  onChangeBlockSize: (size: number) => void;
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
  blockSize,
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
  onLoadDemoAudio,
  onClearAudio,
  onSelectScenario,
  onChangeSyntheticNoise,
  onChangeSyntheticSnr,
  onApplyScenarioA,
  onChangeNoiseSegmentSec,
  onChangeBlockSize,
  onUpdateFir,
  onUpdateIir,
  onUpdateSpectral,
  onRunProcessing,
}) => {
  const noisyInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);
  const [viewStartSec, setViewStartSec] = useState<number>(0);
  const [viewDurSec, setViewDurSec] = useState<number>(0);

  useEffect(() => {
    if (!noisyAudio) {
      setViewStartSec(0);
      setViewDurSec(0);
      return;
    }
    setViewStartSec(0);
    setViewDurSec(Number(noisyAudio.durationSec.toFixed(2)));
  }, [noisyAudio?.id, noisyAudio?.durationSec]);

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

  // Waveforms adapted to inspection window
  const origWave = useMemo(() => {
    if (!noisyAudio) return { times: [], amplitudes: [] };
    const sr = noisyAudio.sampleRate;
    const total = noisyAudio.samples.length;
    const sIdx = Math.max(0, Math.min(total - 16, Math.floor(viewStartSec * sr)));
    const span = viewDurSec > 0 ? viewDurSec : noisyAudio.durationSec;
    const eIdx = Math.min(total, Math.max(sIdx + 16, Math.floor((viewStartSec + span) * sr)));
    const w = downsampleWaveform(noisyAudio.samples.slice(sIdx, eIdx), sr, 2000);
    return {
      times: w.times.map((t) => Number((t + viewStartSec).toFixed(4))),
      amplitudes: w.amplitudes,
    };
  }, [noisyAudio, viewStartSec, viewDurSec]);

  const procWave = useMemo(() => {
    if (!activeResult) return { times: [], amplitudes: [] };
    const sr = activeResult.outputAudio.sampleRate;
    const total = activeResult.outputAudio.samples.length;
    const sIdx = Math.max(0, Math.min(total - 16, Math.floor(viewStartSec * sr)));
    const span = viewDurSec > 0 ? viewDurSec : activeResult.outputAudio.durationSec;
    const eIdx = Math.min(total, Math.max(sIdx + 16, Math.floor((viewStartSec + span) * sr)));
    const w = downsampleWaveform(activeResult.outputAudio.samples.slice(sIdx, eIdx), sr, 2000);
    return {
      times: w.times.map((t) => Number((t + viewStartSec).toFixed(4))),
      amplitudes: w.amplitudes,
    };
  }, [activeResult, viewStartSec, viewDurSec]);

  const refWave = useMemo(() => {
    if (!referenceAudio || scenario === 'B') return null;
    const sr = referenceAudio.sampleRate;
    const total = referenceAudio.samples.length;
    const sIdx = Math.max(0, Math.min(total - 16, Math.floor(viewStartSec * sr)));
    const span = viewDurSec > 0 ? viewDurSec : referenceAudio.durationSec;
    const eIdx = Math.min(total, Math.max(sIdx + 16, Math.floor((viewStartSec + span) * sr)));
    const w = downsampleWaveform(referenceAudio.samples.slice(sIdx, eIdx), sr, 1600);
    return {
      times: w.times.map((t) => Number((t + viewStartSec).toFixed(4))),
      amplitudes: w.amplitudes,
    };
  }, [referenceAudio, scenario, viewStartSec, viewDurSec]);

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

  const { registerRecords } = useProvenance();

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

  const extMetrics = useMemo(
    () => (noisyAudio ? computeAudioExtendedMetrics(noisyAudio.samples, noisyAudio.sampleRate) : null),
    [noisyAudio]
  );

  useEffect(() => {
    const recs = buildAudioInputProvenance(
      noisyAudio,
      extMetrics,
      scenario !== 'A' && !noisyAudio?.isDemoData && micLevelDb > -90 ? true : Boolean(noisyAudio && !noisyAudio.isDemoData && noisyAudio.id.startsWith('mic-')),
      micLevelDb,
      micLevelPct,
      recordingDurationSec,
      isRecording,
      scenario,
      syntheticSnrDb,
      noiseSegmentSec,
      firConfig,
      iirConfig,
      spectralConfig
    );
    const compRecs = buildComparisonProvenance(
      results,
      noisyAudio,
      referenceAudio,
      scenario,
      blockSize,
      noiseSegmentSec,
      iirDesign.maxPoleMagnitude
    );
    registerRecords([...recs, ...compRecs]);
  }, [
    noisyAudio,
    extMetrics,
    micLevelDb,
    micLevelPct,
    recordingDurationSec,
    isRecording,
    scenario,
    syntheticSnrDb,
    noiseSegmentSec,
    blockSize,
    firConfig,
    iirConfig,
    spectralConfig,
    results,
    referenceAudio,
    iirDesign.maxPoleMagnitude,
    registerRecords,
  ]);

  const unitTheta = useMemo(() => {
    const pts = 129;
    return {
      x: Array.from({ length: pts }, (_, i) => Math.cos((i / (pts - 1)) * 2 * Math.PI)),
      y: Array.from({ length: pts }, (_, i) => Math.sin((i / (pts - 1)) * 2 * Math.PI)),
    };
  }, []);

  const plotColors = useMemo(() => {
    void isDark;
    return {
      orig: getCssVar('--signal-noisy', '#5E6E7B'),
      proc: getCssVar('--signal-denoised', '#1B9AAA'),
      alt: getCssVar('--signal-reference', '#4C8F47'),
      coral: getCssVar('--signal-coral', '#E0506A'),
    };
  }, [isDark]);

  const lineOrigColor = plotColors.orig;
  const lineProcColor = plotColors.proc;
  const lineAltColor = plotColors.alt;
  const lineCoralColor = plotColors.coral;
  const audioKind = noisyAudio?.isDemoData ? 'DEMO' : 'Terukur';
  const calcOrDemoKind = noisyAudio?.isDemoData ? 'DEMO' : 'Dihitung';

  return (
    <div className="space-y-6">
      {/* Permanent DEMO DATA Banner */}
      {noisyAudio?.isDemoData && (
        <div
          role="status"
          className="sonora-demo-banner flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13.5px] font-bold"
        >
          <span>DATA DEMO AKTIF · Sinyal uji Skenario {scenario} sedang digunakan</span>
          <span className="font-mono text-[12px] uppercase tracking-wider opacity-95">DEMO DATA</span>
        </div>
      )}
      <audio
        ref={audioElRef}
        src={currentPlaybackUrl}
        onTimeUpdate={(e) => setPlayTimeSec(e.currentTarget.currentTime)}
        onEnded={() => setIsPlaying(false)}
      />

      {/* A. AUDIO INPUT & PLAYBACK CONTROLS */}
      <section className="sonora-card sonora-accent-ocean p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b sonora-divider pb-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[18px] sm:text-[20px] text-[var(--heading)]">
                A. Input Audio &amp; Kontrol Pemutaran
              </h2>
              {noisyAudio?.isDemoData && (
                <span className="rounded-full bg-[var(--demo-bg)] px-3 py-0.5 text-[11.5px] font-bold text-[var(--demo-text)]">
                  DEMO DATA
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">
              Unggah berkas WAV/MP3/FLAC, tangkap sinyal mikrofon langsung, atau gunakan data demonstrasi terkendali.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => noisyInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-4 py-2 text-[13px] font-bold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent)]"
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
              className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-4 py-2 text-[13px] font-bold text-[var(--text-secondary)] transition-colors duration-150 hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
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
              className={`inline-flex items-center gap-2 px-4 py-2 text-[13px] ${
                isRecording ? 'sonora-pill-coral' : 'sonora-pill-ocean'
              }`}
            >
              {isRecording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              {isRecording ? (
                <span>
                  Berhenti (
                  <ProvNumber id="audio.mic.recording_duration" kind="Terukur" compact>
                    {recordingDurationSec.toFixed(1)}s
                  </ProvNumber>
                  )
                </span>
              ) : (
                'Rekam Mikrofon'
              )}
            </button>

            {!noisyAudio ? (
              <button
                type="button"
                onClick={onLoadDemoAudio}
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3.5 py-2 text-[12.5px] font-bold text-[var(--accent-text)] transition-colors hover:border-[var(--accent)]"
              >
                Muat Demo Audio
              </button>
            ) : (
              <button
                type="button"
                onClick={onClearAudio}
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3.5 py-2 text-[12.5px] font-bold text-[var(--text-secondary)] transition-colors hover:border-[var(--error)] hover:text-[var(--error)]"
              >
                Bersihkan
              </button>
            )}
          </div>
        </div>

        {!noisyAudio && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-[var(--accent)]/40 bg-[var(--surface-alt)] px-4 py-3 text-[13px]">
            <span className="text-[var(--text-secondary)]">
              Belum ada sinyal audio aktif. Unggah rekaman WAV/MP3/FLAC atau rekam mikrofon laptop — ketiga metode filter akan memproses otomatis begitu audio masuk.
            </span>
          </div>
        )}

        {/* Metadata & Playback Bar */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Audio Info */}
          <div className="grid min-w-0 grid-cols-2 gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4 sm:grid-cols-4 lg:col-span-7">
            <div className="min-w-0">
              <div className="text-[11px] text-[var(--text-secondary)]">Berkas Aktif</div>
              <div
                className="mt-0.5 truncate font-mono text-[12.5px] font-medium text-[var(--text-primary)]"
                title={noisyAudio ? noisyAudio.name : undefined}
                data-prov-ignore="true"
              >
                {noisyAudio ? noisyAudio.name : '—'}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-[var(--text-secondary)]">Sampling Rate</div>
              <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                {noisyAudio ? (
                  <ProvNumber id="audio.input.sample_rate" kind={audioKind}>
                    {noisyAudio.sampleRate.toLocaleString('id-ID')} Hz
                  </ProvNumber>
                ) : (
                  <ProvNumber id="audio.input.sample_rate" missingReason="Belum ada berkas audio">–</ProvNumber>
                )}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-[var(--text-secondary)]">Durasi</div>
              <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                {noisyAudio ? (
                  <ProvNumber id="audio.input.duration" kind={calcOrDemoKind}>
                    {noisyAudio.durationSec.toFixed(2)} s
                  </ProvNumber>
                ) : (
                  <ProvNumber id="audio.input.duration" missingReason="Belum ada berkas audio">–</ProvNumber>
                )}
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-[var(--text-secondary)]">Kanal / Sampel</div>
              <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                {noisyAudio ? (
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <ProvNumber id="audio.input.channels" kind={audioKind} compact>
                      {noisyAudio.channels} ch
                    </ProvNumber>
                    <span>·</span>
                    <ProvNumber id="audio.input.sample_count" kind={audioKind} compact>
                      {noisyAudio.samples.length.toLocaleString('id-ID')}
                    </ProvNumber>
                  </span>
                ) : (
                  <ProvNumber id="audio.input.sample_count" missingReason="Belum ada berkas audio">–</ProvNumber>
                )}
              </div>
            </div>

            {/* Acoustic Metrics Row: RMS, dBFS, ZCR, Dominant Freq, 3-Band Energy */}
            <div className="col-span-full grid min-w-0 grid-cols-2 gap-3 border-t border-[var(--border)] pt-3 sm:grid-cols-5">
              <div className="min-w-0">
                <div className="text-[10.5px] text-[var(--text-secondary)]">RMS / dBFS</div>
                <div className="mt-0.5 flex flex-col gap-0.5 font-mono text-[11.5px] font-semibold tabular-nums">
                  {extMetrics ? (
                    <>
                      <ProvNumber id="audio.metric.rms" kind={calcOrDemoKind} compact>
                        {extMetrics.rms.toFixed(4)}
                      </ProvNumber>
                      <ProvNumber id="audio.metric.dbfs" kind={calcOrDemoKind} compact>
                        {extMetrics.dbfs.toFixed(1)} dBFS
                      </ProvNumber>
                    </>
                  ) : (
                    <ProvNumber id="audio.metric.dbfs" missingReason="Belum ada audio">–</ProvNumber>
                  )}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10.5px] text-[var(--text-secondary)]">ZCR</div>
                <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums">
                  {extMetrics ? (
                    <ProvNumber id="audio.metric.zcr" kind={calcOrDemoKind}>
                      {extMetrics.zcr.toFixed(4)}
                    </ProvNumber>
                  ) : (
                    <ProvNumber id="audio.metric.zcr" missingReason="Belum ada audio">–</ProvNumber>
                  )}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10.5px] text-[var(--text-secondary)]">Frek. Dominan</div>
                <div className="mt-0.5 font-mono text-[11.5px] font-semibold tabular-nums">
                  {extMetrics && extMetrics.dominantFreqHz !== null ? (
                    <ProvNumber id="audio.metric.dominant_freq" kind={calcOrDemoKind}>
                      {extMetrics.dominantFreqHz.toFixed(1)} Hz
                    </ProvNumber>
                  ) : (
                    <ProvNumber id="audio.metric.dominant_freq" missingReason="Belum ada puncak dominan">–</ProvNumber>
                  )}
                </div>
              </div>
              <div className="col-span-2 min-w-0">
                <div data-prov-ignore="true" className="text-[10.5px] text-[var(--text-secondary)]">
                  Energi 3 Pita (Rendah / Menengah / Tinggi)
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums">
                  {extMetrics ? (
                    <>
                      <ProvNumber id="audio.metric.band_low_pct" kind={calcOrDemoKind} compact>
                        {extMetrics.bandLowPct.toFixed(1)}%
                      </ProvNumber>
                      <ProvNumber id="audio.metric.band_mid_pct" kind={calcOrDemoKind} compact>
                        {extMetrics.bandMidPct.toFixed(1)}%
                      </ProvNumber>
                      <ProvNumber id="audio.metric.band_high_pct" kind={calcOrDemoKind} compact>
                        {extMetrics.bandHighPct.toFixed(1)}%
                      </ProvNumber>
                    </>
                  ) : (
                    <ProvNumber id="audio.metric.band_low_pct" missingReason="Belum ada audio">–</ProvNumber>
                  )}
                </div>
              </div>
            </div>

            {isRecording && (
              <div className="col-span-full mt-1 border-t border-[var(--border)] pt-2">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="font-medium text-[var(--error)]">Level Masukan Mikrofon Laptop</span>
                  <span className="font-mono tabular-nums text-[var(--text-primary)]">
                    <ProvNumber id="audio.mic.level_dbfs" kind="Dihitung">
                      {micLevelDb.toFixed(1)} dBFS
                    </ProvNumber>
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
          <div className="flex min-w-0 flex-col justify-between rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-bold text-[var(--heading)]">
                Pemutaran Perbandingan Audio
              </span>

              <div className="inline-flex max-w-full flex-wrap rounded-full border-2 border-[var(--border)] bg-[var(--surface)] p-0.5">
                <button
                  type="button"
                  onClick={() => setPlaybackTrack('original')}
                  className={`rounded-full px-3 py-1 text-[12px] font-bold transition-colors duration-150 ${
                    playbackTrack === 'original'
                      ? 'bg-[var(--accent-text)] text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Audio Asli
                </button>
                <button
                  type="button"
                  disabled={!activeResult}
                  onClick={() => setPlaybackTrack('processed')}
                  className={`rounded-full px-3 py-1 text-[12px] font-bold transition-colors duration-150 disabled:opacity-40 ${
                    playbackTrack === 'processed'
                      ? 'bg-[var(--accent-text)] text-white'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Hasil Filter
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!currentPlaybackUrl}
                onClick={handlePlayPause}
                className="sonora-pill-ocean inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px] disabled:opacity-40"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {isPlaying ? 'Jeda' : 'Putar'}
              </button>
              <button
                type="button"
                disabled={!currentPlaybackUrl}
                onClick={handleStopPlayback}
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-[12.5px] font-bold text-[var(--text-secondary)] transition-colors duration-150 hover:text-[var(--text-primary)] disabled:opacity-40"
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </button>
              <span className="font-mono text-[12.5px] tabular-nums text-[var(--text-secondary)] sm:ml-auto">
                <ProvNumber id="audio.input.duration" kind={calcOrDemoKind} compact>
                  {playTimeSec.toFixed(2)} s / {noisyAudio ? noisyAudio.durationSec.toFixed(2) : '0.00'} s
                </ProvNumber>
              </span>
            </div>
          </div>
        </div>

        {/* Scenario / Demo Data Quick Config */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] px-4 py-3 text-[13px]">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
            <span className="font-bold text-[var(--heading)]">Skenario Uji:</span>
            <select
              value={scenario}
              onChange={(e) => onSelectScenario(e.target.value as DataScenario)}
              className="sonora-select w-full min-w-0 max-w-full truncate px-3.5 py-1.5 text-[12.5px] sm:w-auto"
            >
              <option value="A">Skenario A — Referensi Bersih + Noise Sintetis (DEMO DATA)</option>
              <option value="B">Skenario B — Rekaman Bising Nyata (Segmen Noise Awal)</option>
              <option value="C">Skenario C — Dua Rekaman Terselaraskan</option>
            </select>

            {scenario === 'A' && (
              <>
                <select
                  data-prov-ignore="true"
                  value={syntheticNoiseKind}
                  onChange={(e) => onChangeSyntheticNoise(e.target.value as SyntheticNoiseKind)}
                  className="sonora-select-coral max-w-full px-3.5 py-1.5 text-[12.5px]"
                >
                  <option value="white">White Noise</option>
                  <option value="hum50">Dengung 50 Hz</option>
                </select>
                <span className="inline-flex max-w-full flex-wrap items-center gap-1.5" data-prov="audio.scenario.snr_db">
                  <select
                    value={syntheticSnrDb}
                    onChange={(e) => onChangeSyntheticSnr(Number(e.target.value))}
                    className="sonora-select px-3.5 py-1.5 font-mono text-[12.5px]"
                  >
                    <option value={0}>SNR 0 dB</option>
                    <option value={5}>SNR 5 dB</option>
                    <option value={10}>SNR 10 dB</option>
                    <option value={15}>SNR 15 dB</option>
                  </select>
                  <ProvNumber id="audio.scenario.snr_db" kind="DEMO" compact>
                    {syntheticSnrDb} dB
                  </ProvNumber>
                </span>
                <button
                  type="button"
                  onClick={onApplyScenarioA}
                  className="rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-[12.5px] font-bold text-[var(--accent-text)] transition-colors duration-150 hover:border-[var(--accent)]"
                >
                  Terapkan Sinyal Uji
                </button>
              </>
            )}

            {scenario === 'B' && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[var(--text-secondary)]">Segmen Noise Awal:</span>
                <input
                  type="range"
                  min={0.2}
                  max={Math.max(0.5, noisyAudio ? Number((noisyAudio.durationSec * 0.7).toFixed(1)) : 5)}
                  step={0.1}
                  value={noiseSegmentSec}
                  onChange={(e) => onChangeNoiseSegmentSec(Number(e.target.value))}
                  className="sonora-slider w-24"
                />
                <ProvNumber id="audio.scenario.noise_segment_sec" kind="Parameter" compact>
                  {noiseSegmentSec.toFixed(1)} detik
                </ProvNumber>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <span className="text-[12px] text-[var(--text-secondary)]">Blok:</span>
              <select
                data-prov="param.audio.block_size"
                value={blockSize}
                onChange={(e) => onChangeBlockSize(Number(e.target.value))}
                className="sonora-select px-3 py-1 font-mono text-[12px]"
              >
                <option value={256}>256</option>
                <option value={512}>512</option>
                <option value={1024}>1024</option>
                <option value={2048}>2048</option>
              </select>
            </div>
          </div>

          <button
            type="button"
            disabled={!noisyAudio || isRunningComparison || isRecording}
            onClick={onRunProcessing}
            data-prov-ignore="true"
            className="sonora-pill-coral inline-flex w-full items-center justify-center gap-2 px-5 py-2 text-[13px] disabled:opacity-45 sm:w-auto"
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0" />
            {isRunningComparison ? 'Memproses Live…' : 'Proses & Bandingkan 3 Metode'}
          </button>
        </div>
      </section>

      {/* B. NOISE REDUCTION METHOD CONFIGURATION */}
      <section className="sonora-card-alt sonora-accent-coral p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b sonora-divider pb-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-[18px] sm:text-[20px] text-[var(--heading)]">
              B. Metode Reduksi Noise Digital
            </h2>
            <p className="text-[14px] text-[var(--text-secondary)]">
              Atur parameter untuk Filter FIR, Filter IIR Butterworth, dan Spectral Subtraction.
            </p>
          </div>

          <div className="flex max-w-full flex-wrap gap-1 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-1 sm:inline-flex sm:rounded-full">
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
                className={`rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors duration-150 whitespace-nowrap sm:px-3.5 sm:text-[12.5px] ${
                  activeMethod === tab.id
                    ? 'bg-[var(--accent-text)] text-white'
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
            <div className="min-w-0">
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">Jenis Filter</label>
              <select
                value={firConfig.type}
                onChange={(e) => onUpdateFir({ type: e.target.value as FilterType })}
                className="sonora-select w-full px-3.5 py-2 text-[13px]"
              >
                <option value="lowpass">Low-pass</option>
                <option value="highpass">High-pass</option>
                <option value="bandpass">Band-pass</option>
                <option value="bandstop">Band-stop</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">Fungsi Window</label>
              <select
                value={firConfig.windowType}
                onChange={(e) => onUpdateFir({ windowType: e.target.value as WindowType })}
                className="sonora-select w-full px-3.5 py-2 text-[13px]"
              >
                <option value="hamming">Hamming</option>
                <option value="hann">Hann</option>
                <option value="blackman">Blackman</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[12px] text-[var(--text-secondary)]">
                <span>Orde Filter</span>
                <ProvNumber id="audio.fir.order" kind="Parameter" compact>
                  M = {firConfig.order}
                </ProvNumber>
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
            <div className="min-w-0">
              <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[12px] text-[var(--text-secondary)]">
                <span>Cutoff f₁ (Hz)</span>
                <ProvNumber id="audio.fir.cutoff_hz" kind="Parameter" compact>
                  {firConfig.cutoffHz} Hz
                </ProvNumber>
              </label>
              <input
                type="range"
                min={20}
                max={Math.max(40, nyquist - 30)}
                step={10}
                value={Math.min(firConfig.cutoffHz, Math.max(40, nyquist - 30))}
                onChange={(e) => {
                  const nextC1 = Number(e.target.value);
                  onUpdateFir({
                    cutoffHz: nextC1,
                    cutoffHighHz: Math.max(nextC1 + 20, firConfig.cutoffHighHz),
                  });
                }}
                className="sonora-slider mt-1.5 w-full"
              />
              <input
                type="number"
                min={20}
                max={nyquist - 20}
                value={firConfig.cutoffHz}
                onChange={(e) => onUpdateFir({ cutoffHz: Number(e.target.value) || 200 })}
                className="mt-1.5 w-full rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-mono text-[12px]"
              />
            </div>
            <div className="min-w-0">
              <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[12px] text-[var(--text-secondary)]">
                <span>Cutoff f₂ (Hz)</span>
                <ProvNumber id="audio.fir.cutoff_high_hz" kind="Parameter" compact>
                  {firConfig.cutoffHighHz} Hz
                </ProvNumber>
              </label>
              <input
                type="range"
                min={Math.min(nyquist - 10, firConfig.cutoffHz + 20)}
                max={Math.max(60, nyquist - 10)}
                step={10}
                disabled={firConfig.type === 'lowpass' || firConfig.type === 'highpass'}
                value={Math.min(firConfig.cutoffHighHz, Math.max(60, nyquist - 10))}
                onChange={(e) => onUpdateFir({ cutoffHighHz: Number(e.target.value) })}
                className="sonora-slider mt-1.5 w-full disabled:opacity-45"
              />
              <input
                type="number"
                min={firConfig.cutoffHz + 20}
                max={nyquist - 10}
                disabled={firConfig.type === 'lowpass' || firConfig.type === 'highpass'}
                value={firConfig.cutoffHighHz}
                onChange={(e) => onUpdateFir({ cutoffHighHz: Number(e.target.value) || 3000 })}
                className="mt-1.5 w-full rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-mono text-[12px] disabled:opacity-45"
              />
            </div>
          </div>
        )}

        {activeMethod === 'iir' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0">
              <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">Jenis Filter</label>
              <select
                value={iirConfig.type}
                onChange={(e) => onUpdateIir({ type: e.target.value as FilterType })}
                className="sonora-select w-full px-3.5 py-2 text-[13px]"
              >
                <option value="bandpass">Band-pass</option>
                <option value="highpass">High-pass</option>
                <option value="lowpass">Low-pass</option>
                <option value="bandstop">Band-stop</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[12px] text-[var(--text-secondary)]">
                <span>Orde Butterworth</span>
                <ProvNumber id="audio.iir.order" kind="Parameter" compact>
                  {iirConfig.order}
                </ProvNumber>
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
            <div className="min-w-0">
              <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[12px] text-[var(--text-secondary)]">
                <span>Cutoff f₁ (Hz)</span>
                <ProvNumber id="audio.iir.cutoff_hz" kind="Parameter" compact>
                  {iirConfig.cutoffHz} Hz
                </ProvNumber>
              </label>
              <input
                type="range"
                min={20}
                max={Math.max(40, nyquist - 30)}
                step={10}
                value={Math.min(iirConfig.cutoffHz, Math.max(40, nyquist - 30))}
                onChange={(e) => {
                  const nextC1 = Number(e.target.value);
                  onUpdateIir({
                    cutoffHz: nextC1,
                    cutoffHighHz: Math.max(nextC1 + 20, iirConfig.cutoffHighHz),
                  });
                }}
                className="sonora-slider mt-1.5 w-full"
              />
              <input
                type="number"
                min={20}
                max={nyquist - 20}
                value={iirConfig.cutoffHz}
                onChange={(e) => onUpdateIir({ cutoffHz: Number(e.target.value) || 120 })}
                className="mt-1.5 w-full rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-mono text-[12px]"
              />
            </div>
            <div className="min-w-0">
              <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[12px] text-[var(--text-secondary)]">
                <span>Cutoff f₂ (Hz)</span>
                <ProvNumber id="audio.iir.cutoff_high_hz" kind="Parameter" compact>
                  {iirConfig.cutoffHighHz} Hz
                </ProvNumber>
              </label>
              <input
                type="range"
                min={Math.min(nyquist - 10, iirConfig.cutoffHz + 20)}
                max={Math.max(60, nyquist - 10)}
                step={10}
                disabled={iirConfig.type === 'lowpass' || iirConfig.type === 'highpass'}
                value={Math.min(iirConfig.cutoffHighHz, Math.max(60, nyquist - 10))}
                onChange={(e) => onUpdateIir({ cutoffHighHz: Number(e.target.value) })}
                className="sonora-slider mt-1.5 w-full disabled:opacity-45"
              />
              <input
                type="number"
                min={iirConfig.cutoffHz + 20}
                max={nyquist - 10}
                disabled={iirConfig.type === 'lowpass' || iirConfig.type === 'highpass'}
                value={iirConfig.cutoffHighHz}
                onChange={(e) => onUpdateIir({ cutoffHighHz: Number(e.target.value) || 1400 })}
                className="mt-1.5 w-full rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-mono text-[12px] disabled:opacity-45"
              />
            </div>
          </div>
        )}

        {activeMethod === 'spectral' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0">
              <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[12px] font-semibold text-[var(--text-secondary)]">
                <span>Ukuran Frame STFT</span>
                <ProvNumber id="audio.spectral.frame_size" kind="Parameter" compact>
                  {spectralConfig.frameSize}
                </ProvNumber>
              </label>
              <select
                data-prov="audio.spectral.frame_size"
                value={spectralConfig.frameSize}
                onChange={(e) =>
                  onUpdateSpectral({
                    frameSize: Number(e.target.value) as SpectralSubtractionConfig['frameSize'],
                  })
                }
                className="sonora-select w-full px-3.5 py-2 font-mono text-[13px]"
              >
                <option value={256}>256 sampel</option>
                <option value={512}>512 sampel</option>
                <option value={1024}>1024 sampel</option>
                <option value={2048}>2048 sampel</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[12px] font-semibold text-[var(--text-secondary)]">
                <span>Overlap</span>
                <ProvNumber id="audio.spectral.overlap_ratio" kind="Parameter" compact>
                  {Math.round(spectralConfig.overlapRatio * 100)}%
                </ProvNumber>
              </label>
              <select
                data-prov="audio.spectral.overlap_ratio"
                value={spectralConfig.overlapRatio}
                onChange={(e) =>
                  onUpdateSpectral({ overlapRatio: Number(e.target.value) as 0.5 | 0.75 })
                }
                className="sonora-select w-full px-3.5 py-2 font-mono text-[13px]"
              >
                <option value={0.5}>50%</option>
                <option value={0.75}>75%</option>
              </select>
            </div>
            <div className="min-w-0">
              <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[12px] text-[var(--text-secondary)]">
                <span>Faktor Pengurangan α</span>
                <span className="inline-flex flex-wrap items-center gap-1">
                  <ProvNumber id="audio.spectral.alpha" kind="Parameter" compact>
                    {spectralConfig.subtractionFactor.toFixed(1)}
                  </ProvNumber>
                  <ProvNumber id="audio.spectral.beta" kind="Parameter" compact>
                    β=0.04
                  </ProvNumber>
                </span>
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
            <div className="min-w-0">
              <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[12px] font-semibold text-[var(--text-secondary)]">
                <span>Sumber Estimasi Noise</span>
                <ProvNumber id="param.spectral.percentile_min" kind="Parameter" compact>
                  15%
                </ProvNumber>
              </label>
              <select
                data-prov="param.spectral.percentile_min"
                value={spectralConfig.noiseSource}
                onChange={(e) =>
                  onUpdateSpectral({
                    noiseSource: e.target.value as SpectralSubtractionConfig['noiseSource'],
                  })
                }
                className="sonora-select w-full px-3.5 py-2 text-[13px]"
              >
                <option value="initial-segment">Segmen Noise Awal</option>
                <option value="minimum-percentile">Persentil Minimum (15%)</option>
              </select>
            </div>
          </div>
        )}
      </section>

      {/* C. SYNCHRONIZED VISUALIZATIONS + CREAM LEGEND CARD */}
      <section className="space-y-4">
        <div className="sonora-card-cream flex flex-wrap items-center gap-4 px-5 py-3 text-[13px]" data-prov-ignore="true">
          <span className="font-bold text-[var(--heading)]">Legenda Sinyal:</span>
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <span className="sonora-legend-swatch" style={{ backgroundColor: lineOrigColor }} />
            Audio Asli (Bising)
          </span>
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <span className="sonora-legend-swatch" style={{ backgroundColor: lineProcColor }} />
            Hasil Filter Aktif / FIR
          </span>
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <span className="sonora-legend-swatch" style={{ backgroundColor: lineAltColor }} />
            Referensi Bersih / Pembanding IIR
          </span>
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <span className="sonora-legend-swatch" style={{ backgroundColor: lineCoralColor }} />
            Pole IIR (×)
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {/* Waveform Comparison */}
          <div className="sonora-card sonora-accent-warm p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[16px] sm:text-[16.5px] text-[var(--heading)]">
                <span data-prov-ignore="true">Gambar 1. </span>
                Gelombang Asli vs. Hasil Pemrosesan
              </h3>
              {noisyAudio && (
                <div
                  data-prov-ignore="true"
                  className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--text-secondary)]"
                >
                  <span>Mulai {viewStartSec.toFixed(1)}s</span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, Number((noisyAudio.durationSec - 0.2).toFixed(2)))}
                    step={0.1}
                    value={viewStartSec}
                    onChange={(e) => {
                      const nextStart = Number(e.target.value);
                      setViewStartSec(nextStart);
                      if (nextStart + viewDurSec > noisyAudio.durationSec) {
                        setViewDurSec(Math.max(0.2, Number((noisyAudio.durationSec - nextStart).toFixed(2))));
                      }
                    }}
                    className="sonora-slider w-16"
                    title="Geser awal jendela waktu"
                  />
                  <span>Lebar {(viewDurSec || noisyAudio.durationSec).toFixed(1)}s</span>
                  <input
                    type="range"
                    min={0.2}
                    max={Math.max(0.2, Number((noisyAudio.durationSec - viewStartSec).toFixed(2)))}
                    step={0.1}
                    value={viewDurSec || noisyAudio.durationSec}
                    onChange={(e) => setViewDurSec(Number(e.target.value))}
                    className="sonora-slider w-16"
                    title="Ubah lebar jendela waktu"
                  />
                </div>
              )}
            </div>
            <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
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
                  line: { color: lineOrigColor, width: 1.2 },
                },
                ...(activeResult
                  ? [
                      {
                        x: procWave.times,
                        y: procWave.amplitudes,
                        type: 'scatter' as const,
                        mode: 'lines' as const,
                        name: activeResult.methodLabel,
                        line: { color: lineProcColor, width: 1.5 },
                      },
                    ]
                  : []),
                ...(refWave
                  ? [
                      {
                        x: refWave.times,
                        y: refWave.amplitudes,
                        type: 'scatter' as const,
                        mode: 'lines' as const,
                        name: 'Referensi Bersih',
                        line: { color: lineAltColor, width: 1.1, dash: 'dot' as const },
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
          <div className="sonora-card sonora-accent-ocean p-4 sm:p-5">
            {activeMethod === 'fir' && (
              <>
                <h3 className="text-[16px] sm:text-[16.5px] text-[var(--heading)]">
                  <span data-prov-ignore="true">Gambar 2. </span>
                  Respons Impuls h[n] &amp; Respons Frekuensi FIR
                </h3>
                <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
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
                      line: { color: lineProcColor, width: 2 },
                    },
                    {
                      x: iirDesign.frequencies,
                      y: iirDesign.magnitudeDb,
                      type: 'scatter',
                      mode: 'lines',
                      name: 'Pembanding IIR (dB)',
                      line: { color: lineAltColor, width: 1.4, dash: 'dash' },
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
                <h3 className="text-[16.5px] text-[var(--heading)]">
                  <span data-prov-ignore="true">Gambar 2. </span>
                  Diagram Pole–Zero Bidang-Z (IIR Butterworth)
                </h3>
                <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
                  Stabilitas sistem terpenuhi bila seluruh pole (×) berada di dalam lingkaran satuan{' '}
                  <ProvNumber id="audio.iir.max_pole_mag" kind="Rujukan" compact>
                    |z| &lt; 1
                  </ProvNumber>{' '}
                  (maks |p| ={' '}
                  <ProvNumber id="audio.iir.max_pole_mag" kind="Dihitung" compact>
                    {iirDesign.maxPoleMagnitude.toFixed(4)}
                  </ProvNumber>
                  ).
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
                      line: { color: lineOrigColor, width: 1.2, dash: 'dot' },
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
                      marker: { size: 9, color: lineCoralColor, symbol: 'x' },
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
                <h3 className="text-[16.5px] text-[var(--heading)]">
                  <span data-prov-ignore="true">Gambar 2. </span>
                  Perbandingan Filter FIR vs. IIR (Respons Frekuensi)
                </h3>
                <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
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
                      line: { color: lineProcColor, width: 1.8 },
                    },
                    {
                      x: iirDesign.frequencies,
                      y: iirDesign.magnitudeDb,
                      type: 'scatter',
                      mode: 'lines',
                      name: 'IIR Butterworth',
                      line: { color: lineAltColor, width: 1.8 },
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
          <div className="sonora-card sonora-accent-coral p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="min-w-0 flex-1 text-[16px] sm:text-[16.5px] text-[var(--heading)]">
                <span data-prov-ignore="true">Gambar 3. </span>
                Spektrogram STFT Sebelum Pemrosesan
              </h3>
              <ProvNumber id="param.audio.stft_fft_size" kind="Parameter" compact>
                N={1024}
              </ProvNumber>
            </div>
            <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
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
          <div className="sonora-card sonora-accent-warm p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="min-w-0 flex-1 text-[16px] sm:text-[16.5px] text-[var(--heading)]">
                <span data-prov-ignore="true">Gambar 4. </span>
                Spektrogram STFT Sesudah Pemrosesan
              </h3>
              <ProvNumber id="param.audio.stft_window" kind="Parameter" compact>
                Hann
              </ProvNumber>
            </div>
            <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
              {activeResult ? (
                <span data-prov-ignore="true">Output metode: {activeResult.methodLabel}</span>
              ) : (
                <span data-prov-ignore="true">
                  Klik &ldquo;Proses &amp; Bandingkan 3 Metode&rdquo; untuk melihat spektrogram hasil reduksi noise.
                </span>
              )}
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
              <div className="flex h-[220px] items-center justify-center rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface-alt)] px-4 text-center text-[13.5px] text-[var(--text-secondary)] sm:h-[240px]">
                Belum ada output terfilter untuk ditampilkan.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
