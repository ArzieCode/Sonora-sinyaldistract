import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Play, Upload } from 'lucide-react';
import { PlotlyChart } from '../components/charts/PlotlyChart';
import {
  buildSyntheticEegCalibrationDataset,
  EegDataset,
  EegProcessingOutput,
} from '../dsp/eegOffline';
import { computeMagnitudeSpectrum, computeStftSpectrogram } from '../dsp/fft';
import {
  analyzeEegDataset,
  buildDatasetFromCsvMapping,
  uploadEegFile,
} from '../services/eegService';
import { CsvParsePreview, FilterConfig } from '../types/sonora';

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

  // Analysis window & channel selection
  const [selectedChannels, setSelectedChannels] = useState<string[]>(
    dataset ? dataset.channelNames.slice(0, 4) : []
  );
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(dataset ? Math.min(8, dataset.durationSec) : 8);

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

  const handleRunAnalysis = async () => {
    if (!dataset) return;
    const out = await analyzeEegDataset(dataset, activeChannels, startSec, endSec, filterConfig);
    onProcessedOutput(out);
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
    const maxHz = Math.min(60, dataset.samplingRateHz / 2);
    const stopIdx = spec.frequencies.findIndex((f) => f > maxHz);
    const cut = stopIdx === -1 ? spec.frequencies.length : stopIdx;
    return {
      times: spec.times.map((t) => Number((t + startSec).toFixed(2))),
      frequencies: spec.frequencies.slice(0, cut),
      zDb: spec.zDb.slice(0, cut),
    };
  }, [dataset, focusData, startSec]);

  const nyquist = dataset ? Math.floor(dataset.samplingRateHz / 2) : 128;
  const processedFocus = eegOutput?.channelResults[activeFocus] ?? null;

  const lineRaw = isDark ? '#98989F' : '#86868B';
  const lineFilt = isDark ? '#4E8EF7' : '#3478F6';

  return (
    <div className="space-y-6">
      {/* 1. UPLOAD & FORMAT PANEL */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Unggah &amp; Konfigurasi Dataset EEG (Offline)
            </h2>
            <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
              Mendukung unggahan langsung CSV (.csv) dan EDF (.edf) di browser, serta kesiapan antarmuka backend Python (MNE-Python) untuk BDF (.bdf) dan FIF (.fif).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-[12.5px] font-medium text-white hover:opacity-90"
            >
              <Upload className="h-3.5 w-3.5" />
              Pilih Berkas EEG
            </button>
            <button
              type="button"
              onClick={handleLoadDemoCalibration}
              className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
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
          className={`mt-4 rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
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
          <div className="mt-3 rounded-xl border border-[var(--error)]/40 bg-[var(--error)]/10 px-4 py-2.5 text-[12.5px] text-[var(--error)]">
            {errorMsg}
          </div>
        )}

        {backendNotice && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-3 text-[12.5px] text-[var(--text-primary)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" />
            <div>
              <div className="font-semibold">Menunggu Backend Python (MNE-Python)</div>
              <p className="mt-0.5 text-[var(--text-secondary)]">{backendNotice}</p>
            </div>
          </div>
        )}

        {/* CSV Column & Fs Mapper */}
        {csvPreview && (
          <div className="mt-4 space-y-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--surface-subtle)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Konfigurasi Kolom CSV · {csvPreview.filename}
                </h3>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Terdeteksi {csvPreview.rowCount.toLocaleString('id-ID')} baris sampel. Pilih kolom waktu, kolom kanal EEG, dan frekuensi cuplik (Fs).
                </p>
              </div>
              <button
                type="button"
                onClick={handleConfirmCsvMapping}
                className="rounded-xl bg-[var(--accent)] px-4 py-2 text-[12.5px] font-semibold text-white"
              >
                Konfirmasi &amp; Muat Dataset
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Kolom Waktu (Opsional)
                </label>
                <select
                  value={csvTimeCol}
                  onChange={(e) => setCsvTimeCol(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px]"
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
                <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Frekuensi Cuplik Manual (Hz)
                </label>
                <input
                  type="number"
                  min={32}
                  max={4096}
                  value={csvManualFs}
                  onChange={(e) => setCsvManualFs(Number(e.target.value) || 256)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 font-mono text-[13px]"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Kolom Kanal EEG ({csvSelectedCols.length} dipilih)
                </label>
                <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2">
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
                          className={`rounded-lg px-2 py-0.5 font-mono text-[11.5px] ${
                            active
                              ? 'bg-[var(--accent)] text-white'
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
              <div className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-2.5 text-[12.5px] text-[var(--text-primary)]">
                <strong>DEMO DATA (Sinyal Kalibrasi Non-Fisiologis):</strong> Sinyal ini adalah gelombang uji sintetis (0,25 Hz + 10,5 Hz + 50 Hz) untuk memverifikasi filter digital, bukan rekaman otak manusia nyata.
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4 sm:grid-cols-5">
              <div>
                <div className="text-[11px] text-[var(--text-secondary)]">Nama Dataset</div>
                <div className="mt-0.5 truncate font-mono text-[12.5px] font-medium">
                  {dataset.name}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--text-secondary)]">Frekuensi Cuplik</div>
                <div className="mt-0.5 font-mono text-[13px] font-semibold">
                  {dataset.samplingRateHz} Hz
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--text-secondary)]">Jumlah Kanal</div>
                <div className="mt-0.5 font-mono text-[13px] font-semibold">
                  {dataset.channelNames.length} kanal
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--text-secondary)]">Durasi</div>
                <div className="mt-0.5 font-mono text-[13px] font-semibold">
                  {dataset.durationSec.toFixed(2)} s
                </div>
              </div>
              <div>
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
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
            <div>
              <h2 className="text-[15.5px] font-semibold text-[var(--text-primary)]">
                Pemilihan Kanal &amp; Filtering Band-Pass EEG
              </h2>
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                Pilih kanal untuk tampilan multi-kanal serta satu kanal fokus untuk analisis PSD dan pita frekuensi.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunAnalysis}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-[12.5px] font-semibold text-white hover:opacity-90"
            >
              <Play className="h-3.5 w-3.5" />
              Jalankan Analisis EEG
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <span className="font-medium text-[var(--text-secondary)]">Kanal Aktif</span>
                <div className="flex items-center gap-2">
                  <span className="text-[var(--text-secondary)]">Fokus:</span>
                  <select
                    value={activeFocus}
                    onChange={(e) => onSelectFocusChannel(e.target.value)}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[12px]"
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
                      onClick={() =>
                        setSelectedChannels((prev) =>
                          prev.includes(ch)
                            ? prev.length > 1
                              ? prev.filter((x) => x !== ch)
                              : prev
                            : [...prev, ch]
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 font-mono text-[12px] ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent)]/10 font-semibold text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {ch}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
              <div>
                <label className="mb-1 block text-[11.5px] text-[var(--text-secondary)]">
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
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[12.5px]"
                >
                  <option value="IIR">IIR Butterworth</option>
                  <option value="FIR">FIR Windowed-Sinc</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] text-[var(--text-secondary)]">
                  Jenis Filter
                </label>
                <select
                  value={filterConfig.type}
                  onChange={(e) =>
                    onUpdateFilterConfig({ type: e.target.value as FilterConfig['type'] })
                  }
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[12.5px]"
                >
                  <option value="bandpass">Band-pass</option>
                  <option value="highpass">High-pass</option>
                  <option value="lowpass">Low-pass</option>
                  <option value="bandstop">Notch (50/60 Hz)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] text-[var(--text-secondary)]">
                  Cutoff f₁–f₂ (Hz)
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0.5}
                    max={nyquist - 2}
                    step={0.5}
                    value={filterConfig.cutoffHz}
                    onChange={(e) =>
                      onUpdateFilterConfig({ cutoffHz: Number(e.target.value) || 1 })
                    }
                    className="w-16 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1.5 font-mono text-[12px]"
                  />
                  <input
                    type="number"
                    min={filterConfig.cutoffHz + 1}
                    max={nyquist - 1}
                    step={0.5}
                    value={filterConfig.cutoffHighHz}
                    onChange={(e) =>
                      onUpdateFilterConfig({ cutoffHighHz: Number(e.target.value) || 40 })
                    }
                    className="w-16 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1.5 font-mono text-[12px]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11.5px] text-[var(--text-secondary)]">
                  Orde ({filterConfig.order})
                </label>
                <input
                  type="number"
                  min={1}
                  max={128}
                  value={filterConfig.order}
                  onChange={(e) =>
                    onUpdateFilterConfig({ order: Math.max(1, Number(e.target.value) || 4) })
                  }
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 font-mono text-[12.5px]"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. VISUALIZATIONS */}
      {dataset && focusData && (
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {/* Waveform Raw vs Filtered */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
              Gelombang EEG Kanal {activeFocus} (Mentah vs. Terfilter)
            </h3>
            <p className="mb-2 text-[12px] text-[var(--text-secondary)]">
              Amplitudo terukur (µV) sepanjang jendela waktu {startSec.toFixed(1)}–{endSec.toFixed(1)} s.
            </p>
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
                  line: { color: lineRaw, width: 1.1 },
                },
                ...(focusData.filtered
                  ? [
                      {
                        x: focusData.timeSec,
                        y: Array.from(focusData.filtered),
                        type: 'scatter' as const,
                        mode: 'lines' as const,
                        name: `Filtered ${activeFocus}`,
                        line: { color: lineFilt, width: 1.5 },
                      },
                    ]
                  : []),
              ]}
              layout={{
                xaxis: { title: { text: 'Waktu (detik)' } },
                yaxis: { title: { text: 'Amplitudo (µV)' } },
              }}
            />
          </div>

          {/* FFT & Welch PSD */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
              {processedFocus
                ? `Power Spectral Density (Welch PSD) · ${activeFocus}`
                : `Spektrum FFT · ${activeFocus}`}
            </h3>
            <p className="mb-2 text-[12px] text-[var(--text-secondary)]">
              Menampilkan pita Delta (0,5–4), Theta (4–8), Alpha (8–13), Beta (13–30), dan Gamma (30–45 Hz).
            </p>
            {processedFocus ? (
              <PlotlyChart
                isDark={isDark}
                height={240}
                data={[
                  {
                    x: processedFocus.psdBefore.frequencies.filter((f) => f <= Math.min(60, nyquist)),
                    y: processedFocus.psdBefore.psd.slice(
                      0,
                      processedFocus.psdBefore.frequencies.filter((f) => f <= Math.min(60, nyquist))
                        .length
                    ),
                    type: 'scatter',
                    mode: 'lines',
                    name: 'PSD Sebelum',
                    line: { color: lineRaw, width: 1.3 },
                  },
                  {
                    x: processedFocus.psdAfter.frequencies.filter((f) => f <= Math.min(60, nyquist)),
                    y: processedFocus.psdAfter.psd.slice(
                      0,
                      processedFocus.psdAfter.frequencies.filter((f) => f <= Math.min(60, nyquist))
                        .length
                    ),
                    type: 'scatter',
                    mode: 'lines',
                    name: 'PSD Sesudah',
                    line: { color: lineFilt, width: 1.6 },
                  },
                ]}
                layout={{
                  xaxis: { title: { text: 'Frekuensi (Hz)' }, range: [0.5, Math.min(60, nyquist)] },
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
                      x: fftComparison.rawFft.frequencies.filter((f) => f <= Math.min(60, nyquist)),
                      y: fftComparison.rawFft.magnitudeLinear.slice(
                        0,
                        fftComparison.rawFft.frequencies.filter((f) => f <= Math.min(60, nyquist))
                          .length
                      ),
                      type: 'scatter',
                      mode: 'lines',
                      name: 'FFT Mentah',
                      line: { color: lineRaw, width: 1.3 },
                    },
                  ]}
                  layout={{
                    xaxis: { title: { text: 'Frekuensi (Hz)' }, range: [0.5, Math.min(60, nyquist)] },
                    yaxis: { title: { text: 'Magnitudo (µV)' } },
                  }}
                />
              )
            )}
          </div>

          {/* Spectrogram */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
              Spektrogram EEG · {activeFocus}
            </h3>
            <p className="mb-2 text-[12px] text-[var(--text-secondary)]">
              Evolusi waktu-frekuensi (0–{Math.min(60, nyquist)} Hz).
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
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
              Analisis Pita Frekuensi EEG · {activeFocus}
            </h3>
            <p className="mb-3 text-[12px] text-[var(--text-secondary)]">
              Daya pita terukur (µV² dan %) hanya untuk pita di bawah batas Nyquist ({nyquist} Hz).
            </p>

            {processedFocus ? (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[var(--text-secondary)]">
                      <th className="py-2 font-medium">Pita</th>
                      <th className="py-2 font-medium">Rentang</th>
                      <th className="py-2 text-right font-medium">Sebelum (µV²)</th>
                      <th className="py-2 text-right font-medium">Sesudah (µV²)</th>
                      <th className="py-2 text-right font-medium">Relatif (%)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] font-mono tabular-nums">
                    {processedFocus.bands.map((b) => (
                      <tr key={b.band}>
                        <td className="py-2 font-sans font-medium text-[var(--text-primary)]">
                          {b.band}
                        </td>
                        <td className="py-2 text-[var(--text-secondary)]">{b.rangeHz}</td>
                        <td className="py-2 text-right">
                          {b.supported && b.powerBefore !== null ? b.powerBefore.toFixed(2) : 'Melebihi Nyquist'}
                        </td>
                        <td className="py-2 text-right font-semibold text-[var(--accent)]">
                          {b.supported && b.powerAfter !== null ? b.powerAfter.toFixed(2) : 'Melebihi Nyquist'}
                        </td>
                        <td className="py-2 text-right">
                          {b.supported && b.relativeAfterPct !== null
                            ? `${b.relativeAfterPct.toFixed(1)}%`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="flex h-[200px] items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-subtle)] text-[12.5px] text-[var(--text-secondary)]">
                Klik &ldquo;Jalankan Analisis EEG&rdquo; untuk menghitung daya pita Delta–Gamma.
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
