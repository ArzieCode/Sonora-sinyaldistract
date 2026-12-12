import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { ProvNumber } from '../components/provenance/ProvNumber';
import { useProvenance } from '../context/ProvenanceContext';

const MODULE_LABELS: Record<string, string> = {
  all: 'Semua Modul',
  audio: 'Audio Pipeline',
  fir: 'Filter FIR',
  iir: 'Filter IIR Butterworth',
  spectral_subtraction: 'Spectral Subtraction',
  eeg: 'EEG Offline',
  relationship: 'Relasi Audio–EEG',
  signal_lab: 'Signal Laboratory',
};

const STATUS_STYLE: Record<string, string> = {
  final: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  dioptimasi: 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  nilai_awal: 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300',
};

export const ParametersAndReferences: React.FC = () => {
  const { paramsDoc, exportActivePageProvenance } = useProvenance();
  const [selectedModule, setSelectedModule] = useState<string>('all');

  const modules = useMemo(() => {
    if (!paramsDoc) return ['all'];
    const uniq = Array.from(new Set(paramsDoc.parameters.map((p) => p.module)));
    return ['all', ...uniq];
  }, [paramsDoc]);

  const filteredParams = useMemo(() => {
    if (!paramsDoc) return [];
    if (selectedModule === 'all') return paramsDoc.parameters;
    return paramsDoc.parameters.filter((p) => p.module === selectedModule);
  }, [paramsDoc, selectedModule]);

  return (
    <div className="space-y-6">
      <section className="sonora-card sonora-accent-ocean p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b sonora-divider pb-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-[18px] sm:text-[20px] text-[var(--heading)]">
              Parameter Terpusat (params.yaml) &amp; Rujukan IEEE
            </h2>
            <p className="mt-1 max-w-4xl text-[14px] text-[var(--text-secondary)]">
              Seluruh konstanta DSP pada SONORA dipusatkan dalam <code className="font-mono">params.yaml</code> dan disajikan melalui <code className="font-mono">GET /api/params</code>. Klik lencana parameter mana pun untuk membuka detail rumus dan alasan ilmiahnya.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportActivePageProvenance('params', 'json')}
              className="sonora-pill-ocean inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px]"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor JSON
            </button>
            <button
              type="button"
              onClick={() => exportActivePageProvenance('params', 'csv')}
              className="sonora-pill-coral inline-flex items-center gap-1.5 px-3.5 py-2 text-[12.5px]"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor CSV
            </button>
          </div>
        </div>

        {/* Module filter */}
        <div className="mt-4 flex flex-wrap gap-2">
          {modules.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setSelectedModule(m)}
              className={`rounded-full border-2 px-3.5 py-1.5 text-[12.5px] font-bold transition-colors duration-150 ${
                selectedModule === m
                  ? 'border-[var(--accent-text)] bg-[var(--accent-text)] text-white'
                  : 'border-[var(--border)] bg-[var(--surface-alt)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {MODULE_LABELS[m] ?? m}
            </button>
          ))}
        </div>

        {/* Parameters Table */}
        <div className="mt-4 overflow-x-auto">
          {!paramsDoc ? (
            <div className="rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4 text-[14px] text-[var(--text-secondary)]">
              Memuat daftar parameter dari <code className="font-mono">/api/params</code>…
            </div>
          ) : (
            <table className="w-full min-w-[680px] border-collapse text-left text-[13.5px]">
              <thead>
                <tr className="border-b-2 border-[var(--border)] text-[var(--text-secondary)]">
                  <th className="py-2.5 pr-3 font-bold whitespace-nowrap">Parameter</th>
                  <th className="px-3 py-2.5 font-bold whitespace-nowrap">Nilai &amp; Satuan</th>
                  <th className="px-3 py-2.5 font-bold whitespace-nowrap">Status</th>
                  <th className="px-3 py-2.5 font-bold whitespace-nowrap">Rujukan</th>
                  <th className="pl-3 py-2.5 font-bold whitespace-nowrap">Alasan Pemilihan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--divider)]">
                {filteredParams.map((p) => (
                  <tr key={p.id} className="align-top">
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-[var(--heading)]">{p.label}</div>
                      <div className="mt-0.5 font-mono text-[11.5px] text-[var(--text-secondary)]">
                        {p.id}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums whitespace-nowrap">
                      <ProvNumber id={p.id} kind="Parameter">
                        {String(p.value)} {p.unit}
                      </ProvNumber>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                          STATUS_STYLE[p.status] ?? STATUS_STYLE.nilai_awal
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-[12px] whitespace-nowrap">
                      {p.reference_ids.map((rid, i) => (
                        <span key={rid}>
                          {i > 0 ? ', ' : ''}
                          <ProvNumber id={p.id} kind="Rujukan" compact>
                            [{rid.replace('ref_', '')}]
                          </ProvNumber>
                        </span>
                      ))}
                    </td>
                    <td className="pl-3 py-3 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                      {p.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* IEEE Bibliography */}
      <section className="sonora-card-alt sonora-accent-warm p-5 sm:p-6">
        <h3 className="text-[18px] text-[var(--heading)]">
          Daftar Rujukan Ilmiah (Format IEEE)
        </h3>
        <div className="mt-3 space-y-2.5">
          {(paramsDoc?.references ?? []).map((ref) => (
            <div
              key={ref.id}
              data-prov-ignore="true"
              className="rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-[13.5px] leading-relaxed [overflow-wrap:anywhere]"
            >
              <span className="mr-2 font-mono text-[12px] font-semibold text-[var(--accent-text)]">
                ({ref.id})
              </span>
              <span className="text-[var(--text-primary)]">{ref.ieee}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
