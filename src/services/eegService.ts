import {
  EegDataset,
  EegProcessingOutput,
  parseCsvOrJsonEeg,
  parseEdfBuffer,
  runOfflineEegFiltering,
} from '../dsp/eegOffline';
import { CsvParsePreview, FilterConfig } from '../types/sonora';
import { API_ENDPOINTS, getApiBaseUrl } from './api';

export function inspectCsvHeaders(filename: string, rawText: string): CsvParsePreview {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 34) {
    throw new Error('File CSV EEG harus berisi baris header dan minimal 32 baris sampel.');
  }
  const headers = lines[0].split(',').map((h) => h.trim()).filter(Boolean);
  if (headers.length === 0) {
    throw new Error('Header CSV tidak memiliki kolom valid.');
  }
  const timeMatch = headers.find((h) => /^(time|t|timestamp|waktu|sec)$/i.test(h)) ?? null;

  let inferredFs: number | null = null;
  if (timeMatch) {
    const tIdx = headers.indexOf(timeMatch);
    const row1 = lines[1]?.split(',');
    const row2 = lines[2]?.split(',');
    const t1 = Number(row1?.[tIdx]);
    const t2 = Number(row2?.[tIdx]);
    if (Number.isFinite(t1) && Number.isFinite(t2)) {
      const dt = t2 - t1;
      if (dt > 0.0002 && dt < 0.2) {
        inferredFs = Math.round(1 / dt);
      }
    }
  }

  return {
    filename,
    headers,
    rowCount: lines.length - 1,
    suggestedTimeCol: timeMatch,
    inferredFs,
    rawText,
  };
}

export function buildDatasetFromCsvMapping(
  preview: CsvParsePreview,
  timeCol: string | null,
  selectedChannelCols: string[],
  samplingRateHz: number
): EegDataset {
  if (selectedChannelCols.length === 0) {
    throw new Error('Pilih minimal satu kolom kanal EEG.');
  }

  const lines = preview.rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const headers = lines[0].split(',').map((h) => h.trim());
  const colIndices = selectedChannelCols.map((c) => headers.indexOf(c)).filter((idx) => idx >= 0);

  if (colIndices.length === 0) {
    throw new Error('Kolom kanal EEG yang dipilih tidak ditemukan di CSV.');
  }

  const lists: number[][] = selectedChannelCols.map(() => []);
  for (let r = 1; r < lines.length; r++) {
    const parts = lines[r].split(',');
    if (parts.length < headers.length) continue;
    for (let c = 0; c < colIndices.length; c++) {
      const val = Number(parts[colIndices[c]]);
      lists[c].push(Number.isFinite(val) ? val : 0);
    }
  }

  const totalSamples = lists[0].length;
  if (totalSamples < 32) {
    throw new Error('Jumlah baris numerik valid kurang dari 32 sampel.');
  }

  const channels: Record<string, Float32Array> = {};
  selectedChannelCols.forEach((name, idx) => {
    channels[name] = new Float32Array(lists[idx]);
  });

  const fs = Math.max(32, Math.min(4096, samplingRateHz));
  return {
    id: `eeg-csv-${Date.now()}`,
    name: preview.filename,
    source: 'Dataset EEG CSV (Unggahan Lokal)',
    format: 'CSV',
    samplingRateHz: fs,
    channelNames: selectedChannelCols,
    channels,
    durationSec: totalSamples / fs,
    totalSamples,
    preprocessingStatus: 'Raw',
    isSyntheticCalibration: false,
    metadata: {
      Format: 'CSV',
      Unit: 'µV (asumsi terkalibrasi)',
      TimeColumn: timeCol ?? 'Indeks sampel (tanpa kolom waktu)',
    },
  };
}

export async function uploadEegFile(file: File, fallbackFs = 256): Promise<{
  kind: 'csv-preview' | 'dataset' | 'backend-required';
  csvPreview?: CsvParsePreview;
  dataset?: EegDataset;
  message?: string;
}> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const text = await file.text();
    const csvPreview = inspectCsvHeaders(file.name, text);
    return { kind: 'csv-preview', csvPreview };
  }

  if (lower.endsWith('.json')) {
    const text = await file.text();
    const dataset = parseCsvOrJsonEeg(file.name, text, fallbackFs);
    return { kind: 'dataset', dataset };
  }

  if (lower.endsWith('.edf')) {
    const buf = await file.arrayBuffer();
    const dataset = parseEdfBuffer(buf, file.name);
    return { kind: 'dataset', dataset };
  }

  if (lower.endsWith('.bdf') || lower.endsWith('.fif')) {
    const base = getApiBaseUrl();
    if (base) {
      try {
        const form = new FormData();
        form.append('file', file);
        const res = await fetch(`${base}${API_ENDPOINTS.eegUpload}`, {
          method: 'POST',
          body: form,
        });
        if (res.ok) {
          const dataset = (await res.json()) as EegDataset;
          return { kind: 'dataset', dataset };
        }
      } catch {
        // Fall through to structured backend-required notice
      }
    }
    return {
      kind: 'backend-required',
      message: `Format ${lower.endsWith('.bdf') ? 'BDF' : 'FIF'} (${file.name}) memerlukan backend Python (FastAPI + MNE-Python) pada endpoint POST ${API_ENDPOINTS.eegUpload}. Untuk analisis langsung di browser, gunakan format .csv, .edf, atau .json.`,
    };
  }

  throw new Error('Format berkas tidak didukung. Gunakan .csv, .edf, .json, .bdf, atau .fif.');
}

export async function analyzeEegDataset(
  dataset: EegDataset,
  selectedChannels: string[],
  startSec: number,
  endSec: number,
  filterConfig: FilterConfig
): Promise<EegProcessingOutput> {
  return runOfflineEegFiltering(dataset, selectedChannels, startSec, endSec, filterConfig);
}
