import React, { useRef } from 'react';
import { ArrowRight, AudioWaveform, Brain, GitCompareArrows, Upload } from 'lucide-react';
import { ProvNumber } from '../components/provenance/ProvNumber';
import { MethodComparisonResult } from '../dsp/blockProcessor';
import { EegDataset } from '../dsp/eegOffline';
import { uploadEegFile } from '../services/eegService';
import { AppMode, AudioSignalData, NavPageId, RelationshipAnalysisResult } from '../types/sonora';

interface OverviewProps {
  noisyAudio: AudioSignalData | null;
  eegDataset: EegDataset | null;
  audioResults: MethodComparisonResult[];
  relationshipResult: RelationshipAnalysisResult | null;
  appMode: AppMode;
  isLiveMicSource: boolean;
  onUploadNoisy: (file: File) => void;
  onLoadDemoAudio: () => void;
  onLoadEegDataset: (ds: EegDataset) => void;
  onNavigate: (page: NavPageId) => void;
}

export const Overview: React.FC<OverviewProps> = ({
  noisyAudio,
  eegDataset,
  audioResults,
  relationshipResult,
  appMode,
  isLiveMicSource,
  onUploadNoisy,
  onLoadDemoAudio,
  onLoadEegDataset,
  onNavigate,
}) => {
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const eegInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleQuickEegUpload = async (file: File) => {
    try {
      const res = await uploadEegFile(file, 256);
      if (res.kind === 'dataset' && res.dataset) {
        onLoadEegDataset(res.dataset);
      } else {
        onNavigate('eeg');
      }
    } catch {
      onNavigate('eeg');
    }
  };

  return (
    <div className="space-y-6">
      {/* Permanent DEMO DATA Banner */}
      {noisyAudio?.isDemoData && (
        <div
          role="status"
          className="sonora-demo-banner flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13.5px] font-bold"
        >
          <span>DATA DEMO AKTIF · Sinyal audio contoh sintetis sedang digunakan untuk pengujian terukur</span>
          <span className="font-mono text-[12px] uppercase tracking-wider opacity-95">DEMO DATA</span>
        </div>
      )}

      {/* Welcome & Project Identity */}
      <section className="sonora-card sonora-accent-ocean p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-[13px] font-bold uppercase tracking-wider text-[var(--accent-text)]">
            Laboratorium Pengolahan Sinyal Digital
          </div>
          {noisyAudio?.isDemoData && (
            <span className="rounded-full bg-[var(--demo-bg)] px-3 py-0.5 text-[11.5px] font-bold text-[var(--demo-text)]">
              DEMO DATA AKTIF
            </span>
          )}
        </div>

        <h2 className="mt-2 max-w-4xl text-[19px] leading-snug text-[var(--heading)] sm:text-[22px] lg:text-[24px]">
          Perancangan Sistem Reduksi Noise Audio Real-Time Berbasis Filter Digital dan Analisis Spektral
        </h2>

        <p className="mt-2.5 max-w-4xl text-[14.5px] leading-relaxed text-[var(--text-secondary)] sm:text-[15px]">
          SONORA adalah lingkungan eksperimen ilmiah untuk merancang, menguji, dan mengevaluasi sistem reduksi noise audio menggunakan Filter FIR, Filter IIR Butterworth, dan Spectral Subtraction—didukung oleh analisis Fourier, spektrogram waktu-frekuensi, analisis sinyal EEG offline, serta eksplorasi hubungan temporal Audio–EEG.
        </p>

        {/* Quick Data Input Bar */}
        <div
          data-prov-ignore="true"
          className="mt-4 flex flex-wrap items-center gap-2.5 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] px-4 py-3"
        >
          <span className="text-[13px] font-bold text-[var(--heading)]">Input Data Cepat:</span>
          <button
            type="button"
            onClick={() => audioInputRef.current?.click()}
            className="sonora-pill-ocean inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px]"
          >
            <Upload className="h-3.5 w-3.5" />
            {noisyAudio ? 'Ganti Audio (.wav/.mp3)' : 'Unggah Audio (.wav/.mp3)'}
          </button>
          <input
            ref={audioInputRef}
            type="file"
            accept=".wav,.mp3,.flac,audio/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUploadNoisy(f);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => eegInputRef.current?.click()}
            className="sonora-pill-coral inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12.5px]"
          >
            <Upload className="h-3.5 w-3.5" />
            {eegDataset ? 'Ganti Dataset EEG (.edf/.csv)' : 'Unggah Dataset EEG (.edf/.csv)'}
          </button>
          <input
            ref={eegInputRef}
            type="file"
            accept=".csv,.txt,.edf,.json,.bdf,.fif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleQuickEegUpload(f);
              e.target.value = '';
            }}
          />

          {!noisyAudio && (
            <button
              type="button"
              onClick={onLoadDemoAudio}
              className="rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-[12.5px] font-bold text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
            >
              Muat Contoh Demo Audio
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 border-t sonora-divider pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-3.5">
            <div className="text-[12px] font-bold text-[var(--text-secondary)]">Status Input Audio</div>
            <div className="mt-1.5 font-mono text-[14px] font-semibold text-[var(--heading)]">
              {noisyAudio ? (
                <div className="space-y-1">
                  <ProvNumber
                    id="audio.input.sample_rate"
                    kind={noisyAudio.isDemoData ? 'DEMO' : 'Terukur'}
                    compact
                  >
                    <span className="sonora-big-num sonora-num-underline-ocean text-[17px]">
                      {noisyAudio.sampleRate.toLocaleString('id-ID')} Hz
                    </span>
                  </ProvNumber>
                  <div
                    className="truncate font-mono text-[12px] font-medium text-[var(--text-primary)]"
                    title={noisyAudio.name}
                    data-prov-ignore="true"
                  >
                    {noisyAudio.name}
                  </div>
                </div>
              ) : (
                <ProvNumber id="audio.input.sample_rate" missingReason="Belum ada berkas audio">
                  –
                </ProvNumber>
              )}
            </div>
            <div className="mt-1.5 text-[12px] text-[var(--text-secondary)]">
              {isLiveMicSource
                ? 'Sumber: Mikrofon Laptop'
                : noisyAudio?.isDemoData
                  ? 'Sumber: DEMO DATA'
                  : noisyAudio
                    ? 'Sumber: Berkas Lokal'
                    : 'Siap unggah atau rekam mikrofon'}
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-3.5">
            <div className="text-[12px] font-bold text-[var(--text-secondary)]">Status Dataset EEG</div>
            <div className="mt-1.5 font-mono text-[14px] font-semibold text-[var(--heading)]">
              {eegDataset ? (
                <div className="space-y-1">
                  <ProvNumber
                    id="eeg.dataset.channels"
                    kind={eegDataset.isSyntheticCalibration ? 'DEMO' : 'Terukur'}
                    compact
                  >
                    <span className="sonora-big-num sonora-num-underline-coral text-[17px]">
                      {eegDataset.channelNames.length} ch
                    </span>
                  </ProvNumber>
                  <div
                    className="truncate font-mono text-[12px] font-medium text-[var(--text-primary)]"
                    title={eegDataset.name}
                    data-prov-ignore="true"
                  >
                    {eegDataset.name}
                  </div>
                </div>
              ) : (
                'Belum ada dataset EEG'
              )}
            </div>
            <div className="mt-1.5 text-[12px] text-[var(--text-secondary)]">
              {eegDataset ? (
                eegDataset.isSyntheticCalibration ? (
                  'DEMO DATA (Kalibrasi Non-Fisiologis)'
                ) : (
                  <span className="inline-flex flex-wrap items-center gap-1">
                    Offline ·{' '}
                    <ProvNumber id="eeg.dataset.fs" kind="Terukur" compact>
                      {eegDataset.samplingRateHz} Hz
                    </ProvNumber>
                  </span>
                )
              ) : (
                'Unggah CSV / EDF / JSON'
              )}
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-3.5">
            <div className="text-[12px] font-bold text-[var(--text-secondary)]">Evaluasi &amp; Relasi</div>
            <div className="mt-1 text-[14.5px] font-semibold text-[var(--heading)]">
              {appMode === 'interpretation' ? 'Mode Interpretasi' : 'Mode Kode Python'}
            </div>
            <div className="mt-1.5 text-[12px] text-[var(--text-secondary)]">
              {audioResults.length > 0 ? (
                <span className="inline-flex flex-wrap items-center gap-1">
                  <ProvNumber id="eval.methods.count" kind="Dihitung" compact>
                    <span className="sonora-big-num sonora-num-underline-warm text-[17px]">
                      {audioResults.length}
                    </span>
                  </ProvNumber>{' '}
                  metode audio aktif{relationshipResult ? ' · Relasi siap' : ''}
                </span>
              ) : (
                'Otomatis terhitung saat data dimuat'
              )}
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-3.5">
            <div className="text-[12px] font-bold text-[var(--text-secondary)]">Modul Tersedia</div>
            <div className="mt-1 text-[14.5px] font-semibold text-[var(--heading)]">
              Audio, EEG, Relasi, Lab, Evaluasi
            </div>
            <div className="mt-1.5 text-[12px] text-[var(--text-secondary)]">
              Seluruh modul menyesuaikan dataset input
            </div>
          </div>
        </div>
      </section>

      {/* Three Main Research Modules */}
      <section className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('audio')}
          className="sonora-card-alt sonora-accent-ocean group flex flex-col justify-between p-5 text-left transition-transform duration-150 hover:-translate-y-0.5"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[var(--border)] bg-[var(--surface)] text-[var(--accent-text)]">
                <AudioWaveform className="h-5 w-5" />
              </div>
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-0.5 text-[12px] font-bold text-[var(--accent-text)]">
                Kontribusi Utama
              </span>
            </div>
            <h3 className="mt-4 text-[18px] text-[var(--heading)]">
              1. Pemrosesan Audio
            </h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--text-secondary)]">
              Reduksi noise audio menggunakan Filter FIR, IIR Butterworth, dan Spectral Subtraction lengkap dengan spektrogram STFT, respons frekuensi, serta perbandingan audio asli vs terfilter.
            </p>
          </div>
          <div className="sonora-pill-ocean mt-5 inline-flex w-full items-center justify-center gap-1.5 px-4 py-1.5 text-[12.5px] sm:w-fit sm:text-[13px]">
            <span>Buka Live Audio Processing</span>
            <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('eeg')}
          className="sonora-card-alt sonora-accent-coral group flex flex-col justify-between p-5 text-left transition-transform duration-150 hover:-translate-y-0.5"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[var(--border)] bg-[var(--surface)] text-[var(--accent-coral-text)]">
                <Brain className="h-5 w-5" />
              </div>
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-0.5 text-[12px] font-bold text-[var(--text-secondary)]">
                Modul Sekunder
              </span>
            </div>
            <h3 className="mt-4 text-[18px] text-[var(--heading)]">
              2. Analisis Sinyal EEG
            </h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--text-secondary)]">
              Pemuatan dataset EEG CSV/EDF, pemetaan kolom &amp; frekuensi cuplik, filtering band-pass offline, Welch PSD, spektrogram, dan analisis daya pita Delta hingga Gamma.
            </p>
          </div>
          <div className="sonora-pill-coral mt-5 inline-flex w-full items-center justify-center gap-1.5 px-4 py-1.5 text-[12.5px] sm:w-fit sm:text-[13px]">
            <span>Buka EEG Analysis</span>
            <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('relationship')}
          className="sonora-card-alt sonora-accent-warm group flex flex-col justify-between p-5 text-left transition-transform duration-150 hover:-translate-y-0.5"
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-[var(--border)] bg-[var(--surface)] text-[var(--heading)]">
                <GitCompareArrows className="h-5 w-5" />
              </div>
              <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-0.5 text-[12px] font-bold text-[var(--text-secondary)]">
                Eksplorasi
              </span>
            </div>
            <h3 className="mt-4 text-[18px] text-[var(--heading)]">
              3. Relasi Audio–EEG
            </h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--text-secondary)]">
              Ekstraksi envelope amplitudo audio, penyelarasan temporal, korelasi silang, koherensi spektral, Temporal Response Function (TRF), serta uji permutasi dengan batasan ilmiah ketat.
            </p>
          </div>
          <div className="sonora-pill-ocean mt-5 inline-flex w-full items-center justify-center gap-1.5 px-4 py-1.5 text-[12.5px] sm:w-fit sm:text-[13px]">
            <span>Buka Audio–EEG Relationship</span>
            <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
          </div>
        </button>
      </section>

      {/* Workflow Visualizations */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="sonora-card sonora-accent-ocean p-5">
          <h3 className="text-[16px] text-[var(--heading)]">
            Alur Kerja Pemrosesan Audio (Pipeline Primer)
          </h3>
          <p className="mt-0.5 text-[13.5px] text-[var(--text-secondary)]">
            Evaluasi reduksi noise berurutan dari akuisisi hingga metrik kuantitatif.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {audioFlow.map((step, idx) => (
              <React.Fragment key={step}>
                <span className="rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3.5 py-1 text-[12.5px] font-bold text-[var(--text-primary)]">
                  {step}
                </span>
                {idx < audioFlow.length - 1 && (
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="sonora-card sonora-accent-coral p-5">
          <h3 className="text-[16px] text-[var(--heading)]">
            Alur Kerja Analisis EEG (Pipeline Sekunder Offline)
          </h3>
          <p className="mt-0.5 text-[13.5px] text-[var(--text-secondary)]">
            Pemrosesan dataset EEG terpisah dari modul audio tanpa klaim kausalitas palsu.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {eegFlow.map((step, idx) => (
              <React.Fragment key={step}>
                <span className="rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3.5 py-1 text-[12.5px] font-bold text-[var(--text-primary)]">
                  {step}
                </span>
                {idx < eegFlow.length - 1 && (
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--accent-coral-text)]" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
