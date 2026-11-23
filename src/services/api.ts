import { ApiHealthStatus } from '../types/sonora';

const DEFAULT_API_BASE =
  (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SONORA_API_URL || '';

export const API_ENDPOINTS = {
  health: '/api/health',
  audioUpload: '/api/audio/upload',
  audioProcess: '/api/audio/process',
  eegUpload: '/api/eeg/upload',
  eegAnalyze: '/api/eeg/analyze',
  relationshipAnalyze: '/api/relationship/analyze',
} as const;

export function getApiBaseUrl(): string {
  return DEFAULT_API_BASE.replace(/\/+$/, '');
}

export async function checkBackendHealth(): Promise<ApiHealthStatus> {
  const base = getApiBaseUrl();
  const checkedAt = new Date().toISOString();
  if (!base) {
    return {
      backendConnected: false,
      modeLabel: 'Frontend DSP Engine (Lokal Browser)',
      endpointUrl: 'Tidak ada VITE_SONORA_API_URL dikonfigurasi',
      checkedAt,
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`${base}${API_ENDPOINTS.health}`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return {
      backendConnected: true,
      modeLabel: 'Terhubung ke FastAPI Python Backend',
      endpointUrl: base,
      checkedAt,
    };
  } catch {
    return {
      backendConnected: false,
      modeLabel: 'Frontend DSP Engine (Fallback Lokal)',
      endpointUrl: base,
      checkedAt,
    };
  }
}

export async function postJsonWithFallback<TReq, TRes>(
  endpoint: string,
  payload: TReq,
  localCompute: () => TRes
): Promise<{ data: TRes; executionSource: 'python-backend' | 'client-dsp' }> {
  const base = getApiBaseUrl();
  if (base) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`${base}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as TRes;
        return { data: json, executionSource: 'python-backend' };
      }
    } catch {
      // Fallback gracefully to verified client-side DSP calculation
    }
  }
  return {
    data: localCompute(),
    executionSource: 'client-dsp',
  };
}
