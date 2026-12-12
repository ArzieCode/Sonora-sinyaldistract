export type NavPageId =
  | 'overview'
  | 'audio'
  | 'eeg'
  | 'relationship'
  | 'lab'
  | 'evaluation'
  | 'params'
  | 'docs';

export type NavSectionId = NavPageId;

export type AppMode = 'interpretation' | 'code';

export type FilterArchitecture = 'FIR' | 'IIR';
export type FilterType = 'lowpass' | 'highpass' | 'bandpass' | 'bandstop';
export type WindowType = 'hamming' | 'hann' | 'blackman';

export interface FilterConfig {
  architecture: FilterArchitecture;
  type: FilterType;
  cutoffHz: number;
  cutoffHighHz: number;
  order: number;
  sampleRate: number;
  windowType: WindowType;
  zeroPhase: boolean;
}

export interface ComplexNumber {
  re: number;
  im: number;
}

export interface FilterDesignResult {
  config: FilterConfig;
  b: number[];
  a: number[];
  zeros: ComplexNumber[];
  poles: ComplexNumber[];
  isStable: boolean;
  maxPoleMagnitude: number;
  frequencies: number[];
  magnitudeDb: number[];
  phaseDeg: number[];
  impulseResponse: number[];
  impulseTimeSamples: number[];
  differenceEquation: string;
}

export interface AudioSignalData {
  id: string;
  name: string;
  format: string;
  fileSizeBytes: number;
  durationSec: number;
  sampleRate: number;
  channels: number;
  samples: Float32Array;
  channelBuffers: Float32Array[];
  blobUrl: string;
  isDemoData: boolean;
  loadedAt: string;
}

export interface SignalMetrics {
  durationSec: number;
  sampleRate: number;
  channels: number;
  sampleCount: number;
  maxAmplitude: number;
  minAmplitude: number;
  rmsAmplitude: number;
  peakToPeak: number;
  crestFactor: number;
}

export interface ReferenceComparisonMetrics {
  hasReference: boolean;
  inputSnrDb: number | null;
  outputSnrDb: number | null;
  snrImprovementDb: number | null;
  mse: number | null;
  rmse: number | null;
  alignedSamples: number;
}

export interface LabPreferences {
  defaultSampleRate: number;
  defaultBlockSize: number;
  defaultFirOrder: number;
  defaultIirOrder: number;
  defaultFrameSize: 256 | 512 | 1024 | 2048;
  defaultOverlapRatio: 0.5 | 0.75;
  waveformDisplayMode: 'overlay' | 'individual';
  fftScale: 'linear' | 'log';
  spectrogramRangeMin: number;
  spectrogramRangeMax: number;
  showGrid: boolean;
  numericalPrecision: 2 | 3 | 4;
  channelHandling: 'mono-mix' | 'left-only';
}

export interface CsvParsePreview {
  filename: string;
  headers: string[];
  rowCount: number;
  suggestedTimeCol: string | null;
  inferredFs: number | null;
  rawText: string;
}

export interface RelationshipConfig {
  audioVersionLabel: string;
  eegChannel: string;
  trialIndex: number;
  hasTriggerAlignment: boolean;
  triggerOffsetSec: number;
  envelopeCutoffHz: number;
  maxLagMs: number;
  trfRidgeLambda: number;
  permutations: number;
}

export interface RelationshipAnalysisResult {
  sampleRateHz: number;
  alignedSamples: number;
  durationSec: number;
  timeSec: number[];
  audioEnvelope: number[];
  eegSignal: number[];
  lagsMs: number[];
  crossCorrelation: number[];
  peakCorrelation: number;
  peakLagMs: number;
  coherenceFreqsHz: number[];
  coherenceValues: number[];
  meanCoherenceLowBand: number;
  trfLagsMs: number[];
  trfWeights: number[];
  predictionScoreR: number;
  permutationPValue: number;
  hasTriggerAlignment: boolean;
  processingTimeMs: number;
}

export type LabTopicId =
  | 'sampling'
  | 'sinusoidal'
  | 'fourier'
  | 'filtering'
  | 'spectral-subtraction';

export interface SignalLabParams {
  topic: LabTopicId;
  sampleRateHz: number;
  freq1Hz: number;
  freq2Hz: number;
  amplitude: number;
  phaseRad: number;
  quantizationBits: number;
  noiseStd: number;
  filterArchitecture: FilterArchitecture;
  filterType: FilterType;
  cutoffHz: number;
  cutoffHighHz: number;
  filterOrder: number;
  subtractionAlpha: number;
}

export interface ApiHealthStatus {
  backendConnected: boolean;
  modeLabel: string;
  endpointUrl: string;
  checkedAt: string;
}

// Legacy compatibility types referenced by older helper files if left on disk
export type BrainwaveBandName = 'Delta' | 'Theta' | 'Alpha' | 'Beta' | 'Gamma';
export interface BandPowerSummary {
  band: BrainwaveBandName;
  rangeHz: string;
  minHz: number;
  maxHz: number;
  absolutePower: number;
  relativePowerPct: number;
}
export interface EegArtifactReport {
  lineNoiseRatioPct: number;
  highAmpArtifactEpochsPct: number;
  flatlineChannels: string[];
  usableDataPct: number;
  qualityNote: string;
}
export interface EegConditionData {
  conditionLabel: string;
  samplingRateHz: number;
  durationSec: number;
  channels: Record<string, number[]>;
  timeSec: number[];
  artifactReport: EegArtifactReport;
}
export interface EegSession {
  id: string;
  title: string;
  subtitle: string;
  createdAt: string;
  isSimulated: boolean;
  sourceLabel: string;
  participantCode: string;
  audioContextNote: string;
  conditionA: EegConditionData;
  conditionB: EegConditionData;
}
export interface ProcessingRunRecord {
  id: string;
  timestamp: string;
  audioFilename: string;
  referenceFilename: string | null;
  filterArchitecture: FilterArchitecture;
  filterType: FilterType;
  cutoffLabel: string;
  order: number;
  sampleRate: number;
  processingDurationMs: number;
  snrDb: number | null;
  snrImprovementDb: number | null;
  mse: number | null;
  rmse: number | null;
  status: 'Completed' | 'Failed';
  isDemoData: boolean;
  config: FilterConfig;
}
export interface SessionRunEntry {
  id: string;
  timestamp: string;
  datasetName: string;
  scenario: 'A' | 'B' | 'C';
  blockSize: number;
  sampleRate: number;
  bestSnrMethod: string;
  bestOutputSnrDb: number | null;
  snrIsEstimate: boolean;
  summaryRows: Array<{
    methodLabel: string;
    outputSnrDb: number | null;
    snrImprovementDb: number | null;
    mse: number | null;
    rmse: number | null;
    computePerBlockMs: number;
    status: string;
  }>;
}
