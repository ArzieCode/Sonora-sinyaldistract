import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { API_ENDPOINTS, checkBackendHealth } from '../services/api';
import { ApiHealthStatus } from '../types/sonora';

export const Documentation: React.FC = () => {
  const [health, setHealth] = useState<ApiHealthStatus | null>(null);
  const [checking, setChecking] = useState(false);

  const handleCheckHealth = async () => {
    setChecking(true);
    const res = await checkBackendHealth();
    setHealth(res);
    setChecking(false);
  };

  return (
    <div className="space-y-6">
      {/* Architecture & Deployment Separation */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xs">
        <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
          Dokumentasi Teknis &amp; Arsitektur Backend Python
        </h2>
        <p className="mt-1.5 max-w-4xl text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
          SONORA memisahkan antarmuka web berbasis React/TypeScript (yang dapat di-deploy secara statis ke Vercel) dari backend DSP Python berbasis FastAPI, NumPy, SciPy, MNE-Python, dan SoundFile. Seluruh komputasi DSP inti pada prototipe ini berjalan langsung di browser tanpa memerlukan kunci API berbayar atau basis data cloud.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
          <div className="text-[12.5px]">
            <div className="font-semibold text-[var(--text-primary)]">
              Status Mesin Pemrosesan:{' '}
              <span className="font-mono text-[var(--accent)]">
                {health ? health.modeLabel : 'Frontend DSP Engine (Lokal Browser)'}
              </span>
            </div>
            <div className="mt-0.5 font-mono text-[11.5px] text-[var(--text-secondary)]">
              Endpoint: {health ? health.endpointUrl : 'Belum diuji · Gunakan VITE_SONORA_API_URL untuk FastAPI'}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCheckHealth}
            disabled={checking}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            Uji Koneksi /api/health
          </button>
        </div>
      </section>

      {/* Prepared Backend API Endpoints */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xs">
        <h3 className="text-[15.5px] font-semibold text-[var(--text-primary)]">
          Kontrak API Backend Python (FastAPI) yang Disiapkan
        </h3>
        <p className="mt-1 text-[12.5px] text-[var(--text-secondary)]">
          Setiap antarmuka layanan di <code>src/services/</code> telah disiapkan untuk terhubung ke endpoint berikut ketika server Python tersedia.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--text-secondary)]">
                <th className="py-2 pr-3 font-medium">Metode &amp; Endpoint</th>
                <th className="px-3 py-2 font-medium">Pustaka Backend Target</th>
                <th className="pl-3 py-2 font-medium">Fungsi &amp; Status Saat Ini</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              <tr>
                <td className="py-2.5 pr-3 font-mono font-medium text-[var(--accent)]">
                  GET {API_ENDPOINTS.health}
                </td>
                <td className="px-3 py-2.5">FastAPI</td>
                <td className="pl-3 py-2.5 text-[var(--text-secondary)]">
                  Memeriksa kesiapan server Python; fallback otomatis ke DSP browser.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-mono font-medium text-[var(--accent)]">
                  POST {API_ENDPOINTS.audioUpload}
                </td>
                <td className="px-3 py-2.5">SoundFile · NumPy</td>
                <td className="pl-3 py-2.5 text-[var(--text-secondary)]">
                  Membaca audio multi-kanal. Saat ini didekode langsung oleh Web Audio API di browser.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-mono font-medium text-[var(--accent)]">
                  POST {API_ENDPOINTS.audioProcess}
                </td>
                <td className="px-3 py-2.5">SciPy (firwin, butter, stft)</td>
                <td className="pl-3 py-2.5 text-[var(--text-secondary)]">
                  Menjalankan FIR, IIR Butterworth, dan Spectral Subtraction (berjalan nyata di TypeScript).
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-mono font-medium text-[var(--accent)]">
                  POST {API_ENDPOINTS.eegUpload}
                </td>
                <td className="px-3 py-2.5">MNE-Python</td>
                <td className="pl-3 py-2.5 text-[var(--text-secondary)]">
                  CSV &amp; EDF sudah diproses di browser; BDF &amp; FIF memerlukan endpoint FastAPI + MNE-Python.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-mono font-medium text-[var(--accent)]">
                  POST {API_ENDPOINTS.eegAnalyze}
                </td>
                <td className="px-3 py-2.5">MNE-Python · SciPy Welch</td>
                <td className="pl-3 py-2.5 text-[var(--text-secondary)]">
                  Filtering offline, Welch PSD, spektrogram, dan daya pita Delta–Gamma (berjalan nyata di browser untuk CSV/EDF).
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-mono font-medium text-[var(--accent)]">
                  POST {API_ENDPOINTS.relationshipAnalyze}
                </td>
                <td className="px-3 py-2.5">SciPy · scikit-learn Ridge</td>
                <td className="pl-3 py-2.5 text-[var(--text-secondary)]">
                  Ekstraksi envelope, korelasi silang, koherensi Welch, TRF Ridge, dan uji permutasi (berjalan nyata di browser).
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-mono font-medium text-[var(--accent)]">
                  GET /api/params
                </td>
                <td className="px-3 py-2.5">Express · js-yaml</td>
                <td className="pl-3 py-2.5 text-[var(--text-secondary)]">
                  Menyajikan seluruh parameter DSP pusat dan daftar pustaka IEEE dari <code className="font-mono">params.yaml</code>.
                </td>
              </tr>
              <tr>
                <td className="py-2.5 pr-3 font-mono font-medium text-[var(--accent)]">
                  GET /api/provenance/&#123;id&#125;
                </td>
                <td className="px-3 py-2.5">Express Provenance Registry</td>
                <td className="pl-3 py-2.5 text-[var(--text-secondary)]">
                  Mengembalikan rincian rumus LaTeX, input pembentuk, langkah substitusi, dan rujukan setiap angka di dashboard.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Methodological & Scientific Boundaries */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xs">
        <h3 className="text-[15.5px] font-semibold text-[var(--text-primary)]">
          Prinsip Validitas Ilmiah SONORA
        </h3>
        <ul className="mt-3 list-inside list-disc space-y-2 text-[13px] leading-relaxed text-[var(--text-secondary)]">
          <li>
            <strong className="text-[var(--text-primary)]">Kontribusi Primer vs. Sekunder:</strong>{' '}
            Reduksi noise audio real-time/blok adalah fokus penelitian utama, sedangkan modul EEG dan Relasi Audio–EEG merupakan eksplorasi sekunder.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Transparansi Data Demonstrasi:</strong>{' '}
            Semua sinyal sintetis (termasuk Skenario A audio dan sinyal kalibrasi EEG) ditandai secara eksplisit sebagai <code>DEMO DATA</code> atau simulasi non-fisiologis.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Integritas Metrik Evaluasi:</strong>{' '}
            MSE dan RMSE tidak pernah direkayasa apabila sinyal referensi bersih tidak tersedia.
          </li>
        </ul>
      </section>
    </div>
  );
};
