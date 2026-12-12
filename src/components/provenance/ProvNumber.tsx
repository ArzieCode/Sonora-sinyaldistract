import React from 'react';
import { useProvenance } from '../../context/ProvenanceContext';
import { ProvenanceKind } from '../../types/provenance';

const KIND_STYLES: Record<ProvenanceKind, { short: string; cls: string }> = {
  Terukur: {
    short: 'Terukur',
    cls: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  Dihitung: {
    short: 'Dihitung',
    cls: 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  },
  Parameter: {
    short: 'Parameter',
    cls: 'border-slate-500/35 bg-slate-500/10 text-slate-700 dark:text-slate-300',
  },
  Rujukan: {
    short: 'Rujukan',
    cls: 'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  },
  DEMO: {
    short: 'DEMO',
    cls: 'border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-300',
  },
};

export function getKindStyle(kind: ProvenanceKind) {
  return KIND_STYLES[kind] ?? KIND_STYLES.Parameter;
}

interface ProvNumberProps {
  id: string;
  children: React.ReactNode;
  kind?: ProvenanceKind;
  className?: string;
  compact?: boolean;
  missingReason?: string;
}

/**
 * Wraps any displayed numeric metric or parameter with `data-prov="id"` and a minimal clickable kind badge.
 * Preserves the parent typography and layout while enabling click-to-inspect provenance and DOM Audit Mode.
 */
export const ProvNumber: React.FC<ProvNumberProps> = ({
  id,
  children,
  kind,
  className = '',
  compact = false,
  missingReason,
}) => {
  const { records, openProvenance, auditMode } = useProvenance();
  const rec = records[id];
  const resolvedKind: ProvenanceKind = kind ?? rec?.kind ?? 'Parameter';
  const style = getKindStyle(resolvedKind);

  const tooltip = rec
    ? `${rec.label} [${resolvedKind}] — Klik untuk lihat asal-usul angka`
    : missingReason
      ? `${missingReason} — Klik untuk detail`
      : `ID: ${id} [${resolvedKind}] — Klik untuk lihat asal-usul angka`;

  return (
    <span
      data-prov={id}
      role="button"
      tabIndex={0}
      title={tooltip}
      onClick={(e) => {
        e.stopPropagation();
        openProvenance(id);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          openProvenance(id);
        }
      }}
      className={`inline-flex max-w-full cursor-pointer flex-wrap items-center gap-1 rounded-lg transition-opacity duration-150 hover:opacity-85 ${
        auditMode ? 'ring-2 ring-[var(--accent-warm)] bg-[var(--accent-warm)]/15 px-1' : ''
      } ${className}`}
    >
      <span className="min-w-0 break-words">{children}</span>
      <span
        data-prov-ignore="true"
        className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-1.5 py-0 font-sans text-[10px] font-bold leading-[15px] tracking-tight ${style.cls} ${
          compact ? 'ml-0.5' : ''
        }`}
      >
        {style.short}
      </span>
    </span>
  );
};
