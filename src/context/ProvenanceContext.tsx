import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { buildParameterProvenanceFromYaml } from '../dsp/provenance';
import {
  ParamsYamlDocument,
  ProvenanceRecord,
  YamlReferenceEntry,
} from '../types/provenance';

export interface AuditScanReport {
  totalProvElements: number;
  missingRegistryCount: number;
  unbadgedNumberStrings: string[];
  scannedAt: string;
}

interface ProvenanceContextValue {
  paramsDoc: ParamsYamlDocument | null;
  referencesById: Record<string, YamlReferenceEntry>;
  records: Record<string, ProvenanceRecord>;
  registerRecords: (items: ProvenanceRecord[]) => void;
  selectedId: string | null;
  traceStack: string[];
  openProvenance: (id: string) => void;
  pushTraceProvenance: (id: string) => void;
  popTraceProvenance: () => void;
  closeProvenance: () => void;
  auditMode: boolean;
  toggleAuditMode: () => void;
  auditReport: AuditScanReport | null;
  runDomAuditScan: () => AuditScanReport;
  exportActivePageProvenance: (page: string, format: 'json' | 'csv') => void;
}

const ProvenanceContext = createContext<ProvenanceContextValue | null>(null);

export const ProvenanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [paramsDoc, setParamsDoc] = useState<ParamsYamlDocument | null>(null);
  const [records, setRecords] = useState<Record<string, ProvenanceRecord>>({});
  const [traceStack, setTraceStack] = useState<string[]>([]);
  const [auditMode, setAuditMode] = useState<boolean>(false);
  const [auditReport, setAuditReport] = useState<AuditScanReport | null>(null);

  const registerRecords = useCallback((items: ProvenanceRecord[]) => {
    if (!items || items.length === 0) return;
    setRecords((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const item of items) {
        const existing = next[item.id];
        if (
          !existing ||
          existing.value !== item.value ||
          existing.kind !== item.kind ||
          existing.status !== item.status ||
          existing.source !== item.source
        ) {
          next[item.id] = item;
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    // Sync asynchronously to backend provenance registry so GET /api/provenance/:id works for live computed IDs
    fetch('/api/provenance/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ records: items }),
    }).catch(() => undefined);
  }, []);

  // Load params.yaml from backend /api/params on mount
  useEffect(() => {
    let active = true;
    fetch('/api/params')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('HTTP ' + res.status))))
      .then((doc: ParamsYamlDocument) => {
        if (!active) return;
        setParamsDoc(doc);
        const paramRecs = buildParameterProvenanceFromYaml(doc);
        setRecords((prev) => {
          const next = { ...prev };
          for (const r of paramRecs) next[r.id] = r;
          return next;
        });
      })
      .catch(() => {
        // Silent fallback if opened outside Express server
      });
    return () => {
      active = false;
    };
  }, []);

  const referencesById = useMemo(() => {
    const map: Record<string, YamlReferenceEntry> = {};
    if (paramsDoc?.references) {
      for (const ref of paramsDoc.references) {
        map[ref.id] = ref;
      }
    }
    return map;
  }, [paramsDoc]);

  const openProvenance = useCallback((id: string) => {
    setTraceStack([id]);
    // Also probe /api/provenance/:id in background to enrich if needed
    fetch(`/api/provenance/${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((remote: ProvenanceRecord | null) => {
        if (remote && remote.id) {
          setRecords((prev) => (prev[remote.id] ? prev : { ...prev, [remote.id]: remote }));
        }
      })
      .catch(() => undefined);
  }, []);

  const pushTraceProvenance = useCallback((id: string) => {
    setTraceStack((prev) => [...prev, id]);
  }, []);

  const popTraceProvenance = useCallback(() => {
    setTraceStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : []));
  }, []);

  const closeProvenance = useCallback(() => {
    setTraceStack([]);
  }, []);

  const runDomAuditScan = useCallback((): AuditScanReport => {
    const mainEl = document.querySelector('main');
    const provNodes = mainEl ? Array.from(mainEl.querySelectorAll('[data-prov]')) : [];
    const missingIds: string[] = [];
    for (const el of provNodes) {
      const id = el.getAttribute('data-prov');
      if (id && !records[id]) {
        missingIds.push(id);
      }
    }

    // Walk text nodes inside <main>, skipping anything already inside [data-prov], Plotly SVG internals, code blocks, or structural labels
    const unbadged: string[] = [];
    if (mainEl) {
      const walker = document.createTreeWalker(mainEl, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) {
        const text = node.textContent?.trim() ?? '';
        if (!text || !/\d/.test(text)) continue;
        const parent = node.parentElement;
        if (!parent) continue;
        if (
          parent.closest('[data-prov]') ||
          parent.closest('[data-prov-ignore="true"]') ||
          parent.closest('.js-plotly-plot') ||
          parent.closest('pre') ||
          parent.closest('code') ||
          parent.closest('.katex')
        ) {
          continue;
        }
        // Only flag numeric tokens that represent standalone measurements/values, ignoring pure UI numbering like "1." or "2."
        const cleaned = text.replace(/^\d+\.\s*/, '');
        if (/\d/.test(cleaned)) {
          unbadged.push(text.slice(0, 60));
        }
      }
    }

    const report: AuditScanReport = {
      totalProvElements: provNodes.length,
      missingRegistryCount: missingIds.length,
      unbadgedNumberStrings: unbadged.slice(0, 25),
      scannedAt: new Date().toISOString(),
    };
    setAuditReport(report);
    return report;
  }, [records]);

  const toggleAuditMode = useCallback(() => {
    setAuditMode((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => runDomAuditScan(), 60);
      }
      return next;
    });
  }, [runDomAuditScan]);

  // Re-run audit scan automatically when DOM updates while auditMode is on
  useEffect(() => {
    if (!auditMode) return;
    const timer = setTimeout(() => runDomAuditScan(), 150);
    return () => clearTimeout(timer);
  }, [auditMode, records, runDomAuditScan]);

  const exportActivePageProvenance = useCallback(
    (page: string, format: 'json' | 'csv') => {
      const mainEl = document.querySelector('main');
      const domIds = new Set<string>();
      if (mainEl) {
        mainEl.querySelectorAll('[data-prov]').forEach((el) => {
          const id = el.getAttribute('data-prov');
          if (id) domIds.add(id);
        });
      }

      const activeRecords = Object.values(records).filter(
        (r) => domIds.has(r.id) || r.page === page
      );
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');

      let content = '';
      let mime = 'application/json';
      let ext = 'json';

      if (format === 'json') {
        content = JSON.stringify(
          {
            exported_at: new Date().toISOString(),
            page,
            count: activeRecords.length,
            provenance: activeRecords,
            references: activeRecords
              .flatMap((r) => r.reference_ids)
              .filter((v, idx, arr) => arr.indexOf(v) === idx)
              .map((rid) => referencesById[rid])
              .filter(Boolean),
          },
          null,
          2
        );
      } else {
        mime = 'text/csv;charset=utf-8;';
        ext = 'csv';
        const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const header = [
          'id',
          'label',
          'value',
          'unit',
          'kind',
          'status',
          'source',
          'formula_latex',
          'code_ref',
          'reference_ids',
          'catatan',
        ];
        const rows = activeRecords.map((r) =>
          [
            r.id,
            r.label,
            r.value ?? '–',
            r.unit,
            r.kind,
            r.status,
            r.source ?? '',
            r.formula_latex,
            r.code_ref,
            r.reference_ids.join('; '),
            r.catatan,
          ]
            .map(esc)
            .join(',')
        );
        content = [header.join(','), ...rows].join('\n');
      }

      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sonora_provenance_${page}_${stamp}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },
    [records, referencesById]
  );

  const selectedId = traceStack.length > 0 ? traceStack[traceStack.length - 1] : null;

  return (
    <ProvenanceContext.Provider
      value={{
        paramsDoc,
        referencesById,
        records,
        registerRecords,
        selectedId,
        traceStack,
        openProvenance,
        pushTraceProvenance,
        popTraceProvenance,
        closeProvenance,
        auditMode,
        toggleAuditMode,
        auditReport,
        runDomAuditScan,
        exportActivePageProvenance,
      }}
    >
      {children}
    </ProvenanceContext.Provider>
  );
};

export function useProvenance(): ProvenanceContextValue {
  const ctx = useContext(ProvenanceContext);
  if (!ctx) {
    throw new Error('useProvenance must be used inside ProvenanceProvider');
  }
  return ctx;
}
