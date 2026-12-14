import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Play, Upload } from 'lucide-react';
import { PlotlyChart } from '../components/charts/PlotlyChart';
import { ProvNumber } from '../components/provenance/ProvNumber';
import { useProvenance } from '../context/ProvenanceContext';
import {
  buildSyntheticEegCalibrationDataset,
  EegDataset,
  EegProcessingOutput,
} from '../dsp/eegOffline';
import { computeMagnitudeSpectrum, computeStftSpectrogram } from '../dsp/fft';
import { buildEegProvenance } from '../dsp/provenance';
import {
  analyzeEegDataset,
  buildDatasetFromCsvMapping,
  uploadEegFile,
} from '../services/eegService';
import { CsvParsePreview, FilterConfig } from '../types/sonora';
import { getCssVar } from '../utils/themeVars';

interface EEGAnalysisProps {
  dataset: EegDataset | null;
  eegOutput: EegProcessingOutput | null;
  focusChannel: string;
  filterConfig: FilterConfig;
  isDark: boolean;
  onSelectFocusChannel: (ch: string) => void;
  onUpdateFilterConfig: (patch: Partial<FilterConfig>) => void;
  onLoadDataset: (ds: EegDataset) => void;
  onProcessedOutput: (out: EegProcessingOutput) => void;
}

