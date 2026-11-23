import React from 'react';
import { Download, Play } from 'lucide-react';
import { PlotlyChart } from '../components/charts/PlotlyChart';
import { MethodComparisonResult } from '../dsp/blockProcessor';
import { DataScenario } from '../dsp/scenarios';
import { AudioSignalData } from '../types/sonora';
import { exportComparisonMetricsCsv, exportComparisonMetricsJson } from '../utils/comparisonExporters';

interface PerformanceEvaluationProps {
  noisyAudio: AudioSignalData | null;
  referenceAudio: AudioSignalData | null;
  scenario: DataScenario;
  blockSize: number;
  results: MethodComparisonResult[];
  isRunning: boolean;
  isDark: boolean;
  onRunComparison: () => void;
}

export const PerformanceEvaluation: React.FC<PerformanceEvaluationProps> = ({
  noisyAudio,
  referenceAudio,
  scenario,
  blockSize,
  results,
  isRunning,
  isDark,
  onRunComparison,
}) => {
  const hasValidCleanRef = scenario !== 'B' && Boolean(referenceAudio);

  const methodNames = results.map((r) =>
    r.methodId === 'fir'
      ? 'Output FIR'
      : r.methodId === 'iir'
        ? 'Output IIR'
        : 'Output Spectral Sub.'
  );

  const rtfValues = results.map((r) =>
    r.blockLatencyMs > 0 ? Number((r.computePerBlockMs / r.blockLatencyMs).toFixed(4)) : 0
  );

  const accentColor = isDark ? '#4E8EF7' : '#3478F6';
  const successColor = isDark ? '#38B87A' : '#30A46C';

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Evaluasi Performa Reduksi Noise Audio
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
              {noisyAudio
                ? `Berkas aktif: ${noisyAudio.name} · Skenario ${scenario}${noisyAudio.isDemoData ? ' (DEMO DATA)' : ''}`
                : 'Belum ada audio dimuat'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!noisyAudio || isRunning}
              onClick={onRunComparison}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-[12.5px] font-semibold text-white hover:opacity-90 disabled:opacity-45"
            >
              <Play className="h-3.5 w-3.5" />
              {isRunning ? 'Menghitung…' : 'Hitung Ulang Evaluasi'}
            </button>

            <button
              type="button"
              disabled={results.length === 0 || !noisyAudio}
              onClick={() =>
                noisyAudio &&
                exportComparisonMetricsCsv(results, noisyAudio.name, scenario, blockSize)
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor CSV
            </button>

            <button
              type="button"
              disabled={results.length === 0 || !noisyAudio}
              onClick={() =>
                noisyAudio &&
                exportComparisonMetricsJson(results, noisyAudio.name, scenario, blockSize)
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Ringkasan JSON
            </button>
          </div>
        </div>

        {!hasValidCleanRef && (
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3 text-[12.5px] text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">Catatan Ketersediaan Referensi:</strong>{' '}
            Tidak ada sinyal referensi bersih yang tersedia untuk Skenario B. Oleh karena itu, metrik berbasis referensi (MSE dan RMSE) ditandai sebagai <em>Tidak Tersedia</em> dan SNR ditampilkan sebagai estimasi segmen noise awal.
          </div>
        )}
      </section>

      {/* Comparison Table */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs">
        <h3 className="mb-3 text-[15px] font-semibold text-[var(--text-primary)]">
          Tabel Perbandingan Kuantitatif
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--text-secondary)]">
                <th className="py-2.5 pr-3 font-medium">Keluaran Sinyal</th>
                <th className="px-3 py-2.5 text-right font-medium">
                  SNR {scenario === 'B' ? '(Estimasi dB)' : '(dB)'}
                </th>
                <th className="px-3 py-2.5 text-right font-medium">ΔSNR (dB)</th>
                <th className="px-3 py-2.5 text-right font-medium">MSE</th>
                <th className="px-3 py-2.5 text-right font-medium">RMSE</th>
                <th className="px-3 py-2.5 text-right font-medium">Latensi / Blok (ms)</th>
                <th className="pl-3 py-2.5 text-right font-medium">Real-Time Factor (RTF)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] font-mono tabular-nums">
              {results.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center font-sans text-[13px] text-[var(--text-secondary)]"
                  >
                    Belum ada hasil perbandingan. Klik &ldquo;Hitung Ulang Evaluasi&rdquo; untuk mengukur keempat jalur pembanding.
                  </td>
                </tr>
              ) : (
                <>
                  {/* Original Noisy Audio baseline row */}
                  <tr>
                    <td className="py-3 pr-3 font-sans font-medium text-[var(--text-primary)]">
                      Audio Asli (Bising)
                    </td>
                    <td className="px-3 py-3 text-right">
                      {results[0].inputSnrDb !== null
                        ? results[0].inputSnrDb.toFixed(2)
                        : 'Tidak Tersedia'}
                    </td>
                    <td className="px-3 py-3 text-right text-[var(--text-secondary)]">0.00</td>
                    <td className="px-3 py-3 text-right text-[var(--text-secondary)]">Baseline</td>
                    <td className="px-3 py-3 text-right text-[var(--text-secondary)]">Baseline</td>
                    <td className="px-3 py-3 text-right">0.000</td>
                    <td className="pl-3 py-3 text-right">0.0000</td>
                  </tr>

                  {results.map((r, idx) => {
                    const rtf = rtfValues[idx];
                    return (
                      <tr key={r.methodId}>
                        <td className="py-3 pr-3 font-sans font-semibold text-[var(--text-primary)]">
                          {r.methodLabel}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-[var(--accent)]">
                          {r.outputSnrDb !== null ? r.outputSnrDb.toFixed(2) : 'Tidak Tersedia'}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {r.snrImprovementDb !== null
                            ? `${r.snrImprovementDb >= 0 ? '+' : ''}${r.snrImprovementDb.toFixed(2)}`
                            : 'Tidak Tersedia'}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {r.mse !== null ? r.mse.toExponential(3) : 'Tidak Tersedia'}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {r.rmse !== null ? r.rmse.toFixed(5) : 'Tidak Tersedia'}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {r.computePerBlockMs.toFixed(3)} / {r.blockLatencyMs.toFixed(1)}
                        </td>
                        <td className="pl-3 py-3 text-right">
                          <span className={rtf < 1 ? 'text-[var(--success)]' : 'text-[var(--error)]'}>
                            {rtf.toFixed(4)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Metric Charts */}
      {results.length > 0 && (
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
              Perbandingan Output SNR (dB)
            </h3>
            <PlotlyChart
              isDark={isDark}
              height={230}
              data={[
                {
                  x: ['Asli (Bising)', ...methodNames],
                  y: [
                    results[0].inputSnrDb ?? 0,
                    ...results.map((r) => r.outputSnrDb ?? 0),
                  ],
                  type: 'bar',
                  marker: {
                    color: [isDark ? '#98989F' : '#86868B', accentColor, successColor, accentColor],
                  },
                },
              ]}
              layout={{
                xaxis: { title: { text: 'Metode' } },
                yaxis: { title: { text: 'SNR (dB)' } },
              }}
            />
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <h3 className="text-[14.5px] font-semibold text-[var(--text-primary)]">
              Real-Time Factor (RTF = Waktu Proses / Durasi Blok)
            </h3>
            <p className="mb-1 text-[12px] text-[var(--text-secondary)]">
              Nilai RTF &lt; 1,0 menunjukkan kecepatan eksekusi lebih cepat dari durasi blok waktu nyata.
            </p>
            <PlotlyChart
              isDark={isDark}
              height={230}
              data={[
                {
                  x: methodNames,
                  y: rtfValues,
                  type: 'bar',
                  marker: { color: accentColor },
                },
              ]}
              layout={{
                xaxis: { title: { text: 'Metode' } },
                yaxis: { title: { text: 'RTF' } },
              }}
            />
          </div>
        </section>
      )}
    </div>
  );
};
