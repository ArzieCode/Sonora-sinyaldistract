import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CodeModePanel } from './components/code-viewer/CodeModePanel';
import { InterpretationPanel } from './components/interpretation/InterpretationPanel';
import { Sidebar } from './components/layout/Sidebar';
import { TopHeader } from './components/layout/TopHeader';
import { AuditBanner } from './components/provenance/AuditBanner';
import { ProvenanceDrawer } from './components/provenance/ProvenanceDrawer';
import { ProvenanceProvider, useProvenance } from './context/ProvenanceContext';
import { encodeWavBlob } from './dsp/audioUtils';
import { MethodComparisonResult } from './dsp/blockProcessor';
import { EegDataset, EegProcessingOutput } from './dsp/eegOffline';
import { designDigitalFilter } from './dsp/filters';
import { computeAudioExtendedMetrics } from './dsp/metrics';
import { buildAudioInputProvenance, buildComparisonProvenance } from './dsp/provenance';
import {
  buildScenarioAPair,
  buildScenarioBDemoSignal,
  DataScenario,
  SyntheticNoiseKind,
} from './dsp/scenarios';
import { SpectralSubtractionConfig } from './dsp/spectralSubtraction';
import { AudioEEGRelationship } from './pages/AudioEEGRelationship';
import { AudioProcessing } from './pages/AudioProcessing';
import { Documentation } from './pages/Documentation';
import { EEGAnalysis } from './pages/EEGAnalysis';
import { Overview } from './pages/Overview';
import { ParametersAndReferences } from './pages/ParametersAndReferences';
import { PerformanceEvaluation } from './pages/PerformanceEvaluation';
import { SignalLaboratory } from './pages/SignalLaboratory';
import { processAudioNoiseReduction, uploadAudioAsset } from './services/audioService';
import {
  AppMode,
  AudioSignalData,
  FilterConfig,
  NavPageId,
  RelationshipAnalysisResult,
  SignalLabParams,
} from './types/sonora';

const PAGE_META: Record<NavPageId, { title: string; breadcrumb: string }> = {
  overview: { title: 'Ringkasan Laboratorium', breadcrumb: 'Overview' },
  audio: { title: 'Pemrosesan Audio Langsung', breadcrumb: 'Live Audio Processing' },
  eeg: { title: 'Analisis Sinyal EEG', breadcrumb: 'EEG Analysis' },
  relationship: { title: 'Eksplorasi Relasi Audio–EEG', breadcrumb: 'Audio–EEG Relationship' },
  lab: { title: 'Laboratorium Sinyal Interaktif', breadcrumb: 'Signal Laboratory' },
  evaluation: { title: 'Evaluasi Performa', breadcrumb: 'Performance Evaluation' },
  params: { title: 'Parameter dan Rujukan', breadcrumb: 'Parameter & References' },
  docs: { title: 'Dokumentasi & Arsitektur', breadcrumb: 'Documentation' },
};

