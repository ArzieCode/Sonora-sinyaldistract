import React from 'react';
import { CheckCircle2, Download, RefreshCw, ShieldAlert } from 'lucide-react';
import { useProvenance } from '../../context/ProvenanceContext';
import { NavPageId } from '../../types/sonora';

interface AuditBannerProps {
  activePage: NavPageId;
}

export const AuditBanner: React.FC<AuditBannerProps> = ({ activePage }) => {
  const { auditMode, auditReport, runDomAuditScan, exportActivePageProvenance } = useProvenance();

  if (!auditMode || !auditReport) return null;

  const cleanAudit =
    auditReport.unbadgedNumberStrings.length === 0 && auditReport.missingRegistryCount === 0;

  return (
    <div
      data-prov-ignore="true"
      className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-[12.5px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {cleanAudit ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          )}
          <div>
            <div className="font-semibold text-[var(--text-primary)]">
              Mode Audit Aktif — Seluruh Angka Berasal-Usul Disorot
            </div>
            <div className="mt-0.5 text-[var(--text-secondary)]">
              Elemen <code className="font-mono">[data-prov]</code> terdeteksi:{' '}
              <strong className="font-mono text-[var(--text-primary)]">
                {auditReport.totalProvElements}
              </strong>{' '}
              · ID belum terdaftar:{' '}
              <strong className="font-mono text-[var(--text-primary)]">
                {auditReport.missingRegistryCount}
              </strong>{' '}
              · Angka tanpa lencana di halaman aktif:{' '}
              <strong
                className={`font-mono ${
                  auditReport.unbadgedNumberStrings.length === 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {auditReport.unbadgedNumberStrings.length}
              </strong>
            </div>
            {auditReport.unbadgedNumberStrings.length > 0 && (
              <div className="mt-1.5 text-[11.5px] text-red-700 dark:text-red-300">
                Temuan teks berangka tanpa <code className="font-mono">data-prov</code>:{' '}
                {auditReport.unbadgedNumberStrings.join(' | ')}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => runDomAuditScan()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Pindai Ulang
          </button>
          <button
            type="button"
            onClick={() => exportActivePageProvenance(activePage, 'json')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            <Download className="h-3.5 w-3.5" />
            Provenance JSON
          </button>
          <button
            type="button"
            onClick={() => exportActivePageProvenance(activePage, 'csv')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
          >
            <Download className="h-3.5 w-3.5" />
            Provenance CSV
          </button>
        </div>
      </div>
    </div>
  );
};
