import React, { useMemo, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { ArrowLeft, ArrowRight, BookOpen, Calculator, Code2, FileText, Info, X } from 'lucide-react';
import { useProvenance } from '../../context/ProvenanceContext';
import { getKindStyle } from './ProvNumber';

type DrawerTabId = 'ringkas' | 'rumus' | 'perhitungan' | 'sumber' | 'kode' | 'alasan';

const TABS: Array<{ id: DrawerTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'ringkas', label: 'Ringkas', icon: Info },
  { id: 'rumus', label: 'Rumus', icon: Calculator },
  { id: 'perhitungan', label: 'Perhitungan', icon: FileText },
  { id: 'sumber', label: 'Sumber dan rujukan', icon: BookOpen },
  { id: 'kode', label: 'Kode', icon: Code2 },
  { id: 'alasan', label: 'Alasan', icon: Info },
];

export const ProvenanceDrawer: React.FC = () => {
  const {
    selectedId,
    traceStack,
    records,
    referencesById,
    pushTraceProvenance,
    popTraceProvenance,
    closeProvenance,
  } = useProvenance();

  const [activeTab, setActiveTab] = useState<DrawerTabId>('ringkas');

  const record = selectedId ? records[selectedId] ?? null : null;

  const katexHtml = useMemo(() => {
    if (!record?.formula_latex) return '';
    try {
      return katex.renderToString(record.formula_latex, {
        displayMode: true,
        throwOnError: false,
      });
    } catch {
      return '';
    }
  }, [record?.formula_latex]);

  if (!selectedId) return null;

  const kindStyle = getKindStyle(record?.kind ?? 'Parameter');

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35"
      onClick={closeProvenance}
    >
      <aside
        className="flex h-full w-full max-w-[540px] flex-col border-l-2 border-[var(--border)] bg-[var(--surface)]"
        onClick={(e) => e.stopPropagation()}
        aria-label="Asal-usul Angka"
      >
        {/* Header */}
        <div className="border-b-2 border-[var(--border)] bg-[var(--surface-alt)] px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {traceStack.length > 1 && (
                <button
                  type="button"
                  onClick={popTraceProvenance}
                  className="inline-flex items-center gap-1 rounded-full border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[12px] font-bold text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Kembali ({traceStack.length - 1})
                </button>
              )}
              <span className="text-[12px] font-bold uppercase tracking-wider text-[var(--accent-text)]">
                Asal-usul Angka
              </span>
            </div>
            <button
              type="button"
              onClick={closeProvenance}
              className="rounded-full border-2 border-[var(--border)] bg-[var(--surface)] p-1.5 text-[var(--text-primary)] transition-colors duration-150 hover:border-[var(--accent-coral)] hover:text-[var(--accent-coral-text)]"
              aria-label="Tutup panel asal-usul"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <h2 className="mt-2 text-[17px] font-semibold text-[var(--heading)]">
            {record ? record.label : `ID Provenance: ${selectedId}`}
          </h2>

          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <span className="sonora-big-num text-[20px] tabular-nums">
              {record && record.value !== null && record.value !== '' ? record.value : '–'}{' '}
              <span className="font-sans text-[13px] font-semibold text-[var(--text-secondary)]">
                {record?.unit ?? ''}
              </span>
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${kindStyle.cls}`}
            >
              {record?.kind ?? 'Parameter'}
            </span>
            <span className="font-mono text-[11px] text-[var(--text-secondary)]">
              {selectedId}
            </span>
          </div>
        </div>

        {/* 6 Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-[var(--divider)] bg-[var(--bg)] px-4 py-2.5">
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`rounded-full px-3 py-1 text-[12px] font-bold transition-colors duration-150 ${
                  active
                    ? 'bg-[var(--accent-text)] text-white'
                    : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5 text-[14px]">
          {!record ? (
            <div className="rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4 text-[var(--text-secondary)]">
              Data asal-usul untuk ID <code className="font-mono">{selectedId}</code> belum dihitung pada sesi ini (tampilan default: <strong>–</strong>). Jalankan analisis atau muat sinyal terlebih dahulu.
            </div>
          ) : (
            <>
              {activeTab === 'ringkas' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4">
                    <div>
                      <div className="text-[11px] text-[var(--text-secondary)]">Nilai</div>
                      <div className="mt-0.5 font-mono text-[14px] font-semibold">
                        {record.value !== null && record.value !== '' ? record.value : '–'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--text-secondary)]">Satuan</div>
                      <div className="mt-0.5 font-mono text-[14px]">{record.unit || '—'}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--text-secondary)]">Klasifikasi Asal</div>
                      <div className="mt-0.5 font-semibold">{record.kind}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--text-secondary)]">Status</div>
                      <div className="mt-0.5 font-mono text-[12.5px]">{record.status}</div>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <div className="text-[11px] text-[var(--text-secondary)]">Sumber Data / Perangkat</div>
                      <div className="mt-0.5 font-mono text-[12px] text-[var(--text-primary)] [overflow-wrap:anywhere]">
                        {record.source || '—'}
                      </div>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <div className="text-[11px] text-[var(--text-secondary)]">Timestamp Tercatat</div>
                      <div className="mt-0.5 font-mono text-[11.5px] text-[var(--text-secondary)] [overflow-wrap:anywhere]">
                        {record.timestamp || '—'}
                      </div>
                    </div>
                  </div>

                  {record.value === null && (
                    <div className="rounded-2xl border-2 border-[var(--accent-warm)] bg-[var(--accent-warm)]/15 p-3.5 text-[13px] text-[var(--text-primary)]">
                      <strong>Nilai belum tersedia (&ldquo;–&rdquo;):</strong> {record.catatan}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'rumus' && (
                <div className="space-y-4">
                  <div className="text-[13px] font-bold text-[var(--text-secondary)]">
                    Persamaan Matematis (dirender lokal via KaTeX)
                  </div>
                  <div className="overflow-x-auto rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4">
                    {katexHtml ? (
                      <div dangerouslySetInnerHTML={{ __html: katexHtml }} />
                    ) : (
                      <code className="font-mono text-[13px]">{record.formula_latex}</code>
                    )}
                  </div>
                  <div className="overflow-x-auto rounded-2xl border-2 border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[12px] text-[var(--text-secondary)]">
                    LaTeX: {record.formula_latex}
                  </div>
                </div>
              )}

              {activeTab === 'perhitungan' && (
                <div className="space-y-5">
                  <div>
                    <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Langkah Substitusi &amp; Evaluasi
                    </h3>
                    <ol className="list-inside list-decimal space-y-2 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4 text-[13.5px] leading-relaxed">
                      {record.steps.map((step, idx) => (
                        <li key={idx} className="text-[var(--text-primary)]">
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div>
                    <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Masukan Pembentuk (Klik untuk Telusur Balik ke Sumber Mentah)
                    </h3>
                    {record.inputs.length === 0 ? (
                      <div className="rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4 text-[13.5px] text-[var(--text-secondary)]">
                        Ini adalah titik awal rantai ({record.kind}) — tidak memiliki input turunan sebelumnya.
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-2xl border-2 border-[var(--border)]">
                        <table className="w-full border-collapse text-left text-[13px]">
                          <thead className="bg-[var(--surface-alt)] text-[var(--text-secondary)]">
                            <tr>
                              <th className="px-3 py-2 font-bold">Masukan</th>
                              <th className="px-3 py-2 text-right font-bold">Nilai</th>
                              <th className="px-3 py-2 font-bold">Asal</th>
                              <th className="px-3 py-2 text-right font-bold">Telusur</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--divider)]">
                            {record.inputs.map((inp, idx) => {
                              const st = getKindStyle(inp.kind);
                              const canTrace = Boolean(inp.id && records[inp.id]);
                              return (
                                <tr key={idx}>
                                  <td className="px-3 py-2 font-semibold text-[var(--text-primary)]">
                                    {inp.label}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                                    {inp.value !== null && inp.value !== '' ? inp.value : '–'}{' '}
                                    <span className="text-[var(--text-secondary)]">{inp.unit}</span>
                                  </td>
                                  <td className="px-3 py-2">
                                    <span
                                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${st.cls}`}
                                    >
                                      {st.short}
                                    </span>
                                  </td>
                                  <td className="px-3 py-2 text-right">
                                    {canTrace && inp.id ? (
                                      <button
                                        type="button"
                                        onClick={() => pushTraceProvenance(inp.id!)}
                                        className="inline-flex items-center gap-1 font-bold text-[var(--accent-text)] transition-colors duration-150 hover:underline"
                                      >
                                        Telusur <ArrowRight className="h-3 w-3" />
                                      </button>
                                    ) : (
                                      <span className="text-[11.5px] text-[var(--text-secondary)]">
                                        {inp.source ?? 'Primer'}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'sumber' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4">
                    <div className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Perangkat / Berkas Sumber
                    </div>
                    <div className="mt-1 font-mono text-[13.5px] font-medium text-[var(--text-primary)] [overflow-wrap:anywhere]">
                      {record.source || 'Belum tercatat'}
                    </div>
                  </div>

                  <div>
                    <h3 className="mb-2 text-[13px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Daftar Pustaka IEEE Terkait
                    </h3>
                    {record.reference_ids.length === 0 ? (
                      <p className="text-[13.5px] text-[var(--text-secondary)]">
                        Tidak ada rujukan literatur khusus untuk entri ini.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {record.reference_ids.map((rid) => {
                          const ref = referencesById[rid];
                          return (
                            <div
                              key={rid}
                              className="rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-3.5 text-[13px] leading-relaxed [overflow-wrap:anywhere]"
                            >
                              <div className="font-mono text-[11.5px] font-semibold text-[var(--accent-text)]">
                                {rid}
                              </div>
                              <div className="mt-1 text-[var(--text-primary)]">
                                {ref ? ref.ieee : `Rujukan ${rid} (lihat Parameter dan Rujukan)`}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'kode' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4">
                    <div className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Lokasi Implementasi Kode (code_ref)
                    </div>
                    <div className="mt-1.5 font-mono text-[13.5px] font-semibold text-[var(--accent-text)] [overflow-wrap:anywhere]">
                      {record.code_ref}
                    </div>
                  </div>

                  <div className="rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4">
                    <div className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Endpoint API Provenance
                    </div>
                    <div className="mt-1.5 font-mono text-[12.5px] text-[var(--text-primary)] [overflow-wrap:anywhere]">
                      GET /api/provenance/{encodeURIComponent(record.id)}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'alasan' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4">
                    <div className="text-[11.5px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      Alasan Pemilihan Metode / Parameter &amp; Batasan
                    </div>
                    <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-primary)]">
                      {record.catatan}
                    </p>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