function SonoraWorkbench() {
  const { registerRecords } = useProvenance();
  const [activePage, setActivePage] = useState<NavPageId>('overview');
  const [appMode, setAppMode] = useState<AppMode>('interpretation');
  const [isDark, setIsDark] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Audio state
  const [scenario, setScenario] = useState<DataScenario>('A');
  const [syntheticNoiseKind, setSyntheticNoiseKind] = useState<SyntheticNoiseKind>('white');
  const [syntheticSnrDb, setSyntheticSnrDb] = useState<number>(10);
  const [noiseSegmentSec, setNoiseSegmentSec] = useState<number>(2.0);
  const [noisyAudio, setNoisyAudio] = useState<AudioSignalData | null>(null);
  const [referenceAudio, setReferenceAudio] = useState<AudioSignalData | null>(null);
  const [cleanBaseAudio, setCleanBaseAudio] = useState<AudioSignalData | null>(null);
  const [isLiveMicSource, setIsLiveMicSource] = useState<boolean>(false);

  const [activeAudioMethod, setActiveAudioMethod] = useState<'fir' | 'iir' | 'spectral'>('fir');
  const [blockSize] = useState<number>(1024);

  const [firConfig, setFirConfig] = useState<FilterConfig>({
    architecture: 'FIR',
    type: 'lowpass',
    cutoffHz: 1200,
    cutoffHighHz: 3400,
    order: 48,
    sampleRate: 16000,
    windowType: 'hamming',
    zeroPhase: true,
  });

  const [iirConfig, setIirConfig] = useState<FilterConfig>({
    architecture: 'IIR',
    type: 'bandpass',
    cutoffHz: 120,
    cutoffHighHz: 1400,
    order: 4,
    sampleRate: 16000,
    windowType: 'hann',
    zeroPhase: true,
  });

  const [spectralConfig, setSpectralConfig] = useState<SpectralSubtractionConfig>({
    frameSize: 512,
    overlapRatio: 0.5,
    subtractionFactor: 1.8,
    noiseSource: 'initial-segment',
    noiseSegmentSec: 2.0,
  });

  const [audioResults, setAudioResults] = useState<MethodComparisonResult[]>([]);
  const [isRunningComparison, setIsRunningComparison] = useState<boolean>(false);
  const [statusText, setStatusText] = useState<string>('Siap · DEMO DATA Skenario A dimuat');

  // Microphone recording state
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingDurationSec, setRecordingDurationSec] = useState<number>(0);
  const [micLevelDb, setMicLevelDb] = useState<number>(-96);
  const [micLevelPct, setMicLevelPct] = useState<number>(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const micChunksRef = useRef<Float32Array[]>([]);
  const micRafRef = useRef<number | null>(null);
  const micStartRef = useRef<number>(0);

  // EEG state (offline secondary module)
  const [eegDataset, setEegDataset] = useState<EegDataset | null>(null);
  const [eegOutput, setEegOutput] = useState<EegProcessingOutput | null>(null);
  const [eegFocusChannel, setEegFocusChannel] = useState<string>('');
  const [eegFilterConfig, setEegFilterConfig] = useState<FilterConfig>({
    architecture: 'IIR',
    type: 'bandpass',
    cutoffHz: 1,
    cutoffHighHz: 40,
    order: 4,
    sampleRate: 256,
    windowType: 'hamming',
    zeroPhase: true,
  });

  // Audio-EEG relationship state
  const [relationshipResult, setRelationshipResult] =
    useState<RelationshipAnalysisResult | null>(null);

  // Interactive Signal Lab state
  const [labParams, setLabParams] = useState<SignalLabParams>({
    topic: 'filtering',
    sampleRateHz: 1000,
    freq1Hz: 40,
    freq2Hz: 260,
    amplitude: 0.8,
    phaseRad: 0,
    quantizationBits: 8,
    noiseStd: 0.25,
    filterArchitecture: 'FIR',
    filterType: 'lowpass',
    cutoffHz: 120,
    cutoffHighHz: 300,
    filterOrder: 32,
    subtractionAlpha: 1.5,
  });

  // Initialize deterministic Scenario A demo signal on mount
  useEffect(() => {
    const initial = buildScenarioAPair('white', 10);
    setNoisyAudio(initial.noisy);
    setReferenceAudio(initial.cleanReference);
    setCleanBaseAudio(initial.cleanReference);
  }, []);

  const globalAudioExtMetrics = useMemo(
    () => (noisyAudio ? computeAudioExtendedMetrics(noisyAudio.samples, noisyAudio.sampleRate) : null),
    [noisyAudio]
  );

  const globalIirMaxPole = useMemo(
    () =>
      designDigitalFilter({
        ...iirConfig,
        architecture: 'IIR',
        sampleRate: noisyAudio?.sampleRate ?? iirConfig.sampleRate,
      }).maxPoleMagnitude,
    [iirConfig, noisyAudio?.sampleRate]
  );

  useEffect(() => {
    const audioRecs = buildAudioInputProvenance(
      noisyAudio,
      globalAudioExtMetrics,
      isLiveMicSource,
      micLevelDb,
      micLevelPct,
      recordingDurationSec,
      isRecording,
      scenario,
      syntheticSnrDb,
      noiseSegmentSec,
      firConfig,
      iirConfig,
      spectralConfig
    );
    const compRecs = buildComparisonProvenance(
      audioResults,
      noisyAudio,
      referenceAudio,
      scenario,
      blockSize,
      noiseSegmentSec,
      globalIirMaxPole
    );
    registerRecords([...audioRecs, ...compRecs]);
  }, [
    noisyAudio,
    globalAudioExtMetrics,
    isLiveMicSource,
    micLevelDb,
    micLevelPct,
    recordingDurationSec,
    isRecording,
    scenario,
    syntheticSnrDb,
    noiseSegmentSec,
    firConfig,
    iirConfig,
    spectralConfig,
    audioResults,
    referenceAudio,
    blockSize,
    globalIirMaxPole,
    registerRecords,
  ]);

  const syncSampleRateConfigs = useCallback((fs: number) => {
    const nyq = Math.floor(fs / 2);
    setFirConfig((prev) => ({
      ...prev,
      sampleRate: fs,
      cutoffHz: Math.min(prev.cutoffHz, Math.floor(nyq * 0.85)),
      cutoffHighHz: Math.min(prev.cutoffHighHz, Math.floor(nyq * 0.92)),
    }));
    setIirConfig((prev) => ({
      ...prev,
      sampleRate: fs,
      cutoffHz: Math.min(prev.cutoffHz, Math.floor(nyq * 0.85)),
      cutoffHighHz: Math.min(prev.cutoffHighHz, Math.floor(nyq * 0.92)),
    }));
  }, []);

  const handleStartRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusText('Browser tidak mendukung perekaman mikrofon MediaDevices.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      const processor = ctx.createScriptProcessor(2048, 1, 1);

      micChunksRef.current = [];
      processor.onaudioprocess = (ev) => {
        micChunksRef.current.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
      };
      source.connect(analyser);
      analyser.connect(processor);
      processor.connect(ctx.destination);

      micStreamRef.current = stream;
      micCtxRef.current = ctx;
      micStartRef.current = performance.now();
      setIsRecording(true);
      setAudioResults([]);
      setStatusText(`Merekam mikrofon pada ${ctx.sampleRate} Hz…`);

      const timeBuf = new Float32Array(analyser.fftSize);
      const tick = () => {
        analyser.getFloatTimeDomainData(timeBuf);
        let sumSq = 0;
        for (let i = 0; i < timeBuf.length; i++) sumSq += timeBuf[i] * timeBuf[i];
        const rms = Math.sqrt(sumSq / timeBuf.length);
        const db = 20 * Math.log10(Math.max(rms, 1e-5));
        setMicLevelDb(db);
        setMicLevelPct(Math.max(0, Math.min(100, ((db + 60) / 60) * 100)));
        setRecordingDurationSec((performance.now() - micStartRef.current) / 1000);
        micRafRef.current = requestAnimationFrame(tick);
      };
      micRafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      setStatusText(
        err instanceof Error ? `Galat mikrofon: ${err.message}` : 'Izin mikrofon ditolak.'
      );
    }
  };

  const handleStopRecording = async () => {
    if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
    const stream = micStreamRef.current;
    const ctx = micCtxRef.current;
    const fs = ctx?.sampleRate ?? 44100;

    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (ctx) await ctx.close().catch(() => undefined);

    const chunks = micChunksRef.current;
    const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
    const combined = new Float32Array(totalLen);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.length;
    }

    setIsRecording(false);
    setMicLevelDb(-96);
    setMicLevelPct(0);

    if (totalLen < 256) {
      setStatusText('Rekaman terlalu singkat. Rekam minimal 0,5 detik.');
      return;
    }

    const wavBlob = encodeWavBlob([combined], fs);
    const recorded: AudioSignalData = {
      id: `mic-${Date.now()}`,
      name: `rekaman_mikrofon_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.wav`,
      format: 'WAV',
      fileSizeBytes: wavBlob.size,
      durationSec: totalLen / fs,
      sampleRate: fs,
      channels: 1,
      samples: combined,
      channelBuffers: [combined],
      blobUrl: URL.createObjectURL(wavBlob),
      isDemoData: false,
      loadedAt: new Date().toISOString(),
    };

    setNoisyAudio(recorded);
    setIsLiveMicSource(true);
    if (scenario === 'A') {
      setScenario('B');
      setReferenceAudio(null);
    }
    syncSampleRateConfigs(fs);
    setStatusText(`Rekaman mikrofon siap (${recorded.durationSec.toFixed(2)}s, ${fs} Hz).`);
  };

  const handleUploadNoisy = async (file: File) => {
    try {
      const { audio } = await uploadAudioAsset(file);
      setNoisyAudio(audio);
      setIsLiveMicSource(false);
      setAudioResults([]);
      syncSampleRateConfigs(audio.sampleRate);
      if (scenario === 'A') {
        setCleanBaseAudio(audio);
        setReferenceAudio(audio);
      }
      setStatusText(`Audio dimuat: ${audio.name} (${audio.sampleRate} Hz)`);
    } catch (err) {
      setStatusText(err instanceof Error ? err.message : 'Gagal membaca berkas audio.');
    }
  };

  const handleUploadReference = async (file: File) => {
    try {
      const { audio } = await uploadAudioAsset(file);
      setReferenceAudio(audio);
      setAudioResults([]);
      setStatusText(`Referensi bersih dimuat: ${audio.name}`);
    } catch (err) {
      setStatusText(err instanceof Error ? err.message : 'Gagal membaca referensi bersih.');
    }
  };

  const handleSelectScenario = (next: DataScenario) => {
    setScenario(next);
    setAudioResults([]);
    if (next === 'A') {
      const pair = buildScenarioAPair(syntheticNoiseKind, syntheticSnrDb, cleanBaseAudio);
      setNoisyAudio(pair.noisy);
      setReferenceAudio(pair.cleanReference);
      setIsLiveMicSource(false);
      syncSampleRateConfigs(pair.noisy.sampleRate);
      setStatusText(`Skenario A (DEMO DATA · ${syntheticNoiseKind}, ${syntheticSnrDb} dB)`);
    } else if (next === 'B') {
      if (noisyAudio?.isDemoData) {
        const sampleB = buildScenarioBDemoSignal(noiseSegmentSec);
        setNoisyAudio(sampleB);
        syncSampleRateConfigs(sampleB.sampleRate);
      }
      setReferenceAudio(null);
      setStatusText('Skenario B aktif (tanpa referensi bersih)');
    } else {
      setStatusText('Skenario C aktif (unggah dua rekaman terselaraskan)');
    }
  };

  const handleApplyScenarioA = () => {
    const pair = buildScenarioAPair(syntheticNoiseKind, syntheticSnrDb, cleanBaseAudio);
    setNoisyAudio(pair.noisy);
    setReferenceAudio(pair.cleanReference);
    setIsLiveMicSource(false);
    setAudioResults([]);
    syncSampleRateConfigs(pair.noisy.sampleRate);
    if (syntheticNoiseKind === 'hum50') {
      setIirConfig((prev) => ({ ...prev, type: 'bandstop', cutoffHz: 45, cutoffHighHz: 65 }));
      setFirConfig((prev) => ({ ...prev, type: 'highpass', cutoffHz: 100 }));
    }
    setStatusText(`Sinyal uji Skenario A diterapkan (${syntheticNoiseKind}, ${syntheticSnrDb} dB).`);
  };

  const handleRunAudioProcessing = async () => {
    if (!noisyAudio) return;
    setIsRunningComparison(true);
    setStatusText('Memproses FIR, IIR Butterworth, dan Spectral Subtraction…');

    requestAnimationFrame(() => {
      setTimeout(async () => {
        try {
          const { results } = await processAudioNoiseReduction({
            noisyAudio,
            referenceAudio,
            scenario,
            noiseSegmentSec,
            isLiveMicSource,
            blockSize,
            firConfig,
            iirConfig,
            spectralConfig,
          });
          setAudioResults(results);
          setStatusText(`Selesai memproses ${noisyAudio.name} (3 metode).`);
        } catch (err) {
          setStatusText(err instanceof Error ? err.message : 'Galat saat memproses audio.');
        } finally {
          setIsRunningComparison(false);
        }
      }, 15);
    });
  };

  const meta = PAGE_META[activePage];

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-[var(--bg)] text-[var(--text-primary)]">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader
          activePage={activePage}
          pageTitle={meta.title}
          breadcrumb={meta.breadcrumb}
          processingStatus={statusText}
          isProcessing={isRunningComparison || isRecording}
          appMode={appMode}
          onChangeMode={setAppMode}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full min-w-0 max-w-[1380px] flex-1 space-y-6 px-3.5 py-4 sm:p-6">
          <AuditBanner activePage={activePage} />

          {activePage === 'overview' && (
            <Overview
              noisyAudio={noisyAudio}
              eegDataset={eegDataset}
              audioResults={audioResults}
              appMode={appMode}
              isLiveMicSource={isLiveMicSource}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'audio' && (
            <AudioProcessing
              noisyAudio={noisyAudio}
              referenceAudio={referenceAudio}
              results={audioResults}
              activeMethod={activeAudioMethod}
              onChangeActiveMethod={setActiveAudioMethod}
              scenario={scenario}
              syntheticNoiseKind={syntheticNoiseKind}
              syntheticSnrDb={syntheticSnrDb}
              noiseSegmentSec={noiseSegmentSec}
              isRecording={isRecording}
              recordingDurationSec={recordingDurationSec}
              micLevelDb={micLevelDb}
              micLevelPct={micLevelPct}
              isRunningComparison={isRunningComparison}
              firConfig={firConfig}
              iirConfig={iirConfig}
              spectralConfig={spectralConfig}
              isDark={isDark}
              onStartRecording={handleStartRecording}
              onStopRecording={handleStopRecording}
              onUploadNoisy={handleUploadNoisy}
              onUploadReference={handleUploadReference}
              onSelectScenario={handleSelectScenario}
              onChangeSyntheticNoise={setSyntheticNoiseKind}
              onChangeSyntheticSnr={setSyntheticSnrDb}
              onApplyScenarioA={handleApplyScenarioA}
              onChangeNoiseSegmentSec={setNoiseSegmentSec}
              onUpdateFir={(patch) => setFirConfig((prev) => ({ ...prev, ...patch }))}
              onUpdateIir={(patch) => setIirConfig((prev) => ({ ...prev, ...patch }))}
              onUpdateSpectral={(patch) => setSpectralConfig((prev) => ({ ...prev, ...patch }))}
              onRunProcessing={handleRunAudioProcessing}
            />
          )}

          {activePage === 'eeg' && (
            <EEGAnalysis
              dataset={eegDataset}
              eegOutput={eegOutput}
              focusChannel={eegFocusChannel}
              filterConfig={eegFilterConfig}
              isDark={isDark}
              onSelectFocusChannel={setEegFocusChannel}
              onUpdateFilterConfig={(patch) =>
                setEegFilterConfig((prev) => ({ ...prev, ...patch }))
              }
              onLoadDataset={(ds) => {
                setEegDataset(ds);
                setEegOutput(null);
                setEegFocusChannel(ds.channelNames[0] ?? '');
                setStatusText(`Dataset EEG dimuat: ${ds.name} (${ds.samplingRateHz} Hz)`);
              }}
              onProcessedOutput={(out) => {
                setEegOutput(out);
                setStatusText(`Analisis EEG offline selesai (${out.evaluationRows.length} kanal).`);
              }}
            />
          )}

          {activePage === 'relationship' && (
            <AudioEEGRelationship
              noisyAudio={noisyAudio}
              audioResults={audioResults}
              eegDataset={eegDataset}
              relationshipResult={relationshipResult}
              isDark={isDark}
              onResultComputed={(res) => {
                setRelationshipResult(res);
                setStatusText(
                  `Relasi Audio–EEG dihitung (r puncak = ${res.peakCorrelation.toFixed(3)}, lag ${res.peakLagMs.toFixed(1)} ms).`
                );
              }}
            />
          )}

          {activePage === 'lab' && (
            <SignalLaboratory
              params={labParams}
              isDark={isDark}
              onUpdateParams={(patch) => setLabParams((prev) => ({ ...prev, ...patch }))}
            />
          )}

          {activePage === 'evaluation' && (
            <PerformanceEvaluation
              noisyAudio={noisyAudio}
              referenceAudio={referenceAudio}
              scenario={scenario}
              blockSize={blockSize}
              results={audioResults}
              isRunning={isRunningComparison}
              isDark={isDark}
              onRunComparison={handleRunAudioProcessing}
            />
          )}

          {activePage === 'params' && <ParametersAndReferences />}

          {activePage === 'docs' && <Documentation />}

          {/* TWO APPLICATION MODES: INTERPRETATION MODE vs CODE MODE */}
          {activePage !== 'params' && (
            appMode === 'interpretation' ? (
              <InterpretationPanel
                context={{
                  activePage,
                  activeAudioMethod,
                  noisyAudio,
                  referenceAudio,
                  audioResults,
                  firConfig,
                  iirConfig,
                  eegDataset,
                  eegOutput,
                  eegFocusChannel: eegFocusChannel || eegDataset?.channelNames[0] || 'O1',
                  relationshipResult,
                  labParams,
                }}
              />
            ) : (
              <CodeModePanel
                activePage={activePage}
                activeAudioMethod={activeAudioMethod}
                sampleRate={noisyAudio?.sampleRate ?? 16000}
                firConfig={firConfig}
                iirConfig={iirConfig}
                eegFilterConfig={eegFilterConfig}
                eegChannel={eegFocusChannel || eegDataset?.channelNames[0] || 'O1'}
                labParams={labParams}
              />
            )
          )}
        </main>
      </div>

      <ProvenanceDrawer />
    </div>
  );
}

export default function App() {
  return (
    <ProvenanceProvider>
      <SonoraWorkbench />
    </ProvenanceProvider>
  );
}
