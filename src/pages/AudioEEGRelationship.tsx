import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Play, Upload } from 'lucide-react';
import { PlotlyChart } from '../components/charts/PlotlyChart';
import { ProvNumber } from '../components/provenance/ProvNumber';
import { useProvenance } from '../context/ProvenanceContext';
import { MethodComparisonResult } from '../dsp/blockProcessor';
import { EegDataset } from '../dsp/eegOffline';
import { buildRelationshipProvenance } from '../dsp/provenance';
import { extractAudioEnvelope } from '../dsp/relationship';
import { uploadAudioAsset } from '../services/audioService';
import { uploadEegFile } from '../services/eegService';
import { analyzeAudioEegRelationship } from '../services/relationshipService';
import {
  AudioSignalData,
  RelationshipAnalysisResult,
  RelationshipConfig,
} from '../types/sonora';
import { getCssVar } from '../utils/themeVars';

interface AudioEEGRelationshipProps {
  noisyAudio: AudioSignalData | null;
  audioResults: MethodComparisonResult[];
  eegDataset: EegDataset | null;
  relationshipResult: RelationshipAnalysisResult | null;
  isDark: boolean;
  onLoadEegDataset?: (ds: EegDataset) => void;
  onUploadAudioFallback?: (file: File) => void;
  onNavigateToEeg?: () => void;
  onResultComputed: (res: RelationshipAnalysisResult) => void;
}

