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

  // Audio state — starts ready for real user upload/microphone (optional demo available on demand)
  const [scenario, setScenario] = useState<DataScenario>('B');
  const [syntheticNoiseKind, setSyntheticNoiseKind] = useState<SyntheticNoiseKind>('white');
  const [syntheticSnrDb, setSyntheticSnrDb] = useState<number>(10);
  const [noiseSegmentSec, setNoiseSegmentSec] = useState<number>(2.0);
  const [noisyAudio, setNoisyAudio] = useState<AudioSignalData | null>(null);
  const [referenceAudio, setReferenceAudio] = useState<AudioSignalData | null>(null);
  const [cleanBaseAudio, setCleanBaseAudio] = useState<AudioSignalData | null>(null);
  const [isLiveMicSource, setIsLiveMicSource] = useState<boolean>(false);

  const [activeAudioMethod, setActiveAudioMethod] = useState<'fir' | 'iir' | 'spectral'>('fir');
  const [blockSize, setBlockSize] = useState<number>(1024);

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
  const [statusText, setStatusText] = useState<string>('Siap · Unggah Audio / Rekam Mikrofon & Muat EEG');
  const prevOutUrlsRef = useRef<string[]>([]);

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

  const syncAudioConfigsToSignal = useCallback((audio: AudioSignalData) => {
    const fs = audio.sampleRate;
    const nyq = Math.floor(fs / 2);
    setFirConfig((prev) => {
      const c1 = Math.max(20, Math.min(prev.cutoffHz, Math.floor(nyq * 0.82)));
      const c2 = Math.max(c1 + 20, Math.min(prev.cutoffHighHz, Math.floor(nyq * 0.92)));
      return { ...prev, sampleRate: fs, cutoffHz: c1, cutoffHighHz: c2 };
    });
    setIirConfig((prev) => {
      const c1 = Math.max(20, Math.min(prev.cutoffHz, Math.floor(nyq * 0.82)));
      const c2 = Math.max(c1 + 20, Math.min(prev.cutoffHighHz, Math.floor(nyq * 0.92)));
      return { ...prev, sampleRate: fs, cutoffHz: c1, cutoffHighHz: c2 };
    });
    setNoiseSegmentSec((prev) => {
      const maxSeg = Math.max(0.2, Number((audio.durationSec * 0.65).toFixed(1)));
      return Math.min(prev, maxSeg);
    });
    setSpectralConfig((prev) => {
      const maxFrame =
        audio.samples.length >= 2048
          ? 2048
          : audio.samples.length >= 1024
            ? 1024
            : audio.samples.length >= 512
              ? 512
              : 256;
      const frameSize = (prev.frameSize > maxFrame ? maxFrame : prev.frameSize) as SpectralSubtractionConfig['frameSize'];
      return { ...prev, frameSize };
    });
  }, []);

  // Reactive live recomputation across all 3 methods whenever audio or filter parameters change (like Signal Laboratory)
  useEffect(() => {
    if (!noisyAudio || isRecording) {
      setAudioResults([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsRunningComparison(true);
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
        if (cancelled) {
          results.forEach((r) => URL.revokeObjectURL(r.outputAudio.blobUrl));
          return;
        }
        prevOutUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
        prevOutUrlsRef.current = results.map((r) => r.outputAudio.blobUrl);
        setAudioResults(results);
      } catch (err) {
        if (!cancelled) {
          setStatusText(err instanceof Error ? err.message : 'Galat saat memproses audio.');
        }
      } finally {
        if (!cancelled) setIsRunningComparison(false);
      }
    }, 160);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    noisyAudio,
    referenceAudio,
    scenario,
    noiseSegmentSec,
    isLiveMicSource,
    blockSize,
    firConfig,
    iirConfig,
    spectralConfig,
    isRecording,
  ]);

  // Clear relationship result if audio or EEG changes so stale results never remain
  useEffect(() => {
    if (!noisyAudio || !eegDataset) {
      setRelationshipResult(null);
    }
  }, [noisyAudio, eegDataset]);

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
    setScenario('B');
    setReferenceAudio(null);
    syncAudioConfigsToSignal(recorded);
    setStatusText(`Rekaman mikrofon aktif (${recorded.durationSec.toFixed(2)}s, ${fs} Hz).`);
  };

  const handleUploadNoisy = async (file: File) => {
    try {
      const { audio } = await uploadAudioAsset(file);
      setNoisyAudio(audio);
      setIsLiveMicSource(false);
      syncAudioConfigsToSignal(audio);
      if (scenario === 'A') {
        // Real uploaded audio defaults to Scenario B unless user explicitly chooses Scenario A synthetic noise injection or Scenario C pair
        setScenario('B');
        setCleanBaseAudio(audio);
        setReferenceAudio(null);
      } else if (scenario === 'B') {
        setReferenceAudio(null);
      }
      setStatusText(`Audio dimuat: ${audio.name} (${audio.sampleRate} Hz, ${audio.durationSec.toFixed(2)} s)`);
    } catch (err) {
      setStatusText(err instanceof Error ? err.message : 'Gagal membaca berkas audio.');
    }
  };

  const handleUploadReference = async (file: File) => {
    try {
      const { audio } = await uploadAudioAsset(file);
      setReferenceAudio(audio);
      setCleanBaseAudio(audio);
      if (scenario === 'B') {
        setScenario('C');
      }
      setStatusText(`Referensi bersih dimuat: ${audio.name}`);
    } catch (err) {
      setStatusText(err instanceof Error ? err.message : 'Gagal membaca referensi bersih.');
    }
  };

  const handleSelectScenario = (next: DataScenario) => {
    setScenario(next);
    if (next === 'A') {
      const base = noisyAudio && !noisyAudio.isDemoData ? noisyAudio : cleanBaseAudio;
      const pair = buildScenarioAPair(syntheticNoiseKind, syntheticSnrDb, base);
      setNoisyAudio(pair.noisy);
      setReferenceAudio(pair.cleanReference);
      setIsLiveMicSource(false);
      syncAudioConfigsToSignal(pair.noisy);
      setStatusText(
        base
          ? `Skenario A: ${base.name} + ${syntheticNoiseKind} (${syntheticSnrDb} dB)`
          : `Skenario A (DEMO DATA · ${syntheticNoiseKind}, ${syntheticSnrDb} dB)`
      );
    } else if (next === 'B') {
      if (!noisyAudio) {
        setReferenceAudio(null);
        setStatusText('Skenario B siap · Unggah audio atau rekam mikrofon');
        return;
      }
      if (noisyAudio.isDemoData) {
        const sampleB = buildScenarioBDemoSignal(noiseSegmentSec);
        setNoisyAudio(sampleB);
        syncAudioConfigsToSignal(sampleB);
      }
      setReferenceAudio(null);
      setStatusText('Skenario B aktif (tanpa referensi bersih)');
    } else {
      setStatusText('Skenario C aktif (unggah dua rekaman terselaraskan)');
    }
  };

  const handleApplyScenarioA = () => {
    const base = noisyAudio && !noisyAudio.isDemoData ? noisyAudio : cleanBaseAudio;
    const pair = buildScenarioAPair(syntheticNoiseKind, syntheticSnrDb, base);
    setScenario('A');
    setNoisyAudio(pair.noisy);
    setReferenceAudio(pair.cleanReference);
    setIsLiveMicSource(false);
    syncAudioConfigsToSignal(pair.noisy);
    if (syntheticNoiseKind === 'hum50') {
      setIirConfig((prev) => ({ ...prev, type: 'bandstop', cutoffHz: 45, cutoffHighHz: 65 }));
      setFirConfig((prev) => ({ ...prev, type: 'highpass', cutoffHz: 100 }));
    }
    setStatusText(`Sinyal uji Skenario A diterapkan (${syntheticNoiseKind}, ${syntheticSnrDb} dB).`);
  };

  const handleLoadDemoAudio = () => {
    const pair = buildScenarioAPair(syntheticNoiseKind, syntheticSnrDb, null);
    setScenario('A');
    setCleanBaseAudio(pair.cleanReference);
    setNoisyAudio(pair.noisy);
    setReferenceAudio(pair.cleanReference);
    setIsLiveMicSource(false);
    syncAudioConfigsToSignal(pair.noisy);
    setStatusText(`Contoh DEMO DATA Skenario A dimuat (${syntheticNoiseKind}, ${syntheticSnrDb} dB).`);
  };

  const handleClearAudio = () => {
    prevOutUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    prevOutUrlsRef.current = [];
    setNoisyAudio(null);
    setReferenceAudio(null);
    setCleanBaseAudio(null);
    setAudioResults([]);
    setIsLiveMicSource(false);
    setScenario('B');
    setStatusText('Input audio dibersihkan · Siap unggah berkas baru');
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
          prevOutUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
          prevOutUrlsRef.current = results.map((r) => r.outputAudio.blobUrl);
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

  const handleDatasetLoaded = useCallback((ds: EegDataset) => {
    const nyq = ds.samplingRateHz / 2;
    setEegDataset(ds);
    setEegOutput(null);
    setEegFocusChannel(ds.channelNames[0] ?? '');
    setEegFilterConfig((prev) => {
      const c1 = Math.max(0.5, Math.min(prev.cutoffHz, Math.max(1, nyq * 0.4)));
      const c2 = Math.max(c1 + 1, Math.min(prev.cutoffHighHz, Math.max(c1 + 2, nyq - 1)));
      return {
        ...prev,
        sampleRate: ds.samplingRateHz,
        cutoffHz: Number(c1.toFixed(1)),
        cutoffHighHz: Number(c2.toFixed(1)),
      };
    });
    setStatusText(`Dataset EEG dimuat: ${ds.name} (${ds.samplingRateHz} Hz, ${ds.channelNames.length} kanal)`);
  }, []);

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
              relationshipResult={relationshipResult}
              appMode={appMode}
              isLiveMicSource={isLiveMicSource}
              onUploadNoisy={handleUploadNoisy}
              onLoadDemoAudio={handleLoadDemoAudio}
              onLoadEegDataset={handleDatasetLoaded}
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
              blockSize={blockSize}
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
              onLoadDemoAudio={handleLoadDemoAudio}
              onClearAudio={handleClearAudio}
              onSelectScenario={handleSelectScenario}
              onChangeSyntheticNoise={setSyntheticNoiseKind}
              onChangeSyntheticSnr={setSyntheticSnrDb}
              onApplyScenarioA={handleApplyScenarioA}
              onChangeNoiseSegmentSec={setNoiseSegmentSec}
              onChangeBlockSize={setBlockSize}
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
              onLoadDataset={handleDatasetLoaded}
              onProcessedOutput={(out) => {
                setEegOutput(out);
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
              onLoadEegDataset={handleDatasetLoaded}
              onUploadAudioFallback={handleUploadNoisy}
              onNavigateToEeg={() => setActivePage('eeg')}
              onResultComputed={(res) => {
                setRelationshipResult(res);
              }}
            />
          )}

          {activePage === 'lab' && (
            <SignalLaboratory
              params={labParams}
              noisyAudio={noisyAudio}
              eegDataset={eegDataset}
              eegFocusChannel={eegFocusChannel}
              isDark={isDark}
              onUpdateParams={(patch) => setLabParams((prev) => ({ ...prev, ...patch }))}
              onNavigate={setActivePage}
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
              onChangeBlockSize={setBlockSize}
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
