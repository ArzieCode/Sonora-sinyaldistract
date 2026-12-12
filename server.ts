import express from 'express';
import fs from 'fs';
import path from 'path';
import { load as loadYaml } from 'js-yaml';
import { createServer as createViteServer } from 'vite';
import type { ProvenanceRecord, ParamsYamlDocument } from './src/types/provenance.ts';

const ROOT_DIR = process.cwd();
const PARAMS_PATH = path.join(ROOT_DIR, 'params.yaml');

function loadParamsDocument(): ParamsYamlDocument {
  const raw = fs.readFileSync(PARAMS_PATH, 'utf-8');
  return loadYaml(raw) as ParamsYamlDocument;
}

function buildStaticProvenanceFromParams(doc: ParamsYamlDocument): Record<string, ProvenanceRecord> {
  const records: Record<string, ProvenanceRecord> = {};
  for (const p of doc.parameters) {
    records[p.id] = {
      id: p.id,
      label: p.label,
      value: typeof p.value === 'boolean' ? String(p.value) : p.value,
      unit: p.unit,
      kind: 'Parameter',
      formula_latex: `\\text{${p.label.replace(/[_\\{}]/g, ' ')}} = ${String(p.value)}\\;\\text{${p.unit}}`,
      inputs: [],
      steps: [
        `Dibaca dari berkas konfigurasi pusat params.yaml (id: ${p.id}).`,
        `Status parameter: ${p.status}.`,
      ],
      code_ref: p.code_ref,
      reference_ids: p.reference_ids,
      status: p.status,
      catatan: p.reason,
      source: 'params.yaml',
      timestamp: doc.updated_at,
    };
  }
  return records;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const provenanceStore = new Map<string, ProvenanceRecord>();

  const refreshParamRecords = () => {
    try {
      const doc = loadParamsDocument();
      const seeded = buildStaticProvenanceFromParams(doc);
      for (const [id, rec] of Object.entries(seeded)) {
        provenanceStore.set(id, rec);
      }
      return doc;
    } catch (err) {
      console.error('Failed to load params.yaml:', err);
      return null;
    }
  };

  refreshParamRecords();

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      engine: 'SONORA Express + Params/Provenance Registry',
      timestamp: new Date().toISOString(),
    });
  });

  // Centralized parameter & IEEE reference registry from params.yaml
  app.get('/api/params', (_req, res) => {
    const doc = refreshParamRecords();
    if (!doc) {
      res.status(500).json({ error: 'Gagal membaca params.yaml' });
      return;
    }
    res.json(doc);
  });

  // Sync runtime-computed provenance records from the client DSP engine so /api/provenance/:id resolves every ID
  app.post('/api/provenance/batch', (req, res) => {
    const items = Array.isArray(req.body?.records) ? (req.body.records as ProvenanceRecord[]) : [];
    for (const rec of items) {
      if (rec && typeof rec.id === 'string') {
        provenanceStore.set(rec.id, rec);
      }
    }
    res.json({ stored: items.length, total: provenanceStore.size });
  });

  // List all known provenance records
  app.get('/api/provenance', (_req, res) => {
    res.json({
      count: provenanceStore.size,
      records: Array.from(provenanceStore.values()),
    });
  });

  // Fetch single provenance record by ID
  app.get('/api/provenance/:id', (req, res) => {
    refreshParamRecords();
    const id = decodeURIComponent(req.params.id);
    const found = provenanceStore.get(id);
    if (!found) {
      res.status(404).json({
        error: `Provenance ID "${id}" belum tercatat atau belum dihitung pada sesi ini.`,
      });
      return;
    }
    res.json(found);
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SONORA server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SONORA server:', err);
  process.exit(1);
});
