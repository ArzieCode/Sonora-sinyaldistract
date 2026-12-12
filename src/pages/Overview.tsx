import React from 'react';
import { ArrowRight, AudioWaveform, Brain, GitCompareArrows } from 'lucide-react';
import { ProvNumber } from '../components/provenance/ProvNumber';
import { MethodComparisonResult } from '../dsp/blockProcessor';
import { EegDataset } from '../dsp/eegOffline';
import { AppMode, AudioSignalData, NavPageId } from '../types/sonora';

interface OverviewProps {
  noisyAudio: AudioSignalData | null;
  eegDataset: EegDataset | null;
  audioResults: MethodComparisonResult[];
  appMode: AppMode;
  isLiveMicSource: boolean;
  onNavigate: (page: NavPageId) => void;
}

export const Overview: React.FC<OverviewProps> = ({
  noisyAudio,
  eegDataset,
  audioResults,
  appMode,
  isLiveMicSource,
  onNavigate,
}) => {
  const audioFlow = [
    'Audio Input',
    'Preprocessing',
    'Digital Filtering',
    'Spectral Analysis',
    'Evaluation',
  ];

  const eegFlow = [
    'EEG Dataset',
    'Loading',
    'Preprocessing',
    'Frequency Analysis',
    'Visualization',
  ];

  return (
    <div className="space-y-6">
      {/* Welcome & Project Identity */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-[12px] font-medium text-[var(--accent)]">
            Laboratorium Pengolahan Sinyal Digital
          </div>
          {noisyAudio?.isDemoData && (
            <span className="text-[11.5px] font-semibold text-[var(--warning)]">
              DEMO DATA AKTIF · Sinyal audio contoh sintetis dimuat
            </span>
          )}
        </div>

        <h2 className="mt-2 max-w-4xl text-[22px] font-semibold leading-snug tracking-tight text-[var(--text-primary)]">
          Perancangan Sistem Reduksi Noise Audio Real-Time Berbasis Filter Digital dan Analisis Spektral
        </h2>

        <p className="mt-2.5 max-w-4xl text-[14px] leading-relaxed text-[var(--text-secondary)]">
          SONORA adalah lingkungan eksperimen ilmiah untuk merancang, menguji, dan mengevaluasi sistem reduksi noise audio menggunakan Filter FIR, Filter IIR Butterworth, dan Spectral Subtraction—didukung oleh analisis Fourier, spektrogram waktu-frekuensi, analisis sinyal EEG offline, serta eksplorasi hubungan temporal Audio–EEG.
        </p>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[var(--border)] pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="text-[11.5px] text-[var(--text-secondary)]">Status Input Audio</div>
            <div className="mt-0.5 font-mono text-[13px] font-medium text-[var(--text-primary)]">
              {noisyAudio ? (
                <span className="inline-flex flex-wrap items-center gap-1">
                  <span data-prov-ignore="true">{noisyAudio.name}</span>
                  <span>(</span>
                  <ProvNumber
                    id="audio.input.sample_rate"
                    kind={noisyAudio.isDemoData ? 'DEMO' : 'Terukur'}
                    compact
                  >
                    {noisyAudio.sampleRate.toLocaleString('id-ID')} Hz
                  </ProvNumber>
                  <span>)</span>
                </span>
              ) : (
                <ProvNumber id="audio.input.sample_rate" missingReason="Belum ada berkas audio">
                  –
                </ProvNumber>
              )}
            </div>
            <div className="text-[11.5px] text-[var(--text-secondary)]">
              {isLiveMicSource
                ? 'Sumber: Mikrofon Laptop'
                : noisyAudio?.isDemoData
                  ? 'Sumber: DEMO DATA'
                  : noisyAudio
                    ? 'Sumber: Berkas Lokal'
                    : 'Siap unggah atau rekam mikrofon'}
            </div>
          </div>

          <div>
            <div className="text-[11.5px] text-[var(--text-secondary)]">Status Dataset EEG</div>
            <div className="mt-0.5 font-mono text-[13px] font-medium text-[var(--text-primary)]">
              {eegDataset ? (
                <span className="inline-flex flex-wrap items-center gap-1">
                  <span data-prov-ignore="true">{eegDataset.name}</span>
                  <ProvNumber
                    id="eeg.dataset.channels"
                    kind={eegDataset.isSyntheticCalibration ? 'DEMO' : 'Terukur'}
                    compact
                  >
                    {eegDataset.channelNames.length} ch
                  </ProvNumber>
                </span>
              ) : (
                'Belum ada dataset EEG'
              )}
            </div>
            <div className="text-[11.5px] text-[var(--text-secondary)]">
              {eegDataset ? (
                eegDataset.isSyntheticCalibration ? (
                  'DEMO DATA (Kalibrasi Non-Fisiologis)'
                ) : (
                  <span className="inline-flex items-center gap-1">
                    Offline ·{' '}
                    <ProvNumber id="eeg.dataset.fs" kind="Terukur" compact>
                      {eegDataset.samplingRateHz} Hz
                    </ProvNumber>
                  </span>
                )
              ) : (
                'Unggah CSV / EDF pada menu EEG'
              )}
            </div>
          </div>

          <div>
            <div className="text-[11.5px] text-[var(--text-secondary)]">Mode Aktif</div>
            <div className="mt-0.5 text-[13px] font-medium text-[var(--text-primary)]">
              {appMode === 'interpretation' ? 'Mode Interpretasi (Indonesia)' : 'Mode Kode (Python)'}
            </div>
            <div className="text-[11.5px] text-[var(--text-secondary)]">
              {audioResults.length > 0 ? (
                <span className="inline-flex items-center gap-1">
                  <ProvNumber id="eval.methods.count" kind="Dihitung" compact>
                    {audioResults.length}
                  </ProvNumber>{' '}
                  metode audio dievaluasi
                </span>
              ) : (
                'Belum ada eksekusi perbandingan'
              )}
            </div>
          </div>

          <div>
            <div className="text-[11.5px] text-[var(--text-secondary)]">Modul Tersedia</div>
            <div className="mt-0.5 text-[13px] font-medium text-[var(--text-primary)]">
              Audio, EEG, Relasi, Lab, Evaluasi
            </div>
            <div className="text-[11.5px] text-[var(--text-secondary)]">
              Kalkulasi DSP berjalan nyata di browser
            </div>
          </div>
        </div>
      </section>

      {/* Three Main Research Modules */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('audio')}
          className="group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-left transition-colors hover:border-[var(--accent)]"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)]/10 text-[var(--accent)]">
                <AudioWaveform className="h-4 w-4" />
              </div>
              <span className="text-[11.5px] font-medium text-[var(--accent)]">Kontribusi Utama</span>
            </div>
            <h3 className="mt-4 text-[16px] font-semibold text-[var(--text-primary)]">
              1. Pemrosesan Audio
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Reduksi noise audio menggunakan Filter FIR, IIR Butterworth, dan Spectral Subtraction lengkap dengan spektrogram STFT, respons frekuensi, serta perbandingan audio asli vs terfilter.
            </p>
          </div>
          <div className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--accent)]">
            Buka Live Audio Processing <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('eeg')}
          className="group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-left transition-colors hover:border-[var(--accent)]"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)]/10 text-[var(--accent)]">
                <Brain className="h-4 w-4" />
              </div>
              <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">Modul Sekunder</span>
            </div>
            <h3 className="mt-4 text-[16px] font-semibold text-[var(--text-primary)]">
              2. Analisis Sinyal EEG
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Pemuatan dataset EEG CSV/EDF, pemetaan kolom &amp; frekuensi cuplik, filtering band-pass offline, Welch PSD, spektrogram, dan analisis daya pita Delta hingga Gamma.
            </p>
          </div>
          <div className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--accent)]">
            Buka EEG Analysis <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('relationship')}
          className="group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-left transition-colors hover:border-[var(--accent)]"
        >
          <div>
            <div className="flex items-center justify-between">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)]/10 text-[var(--accent)]">
                <GitCompareArrows className="h-4 w-4" />
              </div>
              <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">Eksplorasi</span>
            </div>
            <h3 className="mt-4 text-[16px] font-semibold text-[var(--text-primary)]">
              3. Relasi Audio–EEG
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Ekstraksi envelope amplitudo audio, penyelarasan temporal, korelasi silang, koherensi spektral, Temporal Response Function (TRF), serta uji permutasi dengan batasan ilmiah ketat.
            </p>
          </div>
          <div className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--accent)]">
            Buka Audio–EEG Relationship <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </div>
        </button>
      </section>

      {/* Workflow Visualizations */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Alur Kerja Pemrosesan Audio (Pipeline Primer)
          </h3>
          <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
            Evaluasi reduksi noise berurutan dari akuisisi hingga metrik kuantitatif.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {audioFlow.map((step, idx) => (
              <React.Fragment key={step}>
                <span className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)]">
                  {step}
                </span>
                {idx < audioFlow.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Alur Kerja Analisis EEG (Pipeline Sekunder Offline)
          </h3>
          <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
            Pemrosesan dataset EEG terpisah dari modul audio tanpa klaim kausalitas palsu.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {eegFlow.map((step, idx) => (
              <React.Fragment key={step}>
                <span className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)]">
                  {step}
                </span>
                {idx < eegFlow.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
