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
      className="sonora-card-alt sonora-accent-warm p-4 text-[13px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          {cleanAudit ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
          ) : (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-coral-text)]" />
          )}
          <div>
            <div
              className="font-semibold text-[var(--heading)]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Mode Audit Aktif — Seluruh Angka Berasal-Usul Disorot
            </div>
            <div className="mt-0.5 text-[var(--text-secondary)]">
              Elemen <code className="font-mono">[data-prov]</code> terdeteksi:{' '}
              <strong className="font-mono text-[var(--heading)]">
                {auditReport.totalProvElements}
              </strong>{' '}
              · ID belum terdaftar:{' '}
              <strong className="font-mono text-[var(--heading)]">
                {auditReport.missingRegistryCount}
              </strong>{' '}
              · Angka tanpa lencana di halaman aktif:{' '}
              <strong
                className={`font-mono ${
                  auditReport.unbadgedNumberStrings.length === 0
                    ? 'text-[var(--success)]'
                    : 'text-[var(--error)]'
                }`}
              >
                {auditReport.unbadgedNumberStrings.length}
              </strong>
            </div>
            {auditReport.unbadgedNumberStrings.length > 0 && (
              <div className="mt-1.5 text-[12px] font-semibold text-[var(--error)]">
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
            className="sonora-pill-ocean inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Pindai Ulang
          </button>
          <button
            type="button"
            onClick={() => exportActivePageProvenance(activePage, 'json')}
            className="sonora-pill-coral inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px]"
          >
            <Download className="h-3.5 w-3.5" />
            Provenance JSON
          </button>
          <button
            type="button"
            onClick={() => exportActivePageProvenance(activePage, 'csv')}
            className="sonora-pill-coral inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[12px]"
          >
            <Download className="h-3.5 w-3.5" />
            Provenance CSV
          </button>
        </div>
      </div>
    </div>
  );
};
