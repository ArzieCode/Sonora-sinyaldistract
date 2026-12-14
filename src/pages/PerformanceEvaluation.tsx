import React, { useMemo } from 'react';
import { Download, Play } from 'lucide-react';
import { PlotlyChart } from '../components/charts/PlotlyChart';
import { ProvNumber } from '../components/provenance/ProvNumber';
import { MethodComparisonResult } from '../dsp/blockProcessor';
import { DataScenario } from '../dsp/scenarios';
import { AudioSignalData } from '../types/sonora';
import { exportComparisonMetricsCsv, exportComparisonMetricsJson } from '../utils/comparisonExporters';
import { getCssVar } from '../utils/themeVars';

interface PerformanceEvaluationProps {
  noisyAudio: AudioSignalData | null;
  referenceAudio: AudioSignalData | null;
  scenario: DataScenario;
  blockSize: number;
  results: MethodComparisonResult[];
  isRunning: boolean;
  isDark: boolean;
  onChangeBlockSize: (size: number) => void;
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
  onChangeBlockSize,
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

  const colors = useMemo(() => {
    void isDark;
    return {
      baseline: getCssVar('--model-foote', '#B8C0C8'),
      fir: getCssVar('--model-audio', '#4A9BAE'),
      iir: getCssVar('--model-late', '#4C8F47'),
      spectral: getCssVar('--model-gated', '#E0506A'),
    };
  }, [isDark]);

