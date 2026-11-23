import { runAudioEegRelationshipAnalysis } from '../dsp/relationship';
import { RelationshipAnalysisResult, RelationshipConfig } from '../types/sonora';
import { API_ENDPOINTS, postJsonWithFallback } from './api';

export async function analyzeAudioEegRelationship(
  audioSamples: Float32Array,
  audioSampleRate: number,
  eegChannelSamples: Float32Array,
  eegSampleRate: number,
  config: RelationshipConfig
): Promise<{
  result: RelationshipAnalysisResult;
  source: 'python-backend' | 'client-dsp';
}> {
  const { data, executionSource } = await postJsonWithFallback(
    API_ENDPOINTS.relationshipAnalyze,
    {
      audioSampleRate,
      eegSampleRate,
      config,
      sampleCountAudio: audioSamples.length,
      sampleCountEeg: eegChannelSamples.length,
    },
    () =>
      runAudioEegRelationshipAnalysis(
        audioSamples,
        audioSampleRate,
        eegChannelSamples,
        eegSampleRate,
        config
      )
  );

  return { result: data, source: executionSource };
}