export const EEGAnalysis: React.FC<EEGAnalysisProps> = ({
  dataset,
  eegOutput,
  focusChannel,
  filterConfig,
  isDark,
  onSelectFocusChannel,
  onUpdateFilterConfig,
  onLoadDataset,
  onProcessedOutput,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [backendNotice, setBackendNotice] = useState<string | null>(null);

  // CSV column configuration modal/panel state
  const [csvPreview, setCsvPreview] = useState<CsvParsePreview | null>(null);
  const [csvTimeCol, setCsvTimeCol] = useState<string>('');
  const [csvSelectedCols, setCsvSelectedCols] = useState<string[]>([]);
  const [csvManualFs, setCsvManualFs] = useState<number>(256);

  // Analysis window, channel selection & live view controls
  const [selectedChannels, setSelectedChannels] = useState<string[]>(
    dataset ? dataset.channelNames.slice(0, 4) : []
  );
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(dataset ? Math.min(10, dataset.durationSec) : 8);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [waveformViewMode, setWaveformViewMode] = useState<'focus' | 'multichannel'>('focus');
  const [showFullFreq, setShowFullFreq] = useState(false);

  // Sync window and initial active channels whenever a new dataset is loaded
  useEffect(() => {
    if (!dataset) {
      setSelectedChannels([]);
      setStartSec(0);
      setEndSec(8);
      return;
    }
    setSelectedChannels(dataset.channelNames.slice(0, 4));
    setStartSec(0);
    setEndSec(Number(Math.min(10, dataset.durationSec).toFixed(1)));
  }, [dataset?.id, dataset?.durationSec]);

  const handleFileSelected = async (file: File) => {
    setErrorMsg(null);
    setBackendNotice(null);
    setCsvPreview(null);

    try {
      const res = await uploadEegFile(file, 256);
      if (res.kind === 'csv-preview' && res.csvPreview) {
        const preview = res.csvPreview;
        setCsvPreview(preview);
        setCsvTimeCol(preview.suggestedTimeCol ?? '');
        const candidateCols = preview.headers.filter((h) => h !== preview.suggestedTimeCol);
        setCsvSelectedCols(candidateCols.slice(0, 6));
        setCsvManualFs(preview.inferredFs ?? 256);
        return;
      }

      if (res.kind === 'backend-required') {
        setBackendNotice(res.message ?? 'Format memerlukan backend Python MNE-Python.');
        return;
      }

      if (res.kind === 'dataset' && res.dataset) {
        onLoadDataset(res.dataset);
        const initCh = res.dataset.channelNames.slice(0, 4);
        setSelectedChannels(initCh);
        onSelectFocusChannel(initCh[0]);
        setStartSec(0);
        setEndSec(Math.min(10, res.dataset.durationSec));
        onUpdateFilterConfig({ sampleRate: res.dataset.samplingRateHz });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca berkas EEG.');
    }
  };

  const handleConfirmCsvMapping = () => {
    if (!csvPreview) return;
    setErrorMsg(null);
    try {
      const ds = buildDatasetFromCsvMapping(
        csvPreview,
        csvTimeCol || null,
        csvSelectedCols,
        csvManualFs
      );
      onLoadDataset(ds);
      const initCh = ds.channelNames.slice(0, 4);
      setSelectedChannels(initCh);
      onSelectFocusChannel(initCh[0]);
      setStartSec(0);
      setEndSec(Math.min(10, ds.durationSec));
      onUpdateFilterConfig({ sampleRate: ds.samplingRateHz });
      setCsvPreview(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Konfigurasi kolom CSV tidak valid.');
    }
  };

  const handleLoadDemoCalibration = () => {
    setErrorMsg(null);
    setBackendNotice(null);
    setCsvPreview(null);
    const cal = buildSyntheticEegCalibrationDataset();
    onLoadDataset(cal);
    const initCh = cal.channelNames.slice(0, 4);
    setSelectedChannels(initCh);
    onSelectFocusChannel(initCh[0]);
    setStartSec(0);
    setEndSec(cal.durationSec);
    onUpdateFilterConfig({
      sampleRate: cal.samplingRateHz,
      type: 'bandpass',
      cutoffHz: 1,
      cutoffHighHz: 40,
      order: 4,
    });
  };

  const activeChannels = useMemo(() => {
    if (!dataset) return [];
    const valid = selectedChannels.filter((c) => dataset.channelNames.includes(c));
    return valid.length > 0 ? valid : [dataset.channelNames[0]];
  }, [dataset, selectedChannels]);

  const activeFocus = useMemo(() => {
    if (!dataset) return '';
    return activeChannels.includes(focusChannel) ? focusChannel : activeChannels[0];
  }, [dataset, activeChannels, focusChannel]);

  const nyquist = dataset ? Math.floor(dataset.samplingRateHz / 2) : 128;
  const maxFreqHz = showFullFreq ? nyquist : Math.min(60, nyquist);

  // Reactive live recomputation whenever dataset, activeChannels, window, or filterConfig changes
  useEffect(() => {
    if (!dataset || activeChannels.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsAnalyzing(true);
      try {
        const out = await analyzeEegDataset(dataset, activeChannels, startSec, endSec, filterConfig);
        if (!cancelled) onProcessedOutput(out);
      } finally {
        if (!cancelled) setIsAnalyzing(false);
      }
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataset, activeChannels, startSec, endSec, filterConfig]);

  const handleRunAnalysis = async () => {
    if (!dataset) return;
    setIsAnalyzing(true);
    try {
      const out = await analyzeEegDataset(dataset, activeChannels, startSec, endSec, filterConfig);
      onProcessedOutput(out);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const focusData = useMemo(() => {
    if (!dataset || !activeFocus) return null;
    const processed = eegOutput?.channelResults[activeFocus];
    if (processed) return processed;

    const fs = dataset.samplingRateHz;
    const sIdx = Math.max(0, Math.floor(startSec * fs));
    const eIdx = Math.min(dataset.totalSamples, Math.max(sIdx + 32, Math.floor(endSec * fs)));
    const raw = dataset.channels[activeFocus].slice(sIdx, eIdx);
    const timeSec = Array.from({ length: raw.length }, (_, i) =>
      Number(((sIdx + i) / fs).toFixed(4))
    );
    return {
      channel: activeFocus,
      timeSec,
      raw,
      filtered: null as Float32Array | null,
      psdBefore: null,
      psdAfter: null,
      bands: null,
    };
  }, [dataset, activeFocus, eegOutput, startSec, endSec]);

  const stackedTraces = useMemo(() => {
    if (!dataset || waveformViewMode !== 'multichannel') return [];
    const fs = dataset.samplingRateHz;
    const sIdx = Math.max(0, Math.floor(startSec * fs));
    const eIdx = Math.min(dataset.totalSamples, Math.max(sIdx + 32, Math.floor(endSec * fs)));
    const rawArrays = activeChannels.map((ch) => {
      const comp = eegOutput?.channelResults[ch];
      return {
        ch,
        timeSec:
          comp?.timeSec ??
          Array.from({ length: eIdx - sIdx }, (_, i) => Number(((sIdx + i) / fs).toFixed(4))),
        vec: comp ? comp.filtered : dataset.channels[ch].slice(sIdx, eIdx),
      };
    });
    let maxDev = 25;
    for (const item of rawArrays) {
      let mean = 0;
      for (let i = 0; i < item.vec.length; i++) mean += item.vec[i];
      mean /= Math.max(1, item.vec.length);
      for (let i = 0; i < item.vec.length; i++) {
        const d = Math.abs(item.vec[i] - mean);
        if (d > maxDev) maxDev = d;
      }
    }
    const stepOffset = Math.max(40, Math.ceil(maxDev * 1.8));
    return rawArrays.map((item, idx) => {
      let mean = 0;
      for (let i = 0; i < item.vec.length; i++) mean += item.vec[i];
      mean /= Math.max(1, item.vec.length);
      const offset = (rawArrays.length - 1 - idx) * stepOffset;
      return {
        ch: item.ch,
        timeSec: item.timeSec,
        y: Array.from(item.vec, (v) => v - mean + offset),
      };
    });
  }, [dataset, waveformViewMode, activeChannels, startSec, endSec, eegOutput]);

  const fftComparison = useMemo(() => {
    if (!dataset || !focusData) return null;
    const rawFft = computeMagnitudeSpectrum(focusData.raw, dataset.samplingRateHz, 512, 'hann');
    const filtFft = focusData.filtered
      ? computeMagnitudeSpectrum(focusData.filtered, dataset.samplingRateHz, 512, 'hann')
      : null;
    return { rawFft, filtFft };
  }, [dataset, focusData]);

  const eegSpec = useMemo(() => {
    if (!dataset || !focusData) return null;
    const vec = focusData.filtered ?? focusData.raw;
    const spec = computeStftSpectrogram(vec, dataset.samplingRateHz, 256, 'hann', 120);
    const stopIdx = spec.frequencies.findIndex((f) => f > maxFreqHz);
    const cut = stopIdx === -1 ? spec.frequencies.length : stopIdx;
    return {
      times: spec.times.map((t) => Number((t + startSec).toFixed(2))),
      frequencies: spec.frequencies.slice(0, cut),
      zDb: spec.zDb.slice(0, cut),
    };
  }, [dataset, focusData, startSec, maxFreqHz]);

  const { registerRecords } = useProvenance();
  const processedFocus = eegOutput?.channelResults[activeFocus] ?? null;

  useEffect(() => {
    const recs = buildEegProvenance(
      dataset,
      eegOutput,
      activeFocus,
      filterConfig,
      startSec,
      endSec
    );
    if (recs.length > 0) registerRecords(recs);
  }, [dataset, eegOutput, activeFocus, filterConfig, startSec, endSec, registerRecords]);

  const plotColors = useMemo(() => {
    void isDark;
    return {
      raw: getCssVar('--signal-noisy', '#5E6E7B'),
      filt: getCssVar('--signal-denoised', '#1B9AAA'),
      delta: getCssVar('--label-intro', '#4A9BAE'),
      theta: getCssVar('--label-verse', '#4C8F47'),
      alpha: getCssVar('--label-chorus', '#DD5470'),
      beta: getCssVar('--label-bridge', '#E8A66B'),
      gamma: getCssVar('--label-instrumental', '#41799F'),
    };
  }, [isDark]);

  const lineRaw = plotColors.raw;
  const lineFilt = plotColors.filt;
  const eegDataKind = dataset?.isSyntheticCalibration ? 'DEMO' : 'Terukur';
  const eegCalcKind = dataset?.isSyntheticCalibration ? 'DEMO' : 'Dihitung';

  return (
    <div className="space-y-6">
      {/* Permanent DEMO DATA Banner */}
      {dataset?.isSyntheticCalibration && (
        <div
          role="status"
          className="sonora-demo-banner flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13.5px] font-bold"
        >
          <span>DATA DEMO AKTIF · Dataset kalibrasi EEG sintetis non-fisiologis sedang digunakan</span>
          <span className="font-mono text-[12px] uppercase tracking-wider opacity-95">DEMO DATA</span>
        </div>
      )}

      {/* 1. UPLOAD & FORMAT PANEL */}
      <section className="sonora-card sonora-accent-ocean p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[18px] sm:text-[20px] text-[var(--heading)]">
              Unggah &amp; Konfigurasi Dataset EEG (Offline)
            </h2>
            <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">
              Mendukung unggahan langsung CSV (.csv) dan EDF (.edf) di browser, serta kesiapan antarmuka backend Python (MNE-Python) untuk BDF (.bdf) dan FIF (.fif).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="sonora-pill-ocean inline-flex items-center gap-2 px-4 py-2 text-[13px]"
            >
              <Upload className="h-3.5 w-3.5" />
              Pilih Berkas EEG
            </button>
            <button
              type="button"
              onClick={handleLoadDemoCalibration}
              className="sonora-pill-coral px-4 py-2 text-[13px]"
            >
              Muat DEMO DATA (Kalibrasi)
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.txt,.edf,.json,.bdf,.fif"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileSelected(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        {/* Drag & Drop Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFileSelected(file);
          }}
          className={`mt-4 rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
            isDragging
              ? 'border-[var(--accent)] bg-[var(--accent)]/5'
              : 'border-[var(--border)] bg-[var(--surface-subtle)]'
          }`}
        >
          <p className="text-[13px] font-medium text-[var(--text-primary)]">
            Seret &amp; lepas berkas EEG (.csv, .edf, .bdf, .fif, .json) di sini
          </p>
          <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
            Pastikan nilai amplitudo pada berkas CSV menggunakan satuan terkalibrasi yang diketahui (misalnya mikrovolt / µV).
          </p>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-2xl border-2 border-[var(--error)]/40 bg-[var(--error)]/10 px-4 py-2.5 text-[12.5px] text-[var(--error)]">
            {errorMsg}
          </div>
        )}

        {backendNotice && (
          <div className="mt-3 flex items-start gap-2.5 rounded-2xl border-2 border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-3 text-[12.5px] text-[var(--text-primary)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
            <div>
              <div className="font-semibold">Menunggu Backend Python (MNE-Python)</div>
              <p className="mt-0.5 text-[var(--text-secondary)]">{backendNotice}</p>
            </div>
          </div>
        )}

        {/* CSV Column & Fs Mapper */}
        {csvPreview && (
          <div className="mt-4 space-y-4 rounded-2xl border-2 border-[var(--accent)]/40 bg-[var(--surface-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Konfigurasi Kolom CSV · <span data-prov-ignore="true">{csvPreview.filename}</span>
                </h3>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Terdeteksi{' '}
                  <ProvNumber id="eeg.dataset.channels" kind="Terukur" compact>
                    {csvPreview.rowCount.toLocaleString('id-ID')}
                  </ProvNumber>{' '}
                  baris sampel. Pilih kolom waktu, kolom kanal EEG, dan frekuensi cuplik (Fs).
                </p>
              </div>
              <button
                type="button"
                onClick={handleConfirmCsvMapping}
                className="sonora-pill-ocean px-4 py-2 text-[12.5px]"
              >
                Konfirmasi &amp; Muat Dataset
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Kolom Waktu (Opsional)
                </label>
                <select
                  data-prov-ignore="true"
                  value={csvTimeCol}
                  onChange={(e) => setCsvTimeCol(e.target.value)}
                  className="sonora-select w-full px-3.5 py-2 text-[13px]"
                >
                  <option value="">Tidak ada kolom waktu</option>
                  {csvPreview.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 flex items-center justify-between text-[12px] font-medium text-[var(--text-secondary)]">
                  <span>Frekuensi Cuplik Manual (Hz)</span>
                  <ProvNumber id="param.eeg.default_fs" kind="Parameter" compact>
                    {csvManualFs} Hz
                  </ProvNumber>
                </label>
                <input
                  type="number"
                  min={32}
                  max={4096}
                  value={csvManualFs}
                  onChange={(e) => setCsvManualFs(Number(e.target.value) || 256)}
                  className="w-full rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 font-mono text-[13px]"
                />
              </div>

              <div>
                <label className="mb-1 flex items-center justify-between text-[12px] font-medium text-[var(--text-secondary)]">
                  <span>Kolom Kanal EEG</span>
                  <ProvNumber id="eeg.dataset.channels" kind="Parameter" compact>
                    {csvSelectedCols.length} dipilih
                  </ProvNumber>
                </label>
                <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-2">
                  {csvPreview.headers
                    .filter((h) => h !== csvTimeCol)
                    .map((h) => {
                      const active = csvSelectedCols.includes(h);
                      return (
                        <button
                          key={h}
                          type="button"
                          onClick={() =>
                            setCsvSelectedCols((prev) =>
                              prev.includes(h) ? prev.filter((x) => x !== h) : [...prev, h]
                            )
                          }
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[11.5px] font-semibold transition-colors ${
                            active
                              ? 'bg-[var(--accent-text)] text-white'
                              : 'bg-[var(--bg)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {h}
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Active Dataset Summary */}
        {dataset && (
          <div className="mt-4 space-y-3">
            {dataset.isSyntheticCalibration && (
              <div className="rounded-2xl border-2 border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-2.5 text-[12.5px] text-[var(--text-primary)]">
                <strong>DEMO DATA (Sinyal Kalibrasi Non-Fisiologis):</strong> Sinyal ini adalah gelombang uji sintetis (
                <ProvNumber id="eeg.dataset.fs" kind="DEMO" compact>
                  0,25 Hz + 10,5 Hz + 50 Hz
                </ProvNumber>
                ) untuk memverifikasi filter digital, bukan rekaman otak manusia nyata.
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-subtle)] p-4 sm:grid-cols-3 lg:grid-cols-5">
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--text-secondary)]">Nama Dataset</div>
                <div
                  className="mt-0.5 truncate font-mono text-[12.5px] font-medium"
                  title={dataset.name}
                  data-prov-ignore="true"
                >
                  {dataset.name}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--text-secondary)]">Frekuensi Cuplik</div>
                <div className="mt-0.5 font-mono text-[13px] font-semibold">
                  <ProvNumber id="eeg.dataset.fs" kind={eegDataKind}>
                    {dataset.samplingRateHz} Hz
                  </ProvNumber>
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--text-secondary)]">Jumlah Kanal</div>
                <div className="mt-0.5 font-mono text-[13px] font-semibold">
                  <ProvNumber id="eeg.dataset.channels" kind={eegDataKind}>
                    {dataset.channelNames.length} kanal
                  </ProvNumber>
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--text-secondary)]">Durasi</div>
                <div className="mt-0.5 font-mono text-[13px] font-semibold">
                  <ProvNumber id="eeg.dataset.duration" kind={eegCalcKind}>
                    {dataset.durationSec.toFixed(2)} s
                  </ProvNumber>
                </div>
              </div>
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <div className="text-[11px] text-[var(--text-secondary)]">Status</div>
                <div className="mt-0.5 text-[12.5px] font-medium text-[var(--success)]">
                  {dataset.preprocessingStatus} · Offline
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 2. FILTER CONTROLS & CHANNEL SELECTION */}
      {dataset && (
        <section className="sonora-card-alt sonora-accent-coral p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b sonora-divider pb-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-[18px] sm:text-[19px] text-[var(--heading)]">
                Pemilihan Kanal &amp; Filtering Band-Pass EEG
              </h2>
              <p className="text-[13.5px] text-[var(--text-secondary)]">
                Pilih kanal untuk tampilan multi-kanal serta satu kanal fokus untuk analisis PSD dan pita frekuensi.
              </p>
            </div>
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={handleRunAnalysis}
              className="sonora-pill-ocean inline-flex w-full items-center justify-center gap-2 px-4 py-2 text-[13px] disabled:opacity-50 sm:w-auto"
            >
              <Play className="h-3.5 w-3.5 shrink-0" />
              {isAnalyzing ? 'Menghitung Live…' : 'Jalankan Analisis EEG'}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="min-w-0 space-y-3 lg:col-span-5">
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="font-medium text-[var(--text-secondary)]">Kanal Aktif</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[var(--text-secondary)]">Fokus:</span>
                    <select
                      data-prov-ignore="true"
                      value={activeFocus}
                      onChange={(e) => onSelectFocusChannel(e.target.value)}
                      className="sonora-select px-3 py-0.5 font-mono text-[12px]"
                    >
                      {activeChannels.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {dataset.channelNames.map((ch) => {
                    const selected = activeChannels.includes(ch);
                    return (
                      <button
                        key={ch}
                        type="button"
                        data-prov-ignore="true"
                        onClick={() =>
                          setSelectedChannels((prev) =>
                            prev.includes(ch)
                              ? prev.length > 1
                                ? prev.filter((x) => x !== ch)
                                : prev
                              : [...prev, ch]
                          )
                        }
                        className={`rounded-full border-2 px-3 py-1 font-mono text-[12px] font-semibold transition-colors ${
                          selected
                            ? 'border-[var(--accent-text)] bg-[var(--accent-text)] text-white'
                            : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Window Controls */}
              <div className="rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-semibold text-[var(--text-secondary)]">Jendela Waktu Analisis</span>
                  <ProvNumber id="eeg.window.range" kind="Parameter" compact>
                    {startSec.toFixed(1)}–{endSec.toFixed(1)} s
                  </ProvNumber>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <div data-prov-ignore="true" className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>Mulai</span>
                      <span className="font-mono font-semibold">{startSec.toFixed(1)} s</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0, Number((dataset.durationSec - 1).toFixed(1)))}
                      step={0.5}
                      value={startSec}
                      onChange={(e) => {
                        const nextStart = Number(e.target.value);
                        setStartSec(nextStart);
                        if (endSec <= nextStart + 0.5) {
                          setEndSec(Math.min(dataset.durationSec, Number((nextStart + 1).toFixed(1))));
                        }
                      }}
                      className="sonora-slider mt-1 w-full"
                    />
                  </div>
                  <div>
                    <div data-prov-ignore="true" className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>Akhir</span>
                      <span className="font-mono font-semibold">{endSec.toFixed(1)} s</span>
                    </div>
                    <input
                      type="range"
                      min={Math.min(dataset.durationSec, Number((startSec + 1).toFixed(1)))}
                      max={Number(dataset.durationSec.toFixed(1))}
                      step={0.5}
                      value={endSec}
                      onChange={(e) => setEndSec(Number(e.target.value))}
                      className="sonora-slider mt-1 w-full"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 lg:col-span-7">
              <div className="min-w-0">
                <label className="mb-1 block text-[11.5px] font-semibold text-[var(--text-secondary)]">
                  Arsitektur
                </label>
                <select
                  value={filterConfig.architecture}
                  onChange={(e) =>
                    onUpdateFilterConfig({
                      architecture: e.target.value as 'FIR' | 'IIR',
                      order: e.target.value === 'FIR' ? 48 : 4,
                    })
                  }
                  className="sonora-select w-full px-3 py-1.5 text-[12.5px]"
                >
                  <option value="IIR">IIR Butterworth</option>
                  <option value="FIR">FIR Windowed-Sinc</option>
                </select>
              </div>
              <div className="min-w-0">
                <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[11.5px] font-semibold text-[var(--text-secondary)]">
                  <span>Jenis Filter</span>
                  <ProvNumber id="param.eeg.notch_hz" kind="Parameter" compact>
                    Notch 50 Hz
                  </ProvNumber>
                </label>
                <select
                  data-prov="param.eeg.notch_hz"
                  value={filterConfig.type}
                  onChange={(e) =>
                    onUpdateFilterConfig({ type: e.target.value as FilterConfig['type'] })
                  }
                  className="sonora-select w-full px-3 py-1.5 text-[12.5px]"
                >
                  <option value="bandpass">Band-pass</option>
                  <option value="highpass">High-pass</option>
                  <option value="lowpass">Low-pass</option>
                  <option value="bandstop">Notch (50/60 Hz)</option>
                </select>
              </div>
              <div className="min-w-0">
                <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[11.5px] text-[var(--text-secondary)]">
                  <span>Cutoff f₁–f₂</span>
                  <span className="inline-flex flex-wrap items-center gap-1">
                    <ProvNumber id="eeg.filter.cutoff_low" kind="Parameter" compact>
                      {filterConfig.cutoffHz}
                    </ProvNumber>
                    <ProvNumber id="eeg.filter.cutoff_high" kind="Parameter" compact>
                      {filterConfig.cutoffHighHz} Hz
                    </ProvNumber>
                  </span>
                </label>
                <div className="space-y-1.5">
                  <input
                    type="range"
                    min={0.5}
                    max={Math.max(1.5, nyquist - 2)}
                    step={0.5}
                    value={Math.min(filterConfig.cutoffHz, Math.max(1.5, nyquist - 2))}
                    onChange={(e) => {
                      const nextLow = Number(e.target.value);
                      onUpdateFilterConfig({
                        cutoffHz: nextLow,
                        cutoffHighHz: Math.max(nextLow + 1, filterConfig.cutoffHighHz),
                      });
                    }}
                    className="sonora-slider w-full"
                  />
                  <input
                    type="range"
                    min={Math.min(nyquist - 0.5, filterConfig.cutoffHz + 0.5)}
                    max={Math.max(2, nyquist - 0.5)}
                    step={0.5}
                    disabled={filterConfig.type === 'lowpass' || filterConfig.type === 'highpass'}
                    value={Math.min(filterConfig.cutoffHighHz, Math.max(2, nyquist - 0.5))}
                    onChange={(e) =>
                      onUpdateFilterConfig({ cutoffHighHz: Number(e.target.value) })
                    }
                    className="sonora-slider w-full disabled:opacity-45"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0.5}
                      max={nyquist - 1}
                      step={0.5}
                      value={filterConfig.cutoffHz}
                      onChange={(e) =>
                        onUpdateFilterConfig({ cutoffHz: Number(e.target.value) || 1 })
                      }
                      className="min-w-0 flex-1 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-[11.5px]"
                    />
                    <input
                      type="number"
                      min={filterConfig.cutoffHz + 0.5}
                      max={nyquist - 0.5}
                      step={0.5}
                      disabled={filterConfig.type === 'lowpass' || filterConfig.type === 'highpass'}
                      value={filterConfig.cutoffHighHz}
                      onChange={(e) =>
                        onUpdateFilterConfig({ cutoffHighHz: Number(e.target.value) || 40 })
                      }
                      className="min-w-0 flex-1 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-mono text-[11.5px] disabled:opacity-45"
                    />
                  </div>
                </div>
              </div>
              <div className="min-w-0">
                <label className="mb-1 flex flex-wrap items-center justify-between gap-1 text-[11.5px] text-[var(--text-secondary)]">
                  <span>Orde</span>
                  <ProvNumber id="eeg.filter.order" kind="Parameter" compact>
                    {filterConfig.order}
                  </ProvNumber>
                </label>
                <input
                  type="range"
                  min={filterConfig.architecture === 'IIR' ? 1 : 8}
                  max={filterConfig.architecture === 'IIR' ? 8 : 128}
                  step={filterConfig.architecture === 'IIR' ? 1 : 4}
                  value={filterConfig.order}
                  onChange={(e) =>
                    onUpdateFilterConfig({ order: Math.max(1, Number(e.target.value) || 4) })
                  }
                  className="sonora-slider mt-2 w-full"
                />
                <input
                  type="number"
                  min={1}
                  max={128}
                  value={filterConfig.order}
                  onChange={(e) =>
                    onUpdateFilterConfig({ order: Math.max(1, Number(e.target.value) || 4) })
                  }
                  className="mt-2 w-full rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1 font-mono text-[12px]"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. VISUALIZATIONS + CREAM LEGEND CARD */}
      {dataset && focusData && (
        <section className="space-y-4">
          <div className="sonora-card-cream flex flex-wrap items-center gap-4 px-5 py-3 text-[13px]" data-prov-ignore="true">
            <span className="font-bold text-[var(--heading)]">Legenda Pita &amp; Sinyal EEG:</span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: lineRaw }} />
              Mentah (Raw)
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: lineFilt }} />
              Terfilter
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: plotColors.delta }} />
              Delta
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: plotColors.theta }} />
              Theta
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: plotColors.alpha }} />
              Alpha
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: plotColors.beta }} />
              Beta
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: plotColors.gamma }} />
              Gamma
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Waveform Raw vs Filtered or Multi-Channel Stacked */}
            <div className="sonora-card sonora-accent-warm p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[16.5px] text-[var(--heading)]">
                  <span data-prov-ignore="true">Gambar 1. </span>
                  {waveformViewMode === 'focus' ? (
                    <>
                      Gelombang EEG Kanal <span data-prov-ignore="true">{activeFocus}</span> (Mentah vs. Terfilter)
                    </>
                  ) : (
                    <>
                      Gelombang Multi-Kanal Terfilter (
                      <ProvNumber id="eeg.dataset.channels" kind={eegDataKind} compact>
                        {activeChannels.length} kanal
                      </ProvNumber>
                      )
                    </>
                  )}
                </h3>
                <div className="flex items-center gap-1 rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setWaveformViewMode('focus')}
                    className={`rounded-full px-2.5 py-0.5 transition-colors ${
                      waveformViewMode === 'focus'
                        ? 'bg-[var(--accent-text)] text-white'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Kanal Fokus
                  </button>
                  <button
                    type="button"
                    onClick={() => setWaveformViewMode('multichannel')}
                    className={`rounded-full px-2.5 py-0.5 transition-colors ${
                      waveformViewMode === 'multichannel'
                        ? 'bg-[var(--accent-text)] text-white'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Multi-Kanal
                  </button>
                </div>
              </div>
              <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
                Amplitudo terukur (µV) sepanjang jendela waktu{' '}
                <ProvNumber id="eeg.window.range" kind="Parameter" compact>
                  {startSec.toFixed(1)}–{endSec.toFixed(1)} s
                </ProvNumber>
                .
              </p>
              {waveformViewMode === 'focus' ? (
                <PlotlyChart
                  isDark={isDark}
                  height={240}
                  data={[
                    {
                      x: focusData.timeSec,
                      y: Array.from(focusData.raw),
                      type: 'scatter',
                      mode: 'lines',
                      name: `Raw ${activeFocus}`,
                      line: { color: lineRaw, width: 1.2 },
                    },
                    ...(focusData.filtered
                      ? [
                          {
                            x: focusData.timeSec,
                            y: Array.from(focusData.filtered),
                            type: 'scatter' as const,
                            mode: 'lines' as const,
                            name: `Filtered ${activeFocus}`,
                            line: { color: lineFilt, width: 1.6 },
                          },
                        ]
                      : []),
                  ]}
                  layout={{
                    xaxis: { title: { text: 'Waktu (detik)' } },
                    yaxis: { title: { text: 'Amplitudo (µV)' } },
                  }}
                />
              ) : (
                <PlotlyChart
                  isDark={isDark}
                  height={240}
                  data={stackedTraces.map((tr, i) => {
                    const palette = [
                      plotColors.filt,
                      plotColors.delta,
                      plotColors.theta,
                      plotColors.alpha,
                      plotColors.beta,
                      plotColors.gamma,
                    ];
                    return {
                      x: tr.timeSec,
                      y: tr.y,
                      type: 'scatter' as const,
                      mode: 'lines' as const,
                      name: tr.ch,
                      line: { color: palette[i % palette.length], width: 1.4 },
                    };
                  })}
                  layout={{
                    xaxis: { title: { text: 'Waktu (detik)' } },
                    yaxis: { title: { text: 'Amplitudo Bertumpuk (µV)' } },
                  }}
                />
              )}
            </div>

            {/* FFT & Welch PSD */}
            <div className="sonora-card sonora-accent-ocean p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="min-w-0 flex-1 text-[16px] sm:text-[16.5px] text-[var(--heading)]">
                  <span data-prov-ignore="true">Gambar 2. </span>
                  {processedFocus ? 'Power Spectral Density (Welch PSD) · ' : 'Spektrum FFT · '}
                  <span data-prov-ignore="true">{activeFocus}</span>
                </h3>
                <div className="inline-flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-prov-ignore="true"
                    onClick={() => setShowFullFreq((v) => !v)}
                    className="rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--heading)] hover:border-[var(--accent)]"
                  >
                    {showFullFreq ? 'Fokus 0–60 Hz' : `Penuh (${nyquist} Hz)`}
                  </button>
                  <ProvNumber id="param.eeg.welch_nperseg" kind="Parameter" compact>
                    n={dataset.samplingRateHz >= 256 ? 512 : 256}
                  </ProvNumber>
                  <ProvNumber id="param.eeg.welch_overlap_ratio" kind="Parameter" compact>
                    50%
                  </ProvNumber>
                </div>
              </div>
              <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
                Pita standar:{' '}
                <ProvNumber id="param.eeg.band_delta_hz" kind="Rujukan" compact>Delta (0,5–4)</ProvNumber>,{' '}
                <ProvNumber id="param.eeg.band_theta_hz" kind="Rujukan" compact>Theta (4–8)</ProvNumber>,{' '}
                <ProvNumber id="param.eeg.band_alpha_hz" kind="Rujukan" compact>Alpha (8–13)</ProvNumber>,{' '}
                <ProvNumber id="param.eeg.band_beta_hz" kind="Rujukan" compact>Beta (13–30)</ProvNumber>, dan{' '}
                <ProvNumber id="param.eeg.band_gamma_hz" kind="Rujukan" compact>Gamma (30–40 Hz)</ProvNumber>.
              </p>
              {processedFocus ? (
                <PlotlyChart
                  isDark={isDark}
                  height={240}
                  data={[
                    {
                      x: processedFocus.psdBefore.frequencies.filter((f) => f <= maxFreqHz),
                      y: processedFocus.psdBefore.psd.slice(
                        0,
                        processedFocus.psdBefore.frequencies.filter((f) => f <= maxFreqHz).length
                      ),
                      type: 'scatter',
                      mode: 'lines',
                      name: 'PSD Sebelum',
                      line: { color: lineRaw, width: 1.4 },
                    },
                    {
                      x: processedFocus.psdAfter.frequencies.filter((f) => f <= maxFreqHz),
                      y: processedFocus.psdAfter.psd.slice(
                        0,
                        processedFocus.psdAfter.frequencies.filter((f) => f <= maxFreqHz).length
                      ),
                      type: 'scatter',
                      mode: 'lines',
                      name: 'PSD Sesudah',
                      line: { color: lineFilt, width: 1.8 },
                    },
                  ]}
                  layout={{
                    xaxis: { title: { text: 'Frekuensi (Hz)' }, range: [0.5, maxFreqHz] },
                    yaxis: { title: { text: 'PSD (µV²/Hz)' } },
                  }}
                />
              ) : (
                fftComparison && (
                  <PlotlyChart
                    isDark={isDark}
                    height={240}
                    data={[
                      {
                        x: fftComparison.rawFft.frequencies.filter((f) => f <= maxFreqHz),
                        y: fftComparison.rawFft.magnitudeLinear.slice(
                          0,
                          fftComparison.rawFft.frequencies.filter((f) => f <= maxFreqHz).length
                        ),
                        type: 'scatter',
                        mode: 'lines',
                        name: 'FFT Mentah',
                        line: { color: lineRaw, width: 1.4 },
                      },
                    ]}
                    layout={{
                      xaxis: { title: { text: 'Frekuensi (Hz)' }, range: [0.5, maxFreqHz] },
                      yaxis: { title: { text: 'Magnitudo (µV)' } },
                    }}
                  />
                )
              )}
            </div>

            {/* Spectrogram */}
            <div className="sonora-card sonora-accent-coral p-5">
              <h3 className="text-[16.5px] text-[var(--heading)]">
                <span data-prov-ignore="true">Gambar 3. </span>
                Spektrogram EEG · <span data-prov-ignore="true">{activeFocus}</span>
              </h3>
              <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
                Evolusi waktu-frekuensi (
                <ProvNumber id="eeg.dataset.nyquist" kind="Dihitung" compact>
                  0–{maxFreqHz} Hz
                </ProvNumber>
                ).
              </p>
              {eegSpec && (
                <PlotlyChart
                  isDark={isDark}
                  height={240}
                  data={[
                    {
                      x: eegSpec.times,
                      y: eegSpec.frequencies,
                      z: eegSpec.zDb,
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
              )}
            </div>

            {/* Frequency Band Table */}
            <div className="sonora-card sonora-accent-warm p-5">
              <h3 className="text-[16.5px] text-[var(--heading)]">
                Analisis Pita Frekuensi EEG · <span data-prov-ignore="true">{activeFocus}</span>
              </h3>
              <p className="mb-3 text-[13px] text-[var(--text-secondary)]">
                Daya pita terukur (µV² dan %) hanya untuk pita di bawah batas Nyquist (
                <ProvNumber id="eeg.dataset.nyquist" kind="Dihitung" compact>
                  {nyquist} Hz
                </ProvNumber>
                ).
              </p>

              {processedFocus ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[540px] border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b-2 border-[var(--border)] text-[var(--text-secondary)]">
                        <th className="py-2 pr-3 font-bold whitespace-nowrap">Pita</th>
                        <th className="px-2 py-2 font-bold whitespace-nowrap">Rentang</th>
                        <th className="px-2 py-2 text-right font-bold whitespace-nowrap">Sebelum (µV²)</th>
                        <th className="px-2 py-2 text-right font-bold whitespace-nowrap">Sesudah (µV²)</th>
                        <th className="py-2 pl-2 text-right font-bold whitespace-nowrap">Relatif (%)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--divider)] font-mono tabular-nums">
                      {processedFocus.bands.map((b) => {
                        const bKey = b.band.toLowerCase();
                        const bandColor =
                          bKey === 'delta'
                            ? plotColors.delta
                            : bKey === 'theta'
                              ? plotColors.theta
                              : bKey === 'alpha'
                                ? plotColors.alpha
                                : bKey === 'beta'
                                  ? plotColors.beta
                                  : plotColors.gamma;
                        return (
                          <tr key={b.band}>
                            <td className="py-2 font-sans font-semibold text-[var(--heading)]">
                              <span className="inline-flex items-center gap-2">
                                <span
                                  className="sonora-legend-swatch"
                                  style={{ backgroundColor: bandColor }}
                                />
                                {b.band}
                              </span>
                            </td>
                            <td className="py-2 text-[var(--text-secondary)]">
                              <ProvNumber id={`param.eeg.band_${bKey}_hz`} kind="Rujukan" compact>
                                {b.rangeHz}
                              </ProvNumber>
                            </td>
                            <td className="py-2 text-right">
                              {b.supported && b.powerBefore !== null ? (
                                <ProvNumber id={`eeg.band.${bKey}.before`} kind={eegCalcKind} compact>
                                  {b.powerBefore.toFixed(2)}
                                </ProvNumber>
                              ) : (
                                <ProvNumber id={`eeg.band.${bKey}.before`} missingReason="Melebihi batas Nyquist">
                                  –
                                </ProvNumber>
                              )}
                            </td>
                            <td className="py-2 text-right font-semibold text-[var(--accent-text)]">
                              {b.supported && b.powerAfter !== null ? (
                                <ProvNumber id={`eeg.band.${bKey}.after`} kind={eegCalcKind} compact>
                                  {b.powerAfter.toFixed(2)}
                                </ProvNumber>
                              ) : (
                                <ProvNumber id={`eeg.band.${bKey}.after`} missingReason="Melebihi batas Nyquist">
                                  –
                                </ProvNumber>
                              )}
                            </td>
                            <td className="py-2 text-right">
                              {b.supported && b.relativeAfterPct !== null ? (
                                <ProvNumber id={`eeg.band.${bKey}.rel_pct`} kind={eegCalcKind} compact>
                                  {b.relativeAfterPct.toFixed(1)}%
                                </ProvNumber>
                              ) : (
                                <ProvNumber id={`eeg.band.${bKey}.rel_pct`} missingReason="Melebihi batas Nyquist">
                                  –
                                </ProvNumber>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="border-t-2 border-[var(--border)] bg-[var(--surface-alt)] font-semibold">
                        <td className="py-2 font-sans text-[var(--heading)]">P_total (5 Pita)</td>
                        <td className="py-2 text-[var(--text-secondary)]">
                          <ProvNumber id="param.eeg.cutoff_high_hz" kind="Rujukan" compact>
                            0.5–40 Hz
                          </ProvNumber>
                        </td>
                        <td className="py-2 text-right">
                          <ProvNumber id="eeg.band.total.before" kind={eegCalcKind} compact>
                            {processedFocus.totalBandPowerBefore.toFixed(2)}
                          </ProvNumber>
                        </td>
                        <td className="py-2 text-right text-[var(--accent-text)]">
                          <ProvNumber id="eeg.band.total.after" kind={eegCalcKind} compact>
                            {processedFocus.totalBandPowerAfter.toFixed(2)}
                          </ProvNumber>
                        </td>
                        <td className="py-2 text-right">
                          <ProvNumber id="eeg.band.total.after" kind={eegCalcKind} compact>
                            100.0%
                          </ProvNumber>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex h-[180px] items-center justify-center rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface-alt)] px-4 text-center text-[13.5px] text-[var(--text-secondary)] sm:h-[200px]">
                  Klik &ldquo;Jalankan Analisis EEG&rdquo; untuk menghitung daya pita Delta–Gamma.
                </div>
              )}
            </div>
          </div>

          {eegOutput && eegOutput.evaluationRows.length > 0 && (
            <div className="sonora-card sonora-accent-ocean p-5">
              <h3 className="text-[16.5px] text-[var(--heading)]">
                Ringkasan Evaluasi Kanal Terfilter (
                <ProvNumber id="eeg.dataset.channels" kind={eegDataKind} compact>
                  {eegOutput.evaluationRows.length} kanal aktif
                </ProvNumber>
                )
              </h3>
              <p className="mb-3 text-[13px] text-[var(--text-secondary)]">
                Perubahan daya total dan pita Alpha setelah penerapan filter digital offline pada setiap kanal yang dipilih.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] border-collapse text-left text-[13px]" data-prov-ignore="true">
                  <thead>
                    <tr className="border-b-2 border-[var(--border)] text-[var(--text-secondary)]">
                      <th className="py-2 pr-3 font-bold">Kanal</th>
                      <th className="px-2 py-2 font-bold">Filter Aktif</th>
                      <th className="px-2 py-2 text-right font-bold">Daya Sebelum (µV²)</th>
                      <th className="px-2 py-2 text-right font-bold">Daya Sesudah (µV²)</th>
                      <th className="px-2 py-2 text-right font-bold">Perubahan Total (%)</th>
                      <th className="py-2 pl-2 text-right font-bold">Waktu Proses (ms)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--divider)] font-mono tabular-nums">
                    {eegOutput.evaluationRows.map((row) => (
                      <tr
                        key={row.id}
                        className={row.channel === activeFocus ? 'bg-[var(--surface-alt)] font-semibold' : ''}
                      >
                        <td className="py-2 pr-3 font-sans font-bold text-[var(--heading)]">{row.channel}</td>
                        <td className="px-2 py-2 font-sans text-[12px] text-[var(--text-secondary)]">
                          {row.filterSummary}
                        </td>
                        <td className="px-2 py-2 text-right">{row.powerBeforeUv2.toFixed(2)}</td>
                        <td className="px-2 py-2 text-right text-[var(--accent-text)]">
                          {row.powerAfterUv2.toFixed(2)}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {row.powerChangePct >= 0 ? '+' : ''}
                          {row.powerChangePct.toFixed(1)}%
                        </td>
                        <td className="py-2 pl-2 text-right">{row.processingTimeMs.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