  return (
    <div className="space-y-6">
      {/* Permanent DEMO DATA Banner */}
      {noisyAudio?.isDemoData && (
        <div
          role="status"
          className="sonora-demo-banner flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13.5px] font-bold"
        >
          <span>DATA DEMO AKTIF · Metrik evaluasi dihitung dari sinyal audio contoh Skenario {scenario}</span>
          <span className="font-mono text-[12px] uppercase tracking-wider opacity-95">DEMO DATA</span>
        </div>
      )}

      {/* Header & Exports */}
      <section className="sonora-card sonora-accent-ocean p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-[18px] sm:text-[20px] text-[var(--heading)]">
              Evaluasi Performa Reduksi Noise Audio
            </h2>
            <p className="mt-0.5 text-[14px] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
              {noisyAudio ? (
                <>
                  Berkas aktif: <span data-prov-ignore="true">{noisyAudio.name}</span> · Skenario {scenario}
                  {noisyAudio.isDemoData ? ' (DEMO DATA)' : ''}
                </>
              ) : (
                'Belum ada audio dimuat'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-3 py-1 text-[12px]">
              <span className="font-semibold text-[var(--text-secondary)]">Blok:</span>
              <select
                data-prov="param.audio.block_size"
                value={blockSize}
                onChange={(e) => onChangeBlockSize(Number(e.target.value))}
                className="bg-transparent font-mono font-bold text-[var(--heading)] outline-none"
              >
                <option value={256}>256</option>
                <option value={512}>512</option>
                <option value={1024}>1024</option>
                <option value={2048}>2048</option>
              </select>
            </div>

            <button
              type="button"
              disabled={!noisyAudio || isRunning}
              onClick={onRunComparison}
              className="sonora-pill-ocean inline-flex items-center gap-1.5 px-4 py-2 text-[13px] disabled:opacity-45"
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
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-4 py-2 text-[12.5px] font-bold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent)] disabled:opacity-40"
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
              className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--border)] bg-[var(--surface-alt)] px-4 py-2 text-[12.5px] font-bold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent)] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Ringkasan JSON
            </button>
          </div>
        </div>

        {!hasValidCleanRef && (
          <div className="mt-4 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] px-4 py-3 text-[13.5px] text-[var(--text-secondary)]">
            <strong className="text-[var(--heading)]">Catatan Ketersediaan Referensi:</strong>{' '}
            Tidak ada sinyal referensi bersih yang tersedia untuk Skenario B. Oleh karena itu, metrik berbasis referensi (MSE dan RMSE) ditandai sebagai <em>Tidak Tersedia</em> dan SNR ditampilkan sebagai estimasi segmen noise awal.
          </div>
        )}
      </section>

      {/* Comparison Table */}
      <section className="sonora-card-alt sonora-accent-coral p-5 sm:p-6">
        <h3 className="mb-3 text-[18px] text-[var(--heading)]">
          Tabel Perbandingan Kuantitatif
        </h3>

        <div className="overflow-x-auto rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-3">
          <table className="w-full min-w-[700px] border-collapse text-left text-[13.5px]">
            <thead>
              <tr className="border-b-2 border-[var(--border)] text-[var(--text-secondary)]">
                <th className="py-2.5 pr-3 font-bold whitespace-nowrap">Keluaran Sinyal</th>
                <th className="px-3 py-2.5 text-right font-bold whitespace-nowrap">
                  SNR {scenario === 'B' ? '(Estimasi dB)' : '(dB)'}
                </th>
                <th className="px-3 py-2.5 text-right font-bold whitespace-nowrap">ΔSNR (dB)</th>
                <th className="px-3 py-2.5 text-right font-bold whitespace-nowrap">MSE</th>
                <th className="px-3 py-2.5 text-right font-bold whitespace-nowrap">RMSE</th>
                <th className="px-3 py-2.5 text-right font-bold whitespace-nowrap">Latensi / Blok (ms)</th>
                <th className="pl-3 py-2.5 text-right font-bold whitespace-nowrap">Real-Time Factor (RTF)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--divider)] font-mono tabular-nums">
              {results.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center font-sans text-[14px] text-[var(--text-secondary)]"
                  >
                    Belum ada hasil perbandingan. Klik &ldquo;Hitung Ulang Evaluasi&rdquo; untuk mengukur keempat jalur pembanding.
                  </td>
                </tr>
              ) : (() => {
                const snrKind = noisyAudio?.isDemoData ? 'DEMO' : 'Dihitung';
                const missingRefReason =
                  scenario === 'B'
                    ? 'Tidak tersedia pada Skenario B tanpa sinyal referensi bersih'
                    : 'Referensi bersih belum diunggah';
                return (
                <>
                  {/* Original Noisy Audio baseline row */}
                  <tr>
                    <td className="py-3 pr-3 font-sans font-semibold text-[var(--heading)]">
                      Audio Asli (Bising)
                    </td>
                    <td className="px-3 py-3 text-right">
                      {results[0].inputSnrDb !== null ? (
                        <ProvNumber id="eval.baseline.input_snr_db" kind={snrKind}>
                          {results[0].inputSnrDb.toFixed(2)}
                        </ProvNumber>
                      ) : (
                        <ProvNumber
                          id="eval.baseline.input_snr_db"
                          kind="Parameter"
                          missingReason={missingRefReason}
                        >
                          –
                        </ProvNumber>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right text-[var(--text-secondary)]">
                      <ProvNumber id="eval.baseline.input_snr_db" kind="Parameter" compact>
                        0.00
                      </ProvNumber>
                    </td>
                    <td className="px-3 py-3 text-right text-[var(--text-secondary)]">Baseline</td>
                    <td className="px-3 py-3 text-right text-[var(--text-secondary)]">Baseline</td>
                    <td className="px-3 py-3 text-right">
                      <ProvNumber id="eval.methods.count" kind="Parameter" compact>
                        0.000
                      </ProvNumber>
                    </td>
                    <td className="pl-3 py-3 text-right">
                      <ProvNumber id="eval.methods.count" kind="Parameter" compact>
                        0.0000
                      </ProvNumber>
                    </td>
                  </tr>

                  {results.map((r, idx) => {
                    const rtf = rtfValues[idx];
                    return (
                      <tr key={r.methodId}>
                        <td className="py-3 pr-3 font-sans font-semibold text-[var(--heading)]">
                          {r.methodLabel}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-[var(--accent-text)]">
                          {r.outputSnrDb !== null ? (
                            <ProvNumber id={`eval.${r.methodId}.output_snr_db`} kind={snrKind}>
                              {r.outputSnrDb.toFixed(2)}
                            </ProvNumber>
                          ) : (
                            <ProvNumber
                              id={`eval.${r.methodId}.output_snr_db`}
                              kind="Parameter"
                              missingReason={missingRefReason}
                            >
                              –
                            </ProvNumber>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {r.snrImprovementDb !== null ? (
                            <ProvNumber id={`eval.${r.methodId}.snr_improvement_db`} kind={snrKind}>
                              {`${r.snrImprovementDb >= 0 ? '+' : ''}${r.snrImprovementDb.toFixed(2)}`}
                            </ProvNumber>
                          ) : (
                            <ProvNumber
                              id={`eval.${r.methodId}.snr_improvement_db`}
                              kind="Parameter"
                              missingReason={missingRefReason}
                            >
                              –
                            </ProvNumber>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {r.mse !== null ? (
                            <ProvNumber id={`eval.${r.methodId}.mse`} kind={snrKind}>
                              {r.mse.toExponential(3)}
                            </ProvNumber>
                          ) : (
                            <ProvNumber
                              id={`eval.${r.methodId}.mse`}
                              kind="Parameter"
                              missingReason={missingRefReason}
                            >
                              –
                            </ProvNumber>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {r.rmse !== null ? (
                            <ProvNumber id={`eval.${r.methodId}.rmse`} kind={snrKind}>
                              {r.rmse.toFixed(5)}
                            </ProvNumber>
                          ) : (
                            <ProvNumber
                              id={`eval.${r.methodId}.rmse`}
                              kind="Parameter"
                              missingReason={missingRefReason}
                            >
                              –
                            </ProvNumber>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <span className="inline-flex items-center gap-1">
                            <ProvNumber id={`eval.${r.methodId}.compute_ms`} kind="Dihitung" compact>
                              {r.computePerBlockMs.toFixed(3)}
                            </ProvNumber>
                            <span>/</span>
                            <ProvNumber id={`eval.${r.methodId}.block_latency_ms`} kind="Dihitung" compact>
                              {r.blockLatencyMs.toFixed(1)}
                            </ProvNumber>
                          </span>
                        </td>
                        <td className="pl-3 py-3 text-right">
                          <ProvNumber
                            id={`eval.${r.methodId}.rtf`}
                            kind="Dihitung"
                            className={rtf < 1 ? 'text-[var(--success)]' : 'text-[var(--error)]'}
                          >
                            {rtf.toFixed(4)}
                          </ProvNumber>
                        </td>
                      </tr>
                    );
                  })}
                </>
                );
              })()}
            </tbody>
          </table>
        </div>
      </section>

      {/* Metric Charts + Cream Legend Card */}
      {results.length > 0 && (
        <section className="space-y-4">
          <div className="sonora-card-cream flex flex-wrap items-center gap-4 px-5 py-3 text-[13px]" data-prov-ignore="true">
            <span className="font-bold text-[var(--heading)]">Legenda Metode:</span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: colors.baseline }} />
              Asli (Bising)
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: colors.fir }} />
              Output FIR
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: colors.iir }} />
              Output IIR
            </span>
            <span className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <span className="sonora-legend-swatch" style={{ backgroundColor: colors.spectral }} />
              Output Spectral Sub.
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="sonora-card sonora-accent-warm p-5">
              <h3 className="text-[16.5px] text-[var(--heading)]">
                <span data-prov-ignore="true">Gambar 1. </span>
                Perbandingan Output SNR (dB)
              </h3>
              <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
                Grafik batang membandingkan rasio sinyal-terhadap-derau keluaran antar ketiga metode reduksi noise terhadap sinyal asli.
              </p>
              <PlotlyChart
                isDark={isDark}
                height={240}
                data={[
                  {
                    x: ['Asli (Bising)', ...methodNames],
                    y: [
                      results[0].inputSnrDb ?? 0,
                      ...results.map((r) => r.outputSnrDb ?? 0),
                    ],
                    type: 'bar',
                    marker: {
                      color: [colors.baseline, colors.fir, colors.iir, colors.spectral],
                    },
                  },
                ]}
                layout={{
                  xaxis: { title: { text: 'Metode' } },
                  yaxis: { title: { text: 'SNR (dB)' } },
                }}
              />
            </div>

            <div className="sonora-card sonora-accent-ocean p-5">
              <h3 className="text-[16.5px] text-[var(--heading)]">
                <span data-prov-ignore="true">Gambar 2. </span>
                Real-Time Factor (RTF = Waktu Proses / Durasi Blok)
              </h3>
              <p className="mb-2 text-[13px] text-[var(--text-secondary)]">
                Nilai RTF &lt;{' '}
                <ProvNumber id={`eval.${results[0]?.methodId ?? 'fir'}.rtf`} kind="Rujukan" compact>
                  1,0
                </ProvNumber>{' '}
                menunjukkan kecepatan eksekusi lebih cepat dari durasi blok waktu nyata.
              </p>
              <PlotlyChart
                isDark={isDark}
                height={240}
                data={[
                  {
                    x: methodNames,
                    y: rtfValues,
                    type: 'bar',
                    marker: { color: [colors.fir, colors.iir, colors.spectral] },
                  },
                ]}
                layout={{
                  xaxis: { title: { text: 'Metode' } },
                  yaxis: { title: { text: 'RTF' } },
                }}
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
