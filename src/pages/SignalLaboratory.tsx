import React, { useEffect, useMemo } from 'react';
import { PlotlyChart } from '../components/charts/PlotlyChart';
import { ProvNumber } from '../components/provenance/ProvNumber';
import { useProvenance } from '../context/ProvenanceContext';
import { computeMagnitudeSpectrum, computeStftSpectrogram } from '../dsp/fft';
import { filterAudioChannel } from '../dsp/filters';
import { buildLabProvenance } from '../dsp/provenance';
import { spectralSubtractChannel } from '../dsp/spectralSubtraction';
import { LabTopicId, SignalLabParams } from '../types/sonora';
import { getCssVar } from '../utils/themeVars';

interface SignalLaboratoryProps {
  params: SignalLabParams;
  isDark: boolean;
  onUpdateParams: (patch: Partial<SignalLabParams>) => void;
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
  isDark,
  onUpdateParams,
}) => {
  const { registerRecords } = useProvenance();

  useEffect(() => {
    registerRecords(buildLabProvenance(params));
  }, [params, registerRecords]);

  const sim = useMemo(() => {
    const fs = params.sampleRateHz;
    const durationSec = 1.0;
    const n = Math.floor(fs * durationSec);
    const time = new Array<number>(n);
    const clean = new Float32Array(n);
    const noisy = new Float32Array(n);
    const quantized = new Float32Array(n);

    // Deterministic LCG PRNG for reproducible simulation noise
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296 - 0.5;
    };

    const qLevels = Math.pow(2, params.quantizationBits) - 1;
    const maxRange = Math.max(1.2, params.amplitude * 1.6);

    for (let i = 0; i < n; i++) {
      const t = i / fs;
      time[i] = Number(t.toFixed(4));
      const s1 = params.amplitude * Math.sin(2 * Math.PI * params.freq1Hz * t + params.phaseRad);
      const s2 =
        params.topic === 'sinusoidal' || params.topic === 'fourier' || params.topic === 'filtering'
          ? 0.45 * params.amplitude * Math.sin(2 * Math.PI * params.freq2Hz * t)
          : 0;
      const val = s1 + s2;
      clean[i] = val;

      // Uniform quantization
      const norm = Math.max(0, Math.min(1, (val + maxRange) / (2 * maxRange)));
      quantized[i] = (Math.round(norm * qLevels) / qLevels) * 2 * maxRange - maxRange;

      // Additive noise
      noisy[i] = val + nextRand() * 2 * params.noiseStd;
    }

    let processed: Float32Array = quantized;
    if (params.topic === 'filtering') {
      processed = filterAudioChannel(noisy, {
        architecture: params.filterArchitecture,
        type: params.filterType,
        cutoffHz: Math.min(params.cutoffHz, fs * 0.45),
        cutoffHighHz: Math.min(params.cutoffHighHz, fs * 0.48),
        order: params.filterOrder,
        sampleRate: fs,
        windowType: 'hamming',
        zeroPhase: true,
      });
    } else if (params.topic === 'spectral-subtraction') {
      processed = spectralSubtractChannel(noisy, fs, {
        frameSize: 256,
        overlapRatio: 0.5,
        subtractionFactor: params.subtractionAlpha,
        noiseSource: 'minimum-percentile',
        noiseSegmentSec: 0.25,
      });
    }

    const activeVec =
      params.topic === 'sampling'
        ? quantized
        : params.topic === 'filtering' || params.topic === 'spectral-subtraction'
          ? processed
          : noisy;

    const fftRaw = computeMagnitudeSpectrum(
      params.topic === 'sampling' ? clean : noisy,
      fs,
      1024,
      'hann'
    );
    const fftActive = computeMagnitudeSpectrum(activeVec, fs, 1024, 'hann');
    const stft = computeStftSpectrogram(activeVec, fs, 256, 'hann', 90);

    return { time, clean, noisy, processed, activeVec, fftRaw, fftActive, stft };
  }, [params]);

  const nyquist = params.sampleRateHz / 2;
  const isAliasing = params.freq1Hz >= nyquist || params.freq2Hz >= nyquist;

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

  return (
    <div className="space-y-6">
      {/* Permanent DEMO / Simulation Banner */}
      <div
        role="status"
        className="sonora-demo-banner flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13.5px] font-bold"
      >
        <span>SIMULASI EDUKASIONAL · Sinyal di laboratorium ini dibangkitkan secara sintetis untuk pembelajaran DSP</span>
        <span className="font-mono text-[12px] uppercase tracking-wider opacity-95">DEMO DATA</span>
      </div>

      {/* Topic Bar & Simulation Disclaimer */}
      <section className="sonora-card sonora-accent-ocean p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b sonora-divider pb-4">
          <div>
            <h2 className="text-[20px] text-[var(--heading)]">
              Laboratorium Sinyal Interaktif (Simulasi Edukasional)
            </h2>
            <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">
              Seluruh sinyal yang dibangkitkan di sini adalah <strong>sinyal simulasi matematis</strong> untuk pembelajaran DSP, bukan rekaman EEG fisiologis nyata.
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

        {/* Instant Sliders */}
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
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

          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
              <span className="text-[var(--text-secondary)]">Resolusi Kuantisasi</span>
              <ProvNumber id="lab.param.bits" kind="DEMO" compact className="font-mono font-semibold">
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
              <span className="text-[var(--text-secondary)]">Level Noise (σ)</span>
              <ProvNumber id="lab.param.noise" kind="DEMO" compact className="font-mono font-semibold">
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

          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
              <span className="text-[var(--text-secondary)]">Cutoff Filter</span>
              <ProvNumber id="lab.param.cutoff" kind="Parameter" compact className="font-mono font-semibold">
                {params.cutoffHz} Hz
              </ProvNumber>
            </div>
            <input
              type="range"
              min={20}
              max={Math.max(40, Math.floor(nyquist * 0.85))}
              step={10}
              value={params.cutoffHz}
              onChange={(e) => onUpdateParams({ cutoffHz: Number(e.target.value) })}
              className="sonora-slider mt-2 w-full"
            />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
              <span className="text-[var(--text-secondary)]">Filter &amp; Orde</span>
              <ProvNumber id="lab.param.order" kind="Parameter" compact className="font-mono font-semibold">
                {params.filterArchitecture} · Ord {params.filterOrder}
              </ProvNumber>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <select
                data-prov-ignore="true"
                value={params.filterArchitecture}
                onChange={(e) =>
                  onUpdateParams({
                    filterArchitecture: e.target.value as 'FIR' | 'IIR',
                    filterOrder: e.target.value === 'FIR' ? 32 : 4,
                  })
                }
                className="sonora-select shrink-0 px-3 py-1 text-[12px]"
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
                className="sonora-slider min-w-0 flex-1"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Immediate Live Visualizations + Cream Legend Card */}
      <section className="space-y-4">
        <div className="sonora-card-cream flex flex-wrap items-center gap-4 px-5 py-3 text-[13px]" data-prov-ignore="true">
          <span className="font-bold text-[var(--heading)]">Legenda Kurva Simulasi:</span>
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <span className="sonora-legend-swatch" style={{ backgroundColor: lineAlt }} />
            Sinyal Ideal
          </span>
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <span className="sonora-legend-swatch" style={{ backgroundColor: lineMuted }} />
            Sinyal + Noise / Sebelum Proses
          </span>
          <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <span className="sonora-legend-swatch" style={{ backgroundColor: linePrimary }} />
            Hasil Simulasi Aktif
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <div className="sonora-card sonora-accent-coral p-5">
            <h3 className="text-[16.5px] text-[var(--heading)]">
              <span data-prov-ignore="true">Gambar 1. </span>
              Domain Waktu (
              <ProvNumber id="lab.param.fs" kind="DEMO" compact>
                0–0.25 detik
              </ProvNumber>{' '}
              pertama)
            </h3>
            <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
              Perbandingan gelombang ideal, sinyal bising, dan hasil pemrosesan simulasi secara langsung.
            </p>
            <PlotlyChart
              isDark={isDark}
              height={235}
              data={[
                {
                  x: sim.time.slice(0, Math.floor(params.sampleRateHz * 0.25)),
                  y: Array.from(sim.clean.slice(0, Math.floor(params.sampleRateHz * 0.25))),
                  type: 'scatter',
                  mode: 'lines',
                  name: 'Sinyal Ideal',
                  line: { color: lineAlt, width: 1.3, dash: 'dot' },
                },
                {
                  x: sim.time.slice(0, Math.floor(params.sampleRateHz * 0.25)),
                  y: Array.from(sim.noisy.slice(0, Math.floor(params.sampleRateHz * 0.25))),
                  type: 'scatter',
                  mode: 'lines',
                  name: 'Sinyal + Noise',
                  line: { color: lineMuted, width: 1.2 },
                },
                {
                  x: sim.time.slice(0, Math.floor(params.sampleRateHz * 0.25)),
                  y: Array.from(sim.activeVec.slice(0, Math.floor(params.sampleRateHz * 0.25))),
                  type: 'scatter',
                  mode: 'lines',
                  name: 'Hasil Simulasi Aktif',
                  line: { color: linePrimary, width: 1.8 },
                },
              ]}
              layout={{
                xaxis: { title: { text: 'Waktu (detik)' } },
                yaxis: { title: { text: 'Amplitudo' } },
              }}
            />
          </div>

          <div className="sonora-card sonora-accent-warm p-5">
            <h3 className="text-[16.5px] text-[var(--heading)]">
              <span data-prov-ignore="true">Gambar 2. </span>
              Spektrum Magnitudo FFT (
              <ProvNumber id="lab.metric.nyquist" kind="Dihitung" compact>
                0–{nyquist} Hz
              </ProvNumber>
              )
            </h3>
            <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
              Distribusi magnitudo frekuensi satu sisi sebelum dan sesudah kuantisasi atau filtering digital.
            </p>
            <PlotlyChart
              isDark={isDark}
              height={235}
              data={[
                {
                  x: sim.fftRaw.frequencies,
                  y: sim.fftRaw.magnitudeLinear,
                  type: 'scatter',
                  mode: 'lines',
                  name: 'Sebelum Proses',
                  line: { color: lineMuted, width: 1.3 },
                },
                {
                  x: sim.fftActive.frequencies,
                  y: sim.fftActive.magnitudeLinear,
                  type: 'scatter',
                  mode: 'lines',
                  name: 'Sesudah Proses',
                  line: { color: linePrimary, width: 1.8 },
                },
              ]}
              layout={{
                xaxis: { title: { text: 'Frekuensi (Hz)' } },
                yaxis: { title: { text: 'Magnitudo Linear' } },
              }}
            />
          </div>

          <div className="sonora-card sonora-accent-ocean p-5 xl:col-span-2">
            <h3 className="text-[16.5px] text-[var(--heading)]">
              <span data-prov-ignore="true">Gambar 3. </span>
              Spektrogram STFT Sinyal Simulasi
            </h3>
            <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
              Peta energi waktu-frekuensi (dB) untuk mengamati kestabilan spektral komponen f₁ dan f₂ sepanjang simulasi.
            </p>
            <PlotlyChart
              isDark={isDark}
              height={220}
              data={[
                {
                  x: sim.stft.times,
                  y: sim.stft.frequencies,
                  z: sim.stft.zDb,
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
