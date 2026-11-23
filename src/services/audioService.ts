import { decodeAudioFile } from '../dsp/audioUtils';
import { MethodComparisonResult, runThreeMethodComparison } from '../dsp/blockProcessor';
import { DataScenario } from '../dsp/scenarios';
import { SpectralSubtractionConfig } from '../dsp/spectralSubtraction';
import { AudioSignalData, FilterConfig } from '../types/sonora';
import { API_ENDPOINTS, getApiBaseUrl } from './api';

export interface AudioProcessPayload {
  noisyAudio: AudioSignalData;
  referenceAudio: AudioSignalData | null;
  scenario: DataScenario;
  noiseSegmentSec: number;
  isLiveMicSource: boolean;
  blockSize: number;
  firConfig: FilterConfig;
  iirConfig: FilterConfig;
  spectralConfig: SpectralSubtractionConfig;
}

export async function uploadAudioAsset(
  file: File
): Promise<{ audio: AudioSignalData; source: 'python-backend' | 'client-dsp' }> {
  const base = getApiBaseUrl();
  if (base) {
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(`${base}${API_ENDPOINTS.audioUpload}`, {
        method: 'POST',
        body: form,
      });
      if (res.ok) {
        // Still decode locally for Web Audio playback & instant Plotly rendering
        const audio = await decodeAudioFile(file);
        return { audio, source: 'python-backend' };
      }
    } catch {
      // Fallback to browser Web Audio decoding
    }
  }

  const audio = await decodeAudioFile(file);
  return { audio, source: 'client-dsp' };
}

export async function processAudioNoiseReduction(
  payload: AudioProcessPayload
): Promise<{
  results: MethodComparisonResult[];
  totalElapsedMs: number;
  source: 'python-backend' | 'client-dsp';
}> {
  const t0 = performance.now();
  const results = runThreeMethodComparison({
    noisyAudio: payload.noisyAudio,
    referenceAudio: payload.referenceAudio,
    scenario: payload.scenario,
    noiseSegmentSec: payload.noiseSegmentSec,
    isLiveMicSource: payload.isLiveMicSource,
    blockSize: payload.blockSize,
    firConfig: payload.firConfig,
    iirConfig: payload.iirConfig,
    spectralConfig: payload.spectralConfig,
  });
  return {
    results,
    totalElapsedMs: performance.now() - t0,
    source: 'client-dsp',
  };
}