export const AudioEEGRelationship: React.FC<AudioEEGRelationshipProps> = ({
  noisyAudio,
  audioResults,
  eegDataset,
  relationshipResult,
  isDark,
  onLoadEegDataset,
  onUploadAudioFallback,
  onNavigateToEeg,
  onResultComputed,
}) => {
  const customAudioRef = useRef<HTMLInputElement | null>(null);
  const quickEegRef = useRef<HTMLInputElement | null>(null);
  const [customStimulus, setCustomStimulus] = useState<AudioSignalData | null>(null);
  const [audioVersion, setAudioVersion] = useState<string>('original');
  const [envelopeCutoffHz, setEnvelopeCutoffHz] = useState<number>(12);
  const [isComputing, setIsComputing] = useState<boolean>(false);

  const [selectedEegChannel, setSelectedEegChannel] = useState<string>(
    eegDataset?.channelNames[0] ?? ''
  );
  const [trialIndex, setTrialIndex] = useState<number>(1);
  const [hasTriggerAlignment, setHasTriggerAlignment] = useState<boolean>(false);
  const [triggerOffsetSec, setTriggerOffsetSec] = useState<number>(0);
  const { registerRecords } = useProvenance();
  const [maxLagMs, setMaxLagMs] = useState<number>(500);
  const [trfRidgeLambda, setTrfRidgeLambda] = useState<number>(1.0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedAudio = useMemo(() => {
    if (audioVersion === 'custom' && customStimulus) return customStimulus;
    const matched = audioResults.find((r) => r.methodId === audioVersion);
    if (matched) return matched.outputAudio;
    return noisyAudio;
  }, [audioVersion, customStimulus, audioResults, noisyAudio]);

  const activeEegCh = useMemo(() => {
    if (!eegDataset) return '';
    return eegDataset.channelNames.includes(selectedEegChannel)
      ? selectedEegChannel
      : eegDataset.channelNames[0];
  }, [eegDataset, selectedEegChannel]);

  useEffect(() => {
    registerRecords(
      buildRelationshipProvenance(
        relationshipResult,
        {
          audioVersionLabel: audioVersion,
          eegChannel: activeEegCh || 'O1',
          trialIndex,
          triggerOffsetSec,
          envelopeCutoffHz,
          maxLagMs,
          trfRidgeLambda,
          permutations: 60,
          hasTriggerAlignment,
        },
        selectedAudio,
        eegDataset
      )
    );
  }, [
    relationshipResult,
    audioVersion,
    activeEegCh,
    trialIndex,
    triggerOffsetSec,
    envelopeCutoffHz,
    maxLagMs,
    trfRidgeLambda,
    hasTriggerAlignment,
    selectedAudio,
    eegDataset,
    registerRecords,
  ]);

  const previewEnvelope = useMemo(() => {
    if (!selectedAudio) return null;
    const targetFs = eegDataset?.samplingRateHz ?? 128;
    const env = extractAudioEnvelope(
      selectedAudio.samples,
      selectedAudio.sampleRate,
      targetFs,
      envelopeCutoffHz
    );
    const time = Array.from({ length: env.length }, (_, i) => Number((i / targetFs).toFixed(3)));
    return { time, values: Array.from(env) };
  }, [selectedAudio, eegDataset, envelopeCutoffHz]);

  const handleUploadCustomStimulus = async (file: File) => {
    setErrorMsg(null);
    try {
      const { audio } = await uploadAudioAsset(file);
      setCustomStimulus(audio);
      setAudioVersion('custom');
      if (!noisyAudio && onUploadAudioFallback) {
        onUploadAudioFallback(file);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca berkas audio stimulus.');
    }
  };

  const handleQuickUploadEeg = async (file: File) => {
    setErrorMsg(null);
    try {
      const res = await uploadEegFile(file, 256);
      if (res.kind === 'dataset' && res.dataset && onLoadEegDataset) {
        onLoadEegDataset(res.dataset);
        setSelectedEegChannel(res.dataset.channelNames[0] ?? '');
        setTriggerOffsetSec(0);
      } else if (res.kind === 'csv-preview') {
        setErrorMsg('Berkas CSV memerlukan pemetaan kolom di halaman EEG Analysis.');
        onNavigateToEeg?.();
      } else if (res.kind === 'backend-required') {
        setErrorMsg(res.message ?? 'Format memerlukan backend Python MNE-Python.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca berkas EEG.');
    }
  };

  // Clamp triggerOffsetSec when dataset duration changes
  useEffect(() => {
    if (!eegDataset) {
      setTriggerOffsetSec(0);
      return;
    }
    const maxOffset = Math.max(0, Number((eegDataset.durationSec - 0.5).toFixed(1)));
    setTriggerOffsetSec((prev) => Math.min(prev, maxOffset));
  }, [eegDataset?.id, eegDataset?.durationSec]);

  // Reactive live recomputation whenever both Audio & EEG and any slider/param change
  useEffect(() => {
    if (!selectedAudio || !eegDataset || !activeEegCh) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsComputing(true);
      setErrorMsg(null);
      try {
        const cfg: RelationshipConfig = {
          audioVersionLabel: audioVersion,
          eegChannel: activeEegCh,
          trialIndex,
          hasTriggerAlignment,
          triggerOffsetSec,
          envelopeCutoffHz,
          maxLagMs,
          trfRidgeLambda,
          permutations: 60,
        };
        const { result } = await analyzeAudioEegRelationship(
          selectedAudio.samples,
          selectedAudio.sampleRate,
          eegDataset.channels[activeEegCh],
          eegDataset.samplingRateHz,
          cfg
        );
        if (!cancelled) onResultComputed(result);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Gagal menjalankan analisis Audio–EEG.');
        }
      } finally {
        if (!cancelled) setIsComputing(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedAudio,
    eegDataset,
    activeEegCh,
    audioVersion,
    trialIndex,
    hasTriggerAlignment,
    triggerOffsetSec,
    envelopeCutoffHz,
    maxLagMs,
    trfRidgeLambda,
  ]);

  const handleRunRelationship = async () => {
    setErrorMsg(null);
    if (!selectedAudio) {
      setErrorMsg('Pilih atau unggah stimulus audio terlebih dahulu.');
      return;
    }
    if (!eegDataset || !activeEegCh) {
      setErrorMsg('Muat dataset EEG pada halaman EEG Analysis terlebih dahulu.');
      return;
    }

    setIsComputing(true);
    try {
      const cfg: RelationshipConfig = {
        audioVersionLabel: audioVersion,
        eegChannel: activeEegCh,
        trialIndex,
        hasTriggerAlignment,
        triggerOffsetSec,
        envelopeCutoffHz,
        maxLagMs,
        trfRidgeLambda,
        permutations: 60,
      };
      const { result } = await analyzeAudioEegRelationship(
        selectedAudio.samples,
        selectedAudio.sampleRate,
        eegDataset.channels[activeEegCh],
        eegDataset.samplingRateHz,
        cfg
      );
      onResultComputed(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menjalankan analisis Audio–EEG.');
    } finally {
      setIsComputing(false);
    }
  };

  const plotColors = useMemo(() => {
    void isDark;
    return {
      accent: getCssVar('--signal-denoised', '#1B9AAA'),
      muted: getCssVar('--signal-noisy', '#5E6E7B'),
      success: getCssVar('--signal-reference', '#4C8F47'),
      coral: getCssVar('--signal-coral', '#E0506A'),
    };
  }, [isDark]);

  const accentColor = plotColors.accent;
  const mutedColor = plotColors.muted;
  const successColor = plotColors.success;

  return (
    <div className="space-y-6">
      {/* Scientific Guardrail Banner */}
      <section className="sonora-card-cream sonora-accent-warm p-4 sm:p-5 text-[14px] text-[var(--text-primary)]">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--warning)]" />
          <div className="space-y-1">
            <div className="font-bold text-[var(--heading)]">
              Batasan Ilmiah &amp; Status Sinkronisasi Trigger:{' '}
              {hasTriggerAlignment
                ? 'Trigger Eksperimental Dikonfirmasi Pengguna'
                : 'Mode Eksploratori (Tanpa Trigger Sinkronisasi)'}
            </div>
            <p className="text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
              Jangan memasangkan rekaman EEG dan audio yang tidak direkam dalam sesi eksperimen yang sama seolah-olah keduanya memiliki hubungan stimulus–respons tervalidasi. Korelasi silang, koherensi, dan skor TRF tidak membuktikan kausalitas—dan versi audio terfilter tidak boleh diklaim mengubah respons otak apabila EEG tidak direkam saat subjek mendengarkan versi audio tersebut.
            </p>
          </div>
        </div>
      </section>

      {/* Two Separate Input Panels: A. Audio Stimulus & B. EEG Recording */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* A. AUDIO STIMULUS */}
        <div className="sonora-card sonora-accent-ocean p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b sonora-divider pb-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-[18px] text-[var(--heading)]">
                A. Stimulus Audio
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Ekstraksi envelope amplitudo dan konfigurasi sampling rate audio.
              </p>
            </div>
            <button
              type="button"
              onClick={() => customAudioRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3.5 py-1.5 text-[12.5px] font-bold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent)]"
            >
              <Upload className="h-3.5 w-3.5" />
              Unggah Stimulus
            </button>
            <input
              ref={customAudioRef}
              type="file"
              accept=".wav,.mp3,.flac,audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadCustomStimulus(file);
                e.target.value = '';
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                Versi Stimulus Audio
              </label>
              <select
                data-prov-ignore="true"
                value={audioVersion}
                onChange={(e) => setAudioVersion(e.target.value)}
                className="sonora-select w-full px-3.5 py-2 text-[13px]"
              >
                <option value="original">Audio Masukan Asli</option>
                {audioResults.map((r) => (
                  <option key={r.methodId} value={r.methodId}>
                    {r.methodLabel}
                  </option>
                ))}
                {customStimulus && <option value="custom">{customStimulus.name}</option>}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Cutoff Low-pass Envelope (
                <ProvNumber id="rel.param.envelope_cutoff" kind="Parameter" compact>
                  {envelopeCutoffHz} Hz
                </ProvNumber>
                )
              </label>
              <input
                type="range"
                min={4}
                max={25}
                step={1}
                value={envelopeCutoffHz}
                onChange={(e) => setEnvelopeCutoffHz(Number(e.target.value))}
                className="sonora-slider mt-2.5 w-full"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-[12px]">
            <span className="min-w-0 text-[var(--text-secondary)]">
              Audio aktif:{' '}
              <strong data-prov-ignore="true" className="font-mono text-[var(--text-primary)] [overflow-wrap:anywhere]">
                {selectedAudio ? selectedAudio.name : 'Belum tersedia'}
              </strong>
            </span>
            <span className="font-mono text-[var(--text-primary)]">
              {selectedAudio ? (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <ProvNumber
                    id="audio.input.sample_rate"
                    kind={selectedAudio.isDemoData ? 'DEMO' : 'Terukur'}
                    compact
                  >
                    {selectedAudio.sampleRate.toLocaleString('id-ID')} Hz
                  </ProvNumber>
                  <span>·</span>
                  <ProvNumber
                    id="audio.input.duration"
                    kind={selectedAudio.isDemoData ? 'DEMO' : 'Dihitung'}
                    compact
                  >
                    {selectedAudio.durationSec.toFixed(2)} s
                  </ProvNumber>
                </span>
              ) : (
                <ProvNumber id="audio.input.sample_rate" missingReason="Belum ada audio stimulus aktif">
                  –
                </ProvNumber>
              )}
            </span>
          </div>
        </div>

        {/* B. EEG RECORDING */}
        <div className="sonora-card-alt sonora-accent-coral p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b sonora-divider pb-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-[18px] text-[var(--heading)]">
                B. Rekaman EEG
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Pilih kanal EEG, trial eksperimen, dan penyelarasan trigger bila tersedia.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onLoadEegDataset && (
                <>
                  <button
                    type="button"
                    onClick={() => quickEegRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-[12.5px] font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Unggah EEG
                  </button>
                  <input
                    ref={quickEegRef}
                    type="file"
                    accept=".edf,.csv,.txt,.json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleQuickUploadEeg(f);
                      e.target.value = '';
                    }}
                  />
                </>
              )}
              <button
                type="button"
                disabled={isComputing}
                onClick={handleRunRelationship}
                className="sonora-pill-coral inline-flex w-full items-center justify-center gap-1.5 px-4 py-2 text-[13px] disabled:opacity-50 sm:w-auto"
              >
                <Play className="h-3.5 w-3.5 shrink-0" />
                {isComputing ? 'Menghitung Live…' : 'Analisis Relasi'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[12.5px] font-semibold text-[var(--text-secondary)]">
                Kanal EEG
              </label>
              <select
                data-prov-ignore="true"
                disabled={!eegDataset}
                value={activeEegCh}
                onChange={(e) => setSelectedEegChannel(e.target.value)}
                className="sonora-select w-full px-3.5 py-2 font-mono text-[13px] disabled:opacity-45"
              >
                {eegDataset ? (
                  eegDataset.channelNames.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))
                ) : (
                  <option value="">Belum ada dataset EEG</option>
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Trial / Segmen
              </label>
              <input
                type="number"
                min={1}
                max={99}
                value={trialIndex}
                onChange={(e) => setTrialIndex(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 font-mono text-[13px]"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
                <span>Offset Trigger</span>
                <span data-prov-ignore="true" className="font-mono font-semibold text-[var(--heading)]">
                  {triggerOffsetSec.toFixed(1)} s
                </span>
              </label>
              <input
                type="range"
                min={0}
                max={Math.max(0.5, eegDataset ? Number((eegDataset.durationSec - 0.5).toFixed(1)) : 10)}
                step={0.1}
                disabled={!eegDataset}
                value={triggerOffsetSec}
                onChange={(e) => setTriggerOffsetSec(Number(e.target.value))}
                className="sonora-slider mt-3 w-full disabled:opacity-45"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[12px]">
            <label className="inline-flex items-center gap-2 text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={hasTriggerAlignment}
                onChange={(e) => setHasTriggerAlignment(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Data memiliki informasi trigger stimulus tersinkronisasi</span>
            </label>
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11.5px] text-[var(--text-secondary)]">
              <ProvNumber id="rel.param.max_lag_ms" kind="Parameter" compact>
                Lag {maxLagMs} ms
              </ProvNumber>
              <input
                type="range"
                min={100}
                max={1000}
                step={50}
                value={maxLagMs}
                onChange={(e) => setMaxLagMs(Number(e.target.value))}
                className="sonora-slider w-20"
              />
              <ProvNumber id="rel.param.lambda" kind="Parameter" compact>
                λ={trfRidgeLambda.toFixed(1)}
              </ProvNumber>
              <input
                type="range"
                min={0.1}
                max={10}
                step={0.1}
                value={trfRidgeLambda}
                onChange={(e) => setTrfRidgeLambda(Number(e.target.value))}
                className="sonora-slider w-16"
              />
              <span>· Perm:</span>
              <ProvNumber id="rel.param.permutations" kind="Parameter" compact>
                60
              </ProvNumber>
            </div>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-2xl border-2 border-[var(--error)]/40 bg-[var(--error)]/10 px-4 py-3 text-[13px] text-[var(--error)]">
          {errorMsg}
        </div>
      )}

      {/* Preview Envelope if relationship not yet run */}
      {!relationshipResult && previewEnvelope && (
        <section className="sonora-card sonora-accent-warm p-5">
          <h3 className="text-[16.5px] text-[var(--heading)]">
            <span data-prov-ignore="true">Gambar 1. </span>
            Pratinjau Envelope Amplitudo Audio (Z-Score)
          </h3>
          <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
            Muat dataset EEG di halaman EEG Analysis lalu klik &ldquo;Analisis Relasi&rdquo; untuk menghitung korelasi silang, koherensi, dan TRF.
          </p>
          <PlotlyChart
            isDark={isDark}
            height={210}
            data={[
              {
                x: previewEnvelope.time,
                y: previewEnvelope.values,
                type: 'scatter',
                mode: 'lines',
                name: 'Envelope Audio (Z)',
                line: { color: accentColor, width: 1.7 },
              },
            ]}
            layout={{
              xaxis: { title: { text: 'Waktu (detik)' } },
              yaxis: { title: { text: 'Amplitudo Ternormalisasi (Z)' } },
            }}
          />
        </section>
      )}

      {/* Results Plots & Summary Metrics */}
      {relationshipResult && (() => {
        const relKind = selectedAudio?.isDemoData || eegDataset?.isSyntheticCalibration ? 'DEMO' : 'Dihitung';
        return (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sonora-card p-4">
              <div className="text-[12px] font-bold text-[var(--text-secondary)]">Korelasi Silang Puncak</div>
              <div className="mt-1.5">
                <span className="sonora-big-num sonora-num-underline-ocean inline-flex items-baseline gap-1 whitespace-nowrap text-[21px] sm:text-[24px]">
                  <span>r =</span>
                  <ProvNumber id="rel.metric.peak_corr" kind={relKind}>
                    {relationshipResult.peakCorrelation.toFixed(3)}
                  </ProvNumber>
                </span>
              </div>
              <div className="mt-2 font-mono text-[12px] text-[var(--text-secondary)]">
                Lag{' '}
                <ProvNumber id="rel.metric.peak_lag_ms" kind={relKind} compact>
                  {relationshipResult.peakLagMs.toFixed(1)} ms
                </ProvNumber>
              </div>
            </div>

            <div className="sonora-card-alt p-4">
              <div className="text-[12px] font-bold text-[var(--text-secondary)]">
                Koherensi Rata-rata (
                <ProvNumber id="param.relationship.coherence_band_hz" kind="Rujukan" compact>
                  1–12 Hz
                </ProvNumber>
                )
              </div>
              <div className="mt-1.5">
                <span className="sonora-big-num sonora-num-underline-coral inline-flex items-baseline whitespace-nowrap text-[21px] sm:text-[24px]">
                  <ProvNumber id="rel.metric.coherence" kind={relKind}>
                    {relationshipResult.meanCoherenceLowBand.toFixed(3)}
                  </ProvNumber>
                </span>
              </div>
              <div className="mt-2 text-[12px] text-[var(--text-secondary)]">
                Magnitude-squared coherence
              </div>
            </div>

            <div className="sonora-card p-4">
              <div className="text-[12px] font-bold text-[var(--text-secondary)]">Skor Prediksi TRF</div>
              <div className="mt-1.5">
                <span className="sonora-big-num sonora-num-underline-warm inline-flex items-baseline gap-1 whitespace-nowrap text-[21px] sm:text-[24px]">
                  <span>r =</span>
                  <ProvNumber id="rel.metric.trf_r" kind={relKind}>
                    {relationshipResult.predictionScoreR.toFixed(3)}
                  </ProvNumber>
                </span>
              </div>
              <div className="mt-2 text-[12px] text-[var(--text-secondary)]">
                Model maju Ridge (
                <ProvNumber id="param.relationship.trf_lag_max_ms" kind="Parameter" compact>
                  0–{relationshipResult.trfLagsMs[relationshipResult.trfLagsMs.length - 1] ?? 350} ms
                </ProvNumber>
                )
              </div>
            </div>

            <div className="sonora-card-alt p-4">
              <div className="text-[12px] font-bold text-[var(--text-secondary)]">Uji Permutasi Sirkular</div>
              <div className="mt-1.5">
                <span className="sonora-big-num sonora-num-underline-ocean inline-flex items-baseline gap-1 whitespace-nowrap text-[21px] sm:text-[24px]">
                  <span>p =</span>
                  <ProvNumber id="rel.metric.perm_p" kind={relKind}>
                    {relationshipResult.permutationPValue.toFixed(3)}
                  </ProvNumber>
                </span>
              </div>
              <div className="mt-2 text-[12px] text-[var(--text-secondary)]">
                {relationshipResult.hasTriggerAlignment ? 'Tersinkronisasi' : 'Eksploratori non-trigger'}
              </div>
            </div>
          </section>

          <section className="space-y-4">
            <div className="sonora-card-cream flex flex-wrap items-center gap-4 px-5 py-3 text-[13px]" data-prov-ignore="true">
              <span className="font-bold text-[var(--heading)]">Legenda Kurva Relasi:</span>
              <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <span className="sonora-legend-swatch" style={{ backgroundColor: accentColor }} />
                Envelope / Korelasi / TRF
              </span>
              <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <span className="sonora-legend-swatch" style={{ backgroundColor: mutedColor }} />
                EEG {activeEegCh}
              </span>
              <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <span className="sonora-legend-swatch" style={{ backgroundColor: successColor }} />
                Koherensi Spektral
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {/* Envelope vs EEG */}
              <div className="sonora-card sonora-accent-ocean p-5">
                <h3 className="text-[16.5px] text-[var(--heading)]">
                  <span data-prov-ignore="true">Gambar 1. </span>
                  Envelope Audio vs. Gelombang EEG (<span data-prov-ignore="true">{activeEegCh}</span>)
                </h3>
                <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
                  Perbandingan Z-score envelope stimulus audio terhadap fluktuasi EEG kanal terpilih pada domain waktu terselaraskan.
                </p>
                <PlotlyChart
                  isDark={isDark}
                  height={230}
                  data={[
                    {
                      x: relationshipResult.timeSec,
                      y: relationshipResult.audioEnvelope,
                      type: 'scatter',
                      mode: 'lines',
                      name: 'Envelope Audio (Z)',
                      line: { color: accentColor, width: 1.6 },
                    },
                    {
                      x: relationshipResult.timeSec,
                      y: relationshipResult.eegSignal,
                      type: 'scatter',
                      mode: 'lines',
                      name: `EEG ${activeEegCh} (Z)`,
                      line: { color: mutedColor, width: 1.2 },
                    },
                  ]}
                  layout={{
                    xaxis: { title: { text: 'Waktu Terselaraskan (detik)' } },
                    yaxis: { title: { text: 'Amplitudo Z-Score' } },
                  }}
                />
              </div>

              {/* Cross-Correlation */}
              <div className="sonora-card sonora-accent-coral p-5">
                <h3 className="text-[16.5px] text-[var(--heading)]">
                  <span data-prov-ignore="true">Gambar 2. </span>
                  Fungsi Korelasi Silang (Cross-Correlation)
                </h3>
                <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
                  Kurva korelasi ternormalisasi antara envelope audio dan EEG terhadap pergeseran lag waktu.
                </p>
                <PlotlyChart
                  isDark={isDark}
                  height={230}
                  data={[
                    {
                      x: relationshipResult.lagsMs,
                      y: relationshipResult.crossCorrelation,
                      type: 'scatter',
                      mode: 'lines',
                      name: 'Korelasi (r)',
                      line: { color: plotColors.coral, width: 1.8 },
                    },
                  ]}
                  layout={{
                    xaxis: { title: { text: 'Lag Waktu (ms)' } },
                    yaxis: { title: { text: 'Korelasi r' }, range: [-1, 1] },
                  }}
                />
              </div>

              {/* Coherence */}
              <div className="sonora-card sonora-accent-warm p-5">
                <h3 className="text-[16.5px] text-[var(--heading)]">
                  <span data-prov-ignore="true">Gambar 3. </span>
                  Koherensi Spektral Welch (
                  <ProvNumber id="rel.metric.coherence" kind={relKind} compact>
                    0–{Math.round(relationshipResult.coherenceFreqsHz[relationshipResult.coherenceFreqsHz.length - 1] ?? 30)} Hz
                  </ProvNumber>
                  )
                </h3>
                <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
                  Konsistensi fase-amplitudo berbasis magnitude-squared coherence pada pita frekuensi rendah.
                </p>
                <PlotlyChart
                  isDark={isDark}
                  height={230}
                  data={[
                    {
                      x: relationshipResult.coherenceFreqsHz,
                      y: relationshipResult.coherenceValues,
                      type: 'scatter',
                      mode: 'lines',
                      name: 'Koherensi Cxy(f)',
                      line: { color: successColor, width: 1.8 },
                    },
                  ]}
                  layout={{
                    xaxis: { title: { text: 'Frekuensi (Hz)' } },
                    yaxis: { title: { text: 'Koherensi' }, range: [0, 1.05] },
                  }}
                />
              </div>

              {/* TRF Response */}
              <div className="sonora-card sonora-accent-ocean p-5">
                <h3 className="text-[16.5px] text-[var(--heading)]">
                  <span data-prov-ignore="true">Gambar 4. </span>
                  Temporal Response Function (TRF ·{' '}
                  <ProvNumber id="param.relationship.trf_lag_max_ms" kind="Parameter" compact>
                    0–{relationshipResult.trfLagsMs[relationshipResult.trfLagsMs.length - 1] ?? 350} ms
                  </ProvNumber>
                  )
                </h3>
                <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
                  Estimasi bobot impuls respons sistem linear terhadap modulasi envelope audio menggunakan regularisasi Ridge.
                </p>
                <PlotlyChart
                  isDark={isDark}
                  height={230}
                  data={[
                    {
                      x: relationshipResult.trfLagsMs,
                      y: relationshipResult.trfWeights,
                      type: 'scatter',
                      mode: 'lines+markers',
                      name: 'Bobot TRF w(τ)',
                      line: { color: accentColor, width: 1.9 },
                      marker: { size: 6 },
                    },
                  ]}
                  layout={{
                    xaxis: { title: { text: 'Lag Respons τ (ms)' } },
                    yaxis: { title: { text: 'Bobot TRF' } },
                  }}
                />
              </div>
            </div>
          </section>
        </>
        );
      })()}
    </div>
  );
};
