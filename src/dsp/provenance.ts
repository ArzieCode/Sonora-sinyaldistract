import { MethodComparisonResult } from './blockProcessor';
import { EegDataset, EegProcessingOutput } from './eegOffline';
import { AudioExtendedMetrics } from './metrics';
import { DataScenario } from './scenarios';
import { SpectralSubtractionConfig } from './spectralSubtraction';
import {
  AudioSignalData,
  FilterConfig,
  RelationshipAnalysisResult,
  RelationshipConfig,
  SignalLabParams,
} from '../types/sonora';
import {
  ParamsYamlDocument,
  ProvenanceKind,
  ProvenanceRecord,
} from '../types/provenance';

/**
 * Lightweight provenance wrapper helper around any DSP metric or parameter.
 */
export function wrapWithProvenance(record: ProvenanceRecord): ProvenanceRecord {
  return {
    ...record,
    timestamp: record.timestamp ?? new Date().toISOString(),
  };
}

export function buildParameterProvenanceFromYaml(
  doc: ParamsYamlDocument
): ProvenanceRecord[] {
  return doc.parameters.map((p) =>
    wrapWithProvenance({
      id: p.id,
      label: p.label,
      value: typeof p.value === 'boolean' ? String(p.value) : p.value,
      unit: p.unit,
      kind: 'Parameter',
      formula_latex: `\\text{${p.label.replace(/[_\\{}%]/g, ' ')}} = ${String(p.value)}\\;\\text{${p.unit.replace(/[_\\{}%]/g, ' ')}}`,
      inputs: [],
      steps: [
        `Nilai diambil dari registri pusat params.yaml (${p.id}).`,
        `Status saat ini: ${p.status}.`,
      ],
      code_ref: p.code_ref,
      reference_ids: p.reference_ids,
      status: p.status,
      catatan: p.reason,
      source: 'params.yaml',
      timestamp: doc.updated_at,
      page: 'params',
    })
  );
}

export function buildAudioInputProvenance(
  audio: AudioSignalData | null,
  ext: AudioExtendedMetrics | null,
  isLiveMic: boolean,
  micLevelDb: number,
  micLevelPct: number,
  recordingDurationSec: number,
  isRecording: boolean,
  scenario: DataScenario,
  syntheticSnrDb: number,
  noiseSegmentSec: number,
  firConfig: FilterConfig,
  iirConfig: FilterConfig,
  spectralConfig: SpectralSubtractionConfig
): ProvenanceRecord[] {
  const records: ProvenanceRecord[] = [];
  const sourceLabel = isLiveMic
    ? 'Mikrofon Laptop (Web Audio MediaStream API)'
    : audio?.isDemoData
      ? 'Generator Sinyal Sintetis SONORA (DEMO)'
      : audio
        ? `Berkas Lokal: ${audio.name}`
        : 'Belum ada sumber audio';

  const baseKind: ProvenanceKind = !audio
    ? 'Parameter'
    : audio.isDemoData
      ? 'DEMO'
      : 'Terukur';

  records.push(
    wrapWithProvenance({
      id: 'audio.input.sample_rate',
      label: 'Frekuensi Cuplik Audio (Fs)',
      value: audio ? audio.sampleRate : null,
      unit: 'Hz',
      kind: baseKind,
      formula_latex: 'F_s = \\frac{1}{T_s}',
      inputs: [],
      steps: audio
        ? [
            audio.isDemoData
              ? `Sinyal demo dibangkitkan pada Fs = ${audio.sampleRate} Hz (mengacu param.audio.default_fs).`
              : isLiveMic
                ? `AudioContext.sampleRate dari perangkat mikrofon laptop terbaca sebesar ${audio.sampleRate} Hz.`
                : `Header WAV / Web Audio decodeAudioData membaca sampleRate = ${audio.sampleRate} Hz.`,
          ]
        : ['Menunggu berkas audio atau rekaman mikrofon laptop.'],
      code_ref: isLiveMic
        ? 'src/App.tsx::handleStartRecording'
        : audio?.isDemoData
          ? 'src/dsp/scenarios.ts::buildScenarioAPair'
          : 'src/dsp/audioUtils.ts::decodeAudioFile',
      reference_ids: ['ref_11'],
      status: audio ? 'tervalidasi' : 'menunggu_data',
      catatan: audio?.isDemoData
        ? 'Menggunakan data contoh sintetis (DEMO DATA), bukan rekaman mikrofon atau berkas nyata.'
        : 'Sampling rate aktual yang dilaporkan oleh perangkat keras audio atau header berkas.',
      source: sourceLabel,
      page: 'audio',
    })
  );

  records.push(
    wrapWithProvenance({
      id: 'audio.input.sample_count',
      label: 'Jumlah Sampel Audio (N)',
      value: audio ? audio.samples.length : null,
      unit: 'sampel',
      kind: baseKind,
      formula_latex: 'N = \\text{length}(x[n])',
      inputs: [],
      steps: audio
        ? [`Buffer mono/rata-rata kanal berisi N = ${audio.samples.length} sampel Float32.`]
        : ['Belum ada sampel audio.'],
      code_ref: 'src/dsp/metrics.ts::computeSignalMetrics',
      reference_ids: ['ref_11'],
      status: audio ? 'tervalidasi' : 'menunggu_data',
      catatan: 'Jumlah sampel diskrit total yang tersimpan dalam buffer kanal aktif.',
      source: sourceLabel,
      page: 'audio',
    })
  );

  records.push(
    wrapWithProvenance({
      id: 'audio.input.channels',
      label: 'Jumlah Kanal Audio',
      value: audio ? audio.channels : null,
      unit: 'kanal',
      kind: baseKind,
      formula_latex: 'C = \\text{channelBuffers}.\\text{length}',
      inputs: [],
      steps: audio
        ? [`Jumlah kanal pada sinyal aktif: ${audio.channels} kanal.`]
        : ['Belum ada audio.'],
      code_ref: 'src/dsp/audioUtils.ts::decodeAudioFile',
      reference_ids: ['ref_10'],
      status: audio ? 'tervalidasi' : 'menunggu_data',
      catatan: 'Mikrofon laptop direkam mono (1 kanal); berkas unggahan mengikuti kanal asli.',
      source: sourceLabel,
      page: 'audio',
    })
  );

  records.push(
    wrapWithProvenance({
      id: 'audio.input.duration',
      label: 'Durasi Rekaman Audio (T)',
      value: audio ? Number(audio.durationSec.toFixed(4)) : null,
      unit: 's',
      kind: audio?.isDemoData ? 'DEMO' : 'Dihitung',
      formula_latex: 'T = \\frac{N}{F_s}',
      inputs: [
        {
          id: 'audio.input.sample_count',
          label: 'Jumlah Sampel (N)',
          value: audio ? audio.samples.length : null,
          unit: 'sampel',
          kind: baseKind,
          source: sourceLabel,
        },
        {
          id: 'audio.input.sample_rate',
          label: 'Frekuensi Cuplik (Fs)',
          value: audio ? audio.sampleRate : null,
          unit: 'Hz',
          kind: baseKind,
          source: sourceLabel,
        },
      ],
      steps: audio
        ? [
            `N = ${audio.samples.length} sampel, Fs = ${audio.sampleRate} Hz`,
            `T = ${audio.samples.length} / ${audio.sampleRate} = ${audio.durationSec.toFixed(4)} s`,
          ]
        : ['Belum ada audio aktif.'],
      code_ref: 'src/dsp/metrics.ts::computeSignalMetrics',
      reference_ids: ['ref_11'],
      status: audio ? 'tervalidasi' : 'menunggu_data',
      catatan: 'Durasi fisik dihitung langsung dari rasio jumlah sampel terhadap frekuensi cuplik.',
      source: sourceLabel,
      page: 'audio',
    })
  );

  // Mic live level
  records.push(
    wrapWithProvenance({
      id: 'audio.mic.level_dbfs',
      label: 'Level Masukan Mikrofon Live (dBFS)',
      value: isRecording ? Number(micLevelDb.toFixed(2)) : null,
      unit: 'dBFS',
      kind: isRecording ? 'Dihitung' : 'Terukur',
      formula_latex:
        'L_{\\text{dBFS}} = 20 \\cdot \\log_{10}\\!\\left(\\frac{\\text{RMS}(x_{\\text{frame}})}{1.0}\\right),\\quad \\text{RMS} = \\sqrt{\\frac{1}{N}\\sum_{n=0}^{N-1} x[n]^2}',
      inputs: [
        {
          label: 'Skala Penuh Digital (Full Scale)',
          value: 1.0,
          unit: 'FS',
          kind: 'Rujukan',
          source: 'Standar AES17-2020',
        },
        {
          label: 'Persentase Meter Visual',
          value: isRecording ? Number(micLevelPct.toFixed(1)) : 0,
          unit: '%',
          kind: 'Dihitung',
        },
      ],
      steps: isRecording
        ? [
            `AnalyserNode (fftSize = 1024) membaca frame waktu langsung dari mikrofon laptop.`,
            `RMS frame dihitung dan dikonversi relatif terhadap full-scale 1,0: 20·log10(RMS / 1,0) = ${micLevelDb.toFixed(1)} dBFS.`,
          ]
        : ['Mikrofon sedang tidak merekam; nilai dBFS aktif hanya saat tombol Rekam Mikrofon berjalan.'],
      code_ref: 'src/App.tsx::handleStartRecording',
      reference_ids: ['ref_10'],
      status: isRecording ? 'aktif' : 'menunggu_rekaman',
      catatan: 'Input audio live hanya berasal dari mikrofon laptop via navigator.mediaDevices.getUserMedia.',
      source: 'Mikrofon Laptop (AnalyserNode)',
      page: 'audio',
    })
  );

  records.push(
    wrapWithProvenance({
      id: 'audio.mic.recording_duration',
      label: 'Durasi Perekaman Berjalan',
      value: isRecording ? Number(recordingDurationSec.toFixed(2)) : 0,
      unit: 's',
      kind: 'Terukur',
      formula_latex: 'T_{\\text{rec}} = \\frac{t_{\\text{now}} - t_{\\text{start}}}{1000}',
      inputs: [],
      steps: [`Selisih timer resolusi tinggi performance.now() sejak stream mikrofon dimulai: ${recordingDurationSec.toFixed(2)} s.`],
      code_ref: 'src/App.tsx::handleStartRecording',
      reference_ids: ['ref_10'],
      status: isRecording ? 'aktif' : 'siap',
      catatan: 'Waktu nyata yang terukur selama pengambilan data mikrofon laptop.',
      source: 'Mikrofon Laptop',
      page: 'audio',
    })
  );

  // Extended Acoustic Metrics (RMS, dBFS, ZCR, Dominant Freq, 3-band energy)
  records.push(
    wrapWithProvenance({
      id: 'audio.metric.rms',
      label: 'Root Mean Square (RMS) Audio',
      value: audio && ext ? Number(ext.rms.toFixed(5)) : null,
      unit: 'amp (FS)',
      kind: audio?.isDemoData ? 'DEMO' : 'Dihitung',
      formula_latex: '\\text{RMS} = \\sqrt{\\frac{1}{N}\\sum_{n=0}^{N-1} x[n]^2}',
      inputs: [
        {
          id: 'audio.input.sample_count',
          label: 'Jumlah Sampel (N)',
          value: audio ? audio.samples.length : null,
          unit: 'sampel',
          kind: baseKind,
        },
      ],
      steps: audio && ext
        ? [
            `Menjumlahkan kuadrat seluruh N = ${audio.samples.length} sampel amplitudo ternormalisasi [-1, 1].`,
            `Membagi dengan N lalu mengambil akar kuadrat: RMS = ${ext.rms.toFixed(5)}.`,
          ]
        : ['Belum ada sinyal audio.'],
      code_ref: 'src/dsp/metrics.ts::computeAudioExtendedMetrics',
      reference_ids: ['ref_10'],
      status: audio ? 'terhitung' : 'menunggu_data',
      catatan: 'Mengukur energi efektif rata-rata amplitudo sinyal audio pada domain waktu.',
      source: sourceLabel,
      page: 'audio',
    })
  );

  records.push(
    wrapWithProvenance({
      id: 'audio.metric.dbfs',
      label: 'Level Amplitudo Rata-rata (dBFS)',
      value: audio && ext ? Number(ext.dbfs.toFixed(2)) : null,
      unit: 'dBFS',
      kind: audio?.isDemoData ? 'DEMO' : 'Dihitung',
      formula_latex: '\\text{dBFS} = 20 \\cdot \\log_{10}\\!\\left(\\frac{\\text{RMS}}{1.0}\\right)',
      inputs: [
        {
          id: 'audio.metric.rms',
          label: 'RMS Audio',
          value: audio && ext ? Number(ext.rms.toFixed(5)) : null,
          unit: 'FS',
          kind: audio?.isDemoData ? 'DEMO' : 'Dihitung',
        },
        {
          label: 'Referensi Full-Scale Digital',
          value: 1.0,
          unit: 'FS',
          kind: 'Rujukan',
          source: 'AES17-2020',
        },
      ],
      steps: audio && ext
        ? [
            `RMS = ${ext.rms.toFixed(5)}`,
            `dBFS = 20 · log10(${Math.max(ext.rms, 1e-6).toFixed(5)} / 1,0) = ${ext.dbfs.toFixed(2)} dBFS`,
          ]
        : ['Belum ada sinyal audio.'],
      code_ref: 'src/dsp/metrics.ts::computeAudioExtendedMetrics',
      reference_ids: ['ref_10'],
      status: audio ? 'terhitung' : 'menunggu_data',
      catatan: 'Nilai 0 dBFS merepresentasikan amplitudo puncak digital 1,0.',
      source: sourceLabel,
      page: 'audio',
    })
  );

  records.push(
    wrapWithProvenance({
      id: 'audio.metric.zcr',
      label: 'Zero-Crossing Rate (ZCR)',
      value: audio && ext ? Number(ext.zcr.toFixed(4)) : null,
      unit: 'silang/sampel',
      kind: audio?.isDemoData ? 'DEMO' : 'Dihitung',
      formula_latex: '\\text{ZCR} = \\frac{1}{N-1}\\sum_{n=1}^{N-1} \\mathbb{I}\\{\\text{sign}(x[n]) \\neq \\text{sign}(x[n-1])\\}',
      inputs: [
        {
          id: 'audio.input.sample_count',
          label: 'Jumlah Sampel (N)',
          value: audio ? audio.samples.length : null,
          unit: 'sampel',
          kind: baseKind,
        },
        {
          label: 'Jumlah Perlintasan Nol',
          value: ext ? ext.zeroCrossingCount : null,
          unit: 'kali',
          kind: 'Dihitung',
        },
      ],
      steps: audio && ext
        ? [
            `Menghitung perubahan tanda antar sampel berurutan: ${ext.zeroCrossingCount} kali.`,
            `ZCR = ${ext.zeroCrossingCount} / (${audio.samples.length} - 1) = ${ext.zcr.toFixed(4)} (${(ext.zcr * 100).toFixed(2)}%).`,
          ]
        : ['Belum ada sinyal audio.'],
      code_ref: 'src/dsp/metrics.ts::computeAudioExtendedMetrics',
      reference_ids: ['ref_11'],
      status: audio ? 'terhitung' : 'menunggu_data',
      catatan: 'ZCR tinggi biasanya berkorelasi dengan konten frekuensi tinggi atau white noise.',
      source: sourceLabel,
      page: 'audio',
    })
  );

  records.push(
    wrapWithProvenance({
      id: 'audio.metric.dominant_freq',
      label: 'Frekuensi Dominan FFT',
      value: audio && ext?.dominantFreqHz !== null ? Number(ext!.dominantFreqHz!.toFixed(1)) : null,
      unit: 'Hz',
      kind: audio?.isDemoData ? 'DEMO' : 'Dihitung',
      formula_latex: 'f_{\\text{dom}} = \\arg\\max_{f_k > 0} |X(f_k)|,\\quad f_k = \\frac{k \\cdot F_s}{N_{\\text{FFT}}}',
      inputs: [
        {
          id: 'audio.input.sample_rate',
          label: 'Frekuensi Cuplik (Fs)',
          value: audio ? audio.sampleRate : null,
          unit: 'Hz',
          kind: baseKind,
        },
        {
          id: 'param.audio.stft_window',
          label: 'Jendela FFT',
          value: 'hann',
          unit: 'jendela',
          kind: 'Parameter',
        },
      ],
      steps: audio && ext?.dominantFreqHz !== null
        ? [
            `Menghitung spektrum magnitudo FFT rata-rata berjendela Hann.`,
            `Puncak magnitudo tertinggi (non-DC) ditemukan pada ${ext!.dominantFreqHz!.toFixed(1)} Hz (${ext!.dominantPeakDb?.toFixed(1)} dB).`,
          ]
        : ['Belum ada puncak spektrum terdeteksi.'],
      code_ref: 'src/dsp/metrics.ts::computeAudioExtendedMetrics',
      reference_ids: ['ref_3'],
      status: audio ? 'terhitung' : 'menunggu_data',
      catatan: 'Menunjukkan frekuensi nada atau dengung paling kuat pada spektrum rata-rata.',
      source: sourceLabel,
      page: 'audio',
    })
  );

  records.push(
    wrapWithProvenance({
      id: 'audio.metric.band_low_pct',
      label: 'Energi Pita Rendah (20–300 Hz)',
      value: audio && ext ? Number(ext.bandLowPct.toFixed(1)) : null,
      unit: '%',
      kind: audio?.isDemoData ? 'DEMO' : 'Dihitung',
      formula_latex: 'E_{\\text{low}}\\% = \\frac{\\sum_{20 \\le f_k < 300} |X(f_k)|^2}{E_{\\text{total}}} \\times 100\\%',
      inputs: [
        {
          id: 'param.audio.band_low_hz',
          label: 'Batas Pita Rendah',
          value: '20–300',
          unit: 'Hz',
          kind: 'Parameter',
        },
      ],
      steps: audio && ext
        ? [`Energi pita rendah = ${ext.bandLowEnergy.toExponential(3)} dari total ${ext.totalSpectralEnergy.toExponential(3)} → ${ext.bandLowPct.toFixed(1)}%.`]
        : ['Belum ada sinyal audio.'],
      code_ref: 'src/dsp/metrics.ts::computeAudioExtendedMetrics',
      reference_ids: ['ref_10', 'ref_11'],
      status: audio ? 'terhitung' : 'menunggu_data',
      catatan: 'Mewakili energi dasar rendah dan komponen dengung 50/60 Hz beserta harmoniknya.',
      source: sourceLabel,
      page: 'audio',
    })
  );

  records.push(
    wrapWithProvenance({
      id: 'audio.metric.band_mid_pct',
      label: 'Energi Pita Menengah (300–2000 Hz)',
      value: audio && ext ? Number(ext.bandMidPct.toFixed(1)) : null,
      unit: '%',
      kind: audio?.isDemoData ? 'DEMO' : 'Dihitung',
      formula_latex: 'E_{\\text{mid}}\\% = \\frac{\\sum_{300 \\le f_k < 2000} |X(f_k)|^2}{E_{\\text{total}}} \\times 100\\%',
      inputs: [
        {
          id: 'param.audio.band_mid_hz',
          label: 'Batas Pita Menengah',
          value: '300–2000',
          unit: 'Hz',
          kind: 'Parameter',
        },
      ],
      steps: audio && ext
        ? [`Energi pita menengah = ${ext.bandMidEnergy.toExponential(3)} dari total ${ext.totalSpectralEnergy.toExponential(3)} → ${ext.bandMidPct.toFixed(1)}%.`]
        : ['Belum ada sinyal audio.'],
      code_ref: 'src/dsp/metrics.ts::computeAudioExtendedMetrics',
      reference_ids: ['ref_1', 'ref_10'],
      status: audio ? 'terhitung' : 'menunggu_data',
      catatan: 'Pita utama energi vokal dan harmonik suara manusia.',
      source: sourceLabel,
      page: 'audio',
    })
  );

  records.push(
    wrapWithProvenance({
      id: 'audio.metric.band_high_pct',
      label: 'Energi Pita Tinggi (≥ 2000 Hz)',
      value: audio && ext ? Number(ext.bandHighPct.toFixed(1)) : null,
      unit: '%',
      kind: audio?.isDemoData ? 'DEMO' : 'Dihitung',
      formula_latex: 'E_{\\text{high}}\\% = \\frac{\\sum_{2000 \\le f_k \\le F_s/2} |X(f_k)|^2}{E_{\\text{total}}} \\times 100\\%',
      inputs: [
        {
          id: 'param.audio.band_high_hz',
          label: 'Batas Pita Tinggi',
          value: '2000–Nyquist',
          unit: 'Hz',
          kind: 'Parameter',
        },
      ],
      steps: audio && ext
        ? [`Energi pita tinggi = ${ext.bandHighEnergy.toExponential(3)} dari total ${ext.totalSpectralEnergy.toExponential(3)} → ${ext.bandHighPct.toFixed(1)}%.`]
        : ['Belum ada sinyal audio.'],
      code_ref: 'src/dsp/metrics.ts::computeAudioExtendedMetrics',
      reference_ids: ['ref_10', 'ref_11'],
      status: audio ? 'terhitung' : 'menunggu_data',
      catatan: 'Sensitif terhadap white noise broadband dan desis frekuensi tinggi.',
      source: sourceLabel,
      page: 'audio',
    })
  );

  // Active configurable UI parameters on Audio page
  records.push(
    wrapWithProvenance({
      id: 'audio.scenario.snr_db',
      label: 'SNR Awal Skenario A (DEMO)',
      value: syntheticSnrDb,
      unit: 'dB',
      kind: scenario === 'A' ? 'DEMO' : 'Parameter',
      formula_latex: 'P_{\\text{noise,target}} = \\frac{P_{\\text{clean}}}{10^{\\text{SNR}_{\\text{dB}} / 10}}',
      inputs: [],
      steps: [`Sinyal noise sintetis diskalakan agar SNR masukan terhadap referensi bersih tepat ${syntheticSnrDb} dB.`],
      code_ref: 'src/dsp/scenarios.ts::buildScenarioAPair',
      reference_ids: ['ref_1', 'ref_2'],
      status: 'aktif',
      catatan: 'Hanya digunakan pada Skenario A untuk memverifikasi akurasi algoritma terhadap referensi bersih.',
      source: 'Kontrol Skenario Uji',
      page: 'audio',
    }),
    wrapWithProvenance({
      id: 'audio.scenario.noise_segment_sec',
      label: 'Durasi Segmen Noise Awal (Skenario B)',
      value: noiseSegmentSec,
      unit: 's',
      kind: 'Parameter',
      formula_latex: 'N_{\\text{noise}} = \\lfloor T_{\\text{seg}} \\cdot F_s \\rfloor',
      inputs: [
        {
          id: 'param.audio.noise_segment_sec',
          label: 'Default params.yaml',
          value: 2.0,
          unit: 's',
          kind: 'Parameter',
        },
      ],
      steps: [`Digunakan oleh Spectral Subtraction dan estimator SNR tanpa referensi pada ${noiseSegmentSec} detik awal.`],
      code_ref: 'src/dsp/scenarios.ts::estimateSnrFromNoiseSegment',
      reference_ids: ['ref_2'],
      status: 'aktif',
      catatan: 'Asumsi segmen awal rekaman hanya berisi latar belakang noise tanpa sinyal target.',
      source: 'Kontrol Skenario B',
      page: 'audio',
    }),
    wrapWithProvenance({
      id: 'audio.fir.order',
      label: 'Orde Filter FIR Aktif (M)',
      value: firConfig.order,
      unit: 'orde',
      kind: 'Parameter',
      formula_latex: 'N_{\\text{taps}} = M + 1 = ' + (firConfig.order + 1),
      inputs: [
        {
          id: 'param.fir.order',
          label: 'Nilai Default params.yaml',
          value: 48,
          unit: 'orde',
          kind: 'Parameter',
        },
      ],
      steps: [`Menghasilkan ${firConfig.order + 1} koefisien impuls simetris menggunakan jendela ${firConfig.windowType}.`],
      code_ref: 'src/dsp/filters.ts::designFirKernel',
      reference_ids: ['ref_3'],
      status: 'aktif',
      catatan: 'Orde lebih tinggi mempertajam transisi filter tetapi memperpanjang waktu konvolusi.',
      source: 'Konfigurasi FIR',
      page: 'audio',
    }),
    wrapWithProvenance({
      id: 'audio.fir.cutoff_hz',
      label: 'Cutoff f₁ Filter FIR',
      value: firConfig.cutoffHz,
      unit: 'Hz',
      kind: 'Parameter',
      formula_latex: 'f_{n1} = \\frac{f_{c1}}{F_s}',
      inputs: [
        {
          id: 'param.fir.cutoff_hz',
          label: 'Default params.yaml',
          value: 1200,
          unit: 'Hz',
          kind: 'Parameter',
        },
      ],
      steps: [`Batas frekuensi cutoff utama FIR disetel ke ${firConfig.cutoffHz} Hz.`],
      code_ref: 'src/dsp/filters.ts::designFirKernel',
      reference_ids: ['ref_3'],
      status: 'aktif',
      catatan: 'Frekuensi batas −6 dB pada respons filter FIR.',
      source: 'Konfigurasi FIR',
      page: 'audio',
    }),
    wrapWithProvenance({
      id: 'audio.fir.cutoff_high_hz',
      label: 'Cutoff f₂ Filter FIR',
      value: firConfig.cutoffHighHz,
      unit: 'Hz',
      kind: 'Parameter',
      formula_latex: 'f_{n2} = \\frac{f_{c2}}{F_s}',
      inputs: [
        {
          id: 'param.fir.cutoff_high_hz',
          label: 'Default params.yaml',
          value: 3400,
          unit: 'Hz',
          kind: 'Parameter',
        },
      ],
      steps: [`Batas atas pita untuk mode band-pass/band-stop: ${firConfig.cutoffHighHz} Hz.`],
      code_ref: 'src/dsp/filters.ts::designFirKernel',
      reference_ids: ['ref_1', 'ref_3'],
      status: 'aktif',
      catatan: 'Aktif saat jenis filter FIR adalah Band-pass atau Band-stop.',
      source: 'Konfigurasi FIR',
      page: 'audio',
    }),
    wrapWithProvenance({
      id: 'audio.iir.order',
      label: 'Orde Filter IIR Butterworth Aktif',
      value: iirConfig.order,
      unit: 'orde',
      kind: 'Parameter',
      formula_latex: '|H(j\\Omega)|^2 = \\frac{1}{1 + (\\Omega/\\Omega_c)^{2N}},\\quad N=' + iirConfig.order,
      inputs: [
        {
          id: 'param.iir.order',
          label: 'Default params.yaml',
          value: 4,
          unit: 'orde',
          kind: 'Parameter',
        },
      ],
      steps: [`Pole prototipe Butterworth orde ${iirConfig.order} dipetakan melalui transformasi bilinear menjadi Second-Order Sections (SOS).`],
      code_ref: 'src/dsp/filters.ts::designButterworthIir',
      reference_ids: ['ref_4', 'ref_12'],
      status: 'aktif',
      catatan: 'Orde 4 memberikan roll-off −24 dB/oktaf dengan kestabilan numerik tinggi dalam bentuk biquad SOS.',
      source: 'Konfigurasi IIR',
      page: 'audio',
    }),
    wrapWithProvenance({
      id: 'audio.iir.cutoff_hz',
      label: 'Cutoff f₁ Filter IIR Butterworth',
      value: iirConfig.cutoffHz,
      unit: 'Hz',
      kind: 'Parameter',
      formula_latex: '\\omega_1 = 2 F_s \\tan\\!\\left(\\frac{\\pi f_{c1}}{F_s}\\right)',
      inputs: [
        {
          id: 'param.iir.cutoff_hz',
          label: 'Default params.yaml',
          value: 120,
          unit: 'Hz',
          kind: 'Parameter',
        },
      ],
      steps: [`Pre-warping frekuensi cutoff f₁ = ${iirConfig.cutoffHz} Hz sebelum transformasi bilinear.`],
      code_ref: 'src/dsp/filters.ts::designButterworthIir',
      reference_ids: ['ref_4'],
      status: 'aktif',
      catatan: 'Cutoff −3 dB Butterworth setelah kompensasi pre-warping tangen.',
      source: 'Konfigurasi IIR',
      page: 'audio',
    }),
    wrapWithProvenance({
      id: 'audio.iir.cutoff_high_hz',
      label: 'Cutoff f₂ Filter IIR Butterworth',
      value: iirConfig.cutoffHighHz,
      unit: 'Hz',
      kind: 'Parameter',
      formula_latex: '\\omega_2 = 2 F_s \\tan\\!\\left(\\frac{\\pi f_{c2}}{F_s}\\right)',
      inputs: [
        {
          id: 'param.iir.cutoff_high_hz',
          label: 'Default params.yaml',
          value: 1400,
          unit: 'Hz',
          kind: 'Parameter',
        },
      ],
      steps: [`Pre-warping frekuensi cutoff f₂ = ${iirConfig.cutoffHighHz} Hz untuk mode band-pass/band-stop.`],
      code_ref: 'src/dsp/filters.ts::designButterworthIir',
      reference_ids: ['ref_4'],
      status: 'aktif',
      catatan: 'Batas atas pita lulus atau pita henti Butterworth.',
      source: 'Konfigurasi IIR',
      page: 'audio',
    }),
    wrapWithProvenance({
      id: 'audio.spectral.frame_size',
      label: 'Ukuran Frame STFT Spectral Subtraction',
      value: spectralConfig.frameSize,
      unit: 'sampel',
      kind: 'Parameter',
      formula_latex: '\\Delta f = \\frac{F_s}{N_{\\text{frame}}}',
      inputs: [
        {
          id: 'param.spectral.frame_size',
          label: 'Default params.yaml',
          value: 512,
          unit: 'sampel',
          kind: 'Parameter',
        },
      ],
      steps: [`Ukuran jendela STFT saat ini: ${spectralConfig.frameSize} sampel.`],
      code_ref: 'src/dsp/spectralSubtraction.ts::spectralSubtractChannel',
      reference_ids: ['ref_1', 'ref_2'],
      status: 'aktif',
      catatan: 'Panjang frame pangkat dua untuk transformasi FFT/iFFT.',
      source: 'Konfigurasi Spectral Subtraction',
      page: 'audio',
    }),
    wrapWithProvenance({
      id: 'audio.spectral.overlap_ratio',
      label: 'Overlap Frame STFT',
      value: Math.round(spectralConfig.overlapRatio * 100),
      unit: '%',
      kind: 'Parameter',
      formula_latex: 'H = N \\cdot (1 - r_{\\text{overlap}})',
      inputs: [
        {
          id: 'param.spectral.overlap_ratio',
          label: 'Default params.yaml',
          value: 0.5,
          unit: 'rasio',
          kind: 'Parameter',
        },
      ],
      steps: [`Overlap ${Math.round(spectralConfig.overlapRatio * 100)}% → hop size H = ${Math.round(spectralConfig.frameSize * (1 - spectralConfig.overlapRatio))} sampel.`],
      code_ref: 'src/dsp/spectralSubtraction.ts::spectralSubtractChannel',
      reference_ids: ['ref_2', 'ref_3'],
      status: 'aktif',
      catatan: 'Overlap antar frame Hann untuk rekonstruksi WOLA bebas artefak.',
      source: 'Konfigurasi Spectral Subtraction',
      page: 'audio',
    }),
    wrapWithProvenance({
      id: 'audio.spectral.alpha',
      label: 'Faktor Pengurangan Spektral (α)',
      value: spectralConfig.subtractionFactor,
      unit: 'tanpa satuan',
      kind: 'Parameter',
      formula_latex: '|\\hat{Y}(m,k)| = \\max\\!\\left(\\beta |\\hat{N}(k)|,\\;|X(m,k)| - \\alpha |\\hat{N}(k)|\\right),\\quad \\alpha_{\\text{Berouti}} = 4 - \\frac{3}{20}\\text{SNR}',
      inputs: [
        {
          id: 'param.spectral.alpha',
          label: 'Nilai Awal params.yaml',
          value: 1.8,
          unit: '-',
          kind: 'Parameter',
        },
        {
          id: 'param.spectral.alpha_berouti_max',
          label: 'Batas Atas Berouti (SNR 0 dB)',
          value: 3.5,
          unit: '-',
          kind: 'Rujukan',
        },
      ],
      steps: [
        `Nilai α aktif = ${spectralConfig.subtractionFactor.toFixed(1)} (rentang 0,5–3,5).`,
        `Berdasarkan Berouti et al. (1979), α > 1 mengompensasi varians spektrum noise sesaat; pada SNR rendah (~0 dB) batas atas α = 3,5 meredam noise residual lebih kuat.`,
      ],
      code_ref: 'src/dsp/spectralSubtraction.ts::spectralSubtractChannel',
      reference_ids: ['ref_1', 'ref_2'],
      status: 'aktif',
      catatan: 'Oversubtraction terlalu tinggi dapat menyebabkan distorsi suara atau hilangnya komponen sinyal lemah.',
      source: 'Konfigurasi Spectral Subtraction',
      page: 'audio',
    }),
    wrapWithProvenance({
      id: 'audio.spectral.beta',
      label: 'Lantai Spektral Minimum (β)',
      value: 0.04,
      unit: 'rasio',
      kind: 'Parameter',
      formula_latex: '|\\hat{Y}(m,k)|_{\\min} = \\beta \\cdot |\\hat{N}(k)|,\\quad \\beta = 0.04',
      inputs: [
        {
          id: 'param.spectral.beta',
          label: 'Nilai Tetap params.yaml',
          value: 0.04,
          unit: 'rasio',
          kind: 'Parameter',
        },
      ],
      steps: ['Menetapkan batas lantai magnitudo spektral β = 0,04 dalam spectralSubtractChannel.'],
      code_ref: 'src/dsp/spectralSubtraction.ts::spectralSubtractChannel',
      reference_ids: ['ref_1'],
      status: 'final',
      catatan: 'Mencegah munculnya puncak-puncak spektral terisolasi (musical noise) ketika hasil pengurangan bernilai negatif.',
      source: 'params.yaml',
      page: 'audio',
    })
  );

  return records;
}

export function buildComparisonProvenance(
  results: MethodComparisonResult[],
  noisyAudio: AudioSignalData | null,
  referenceAudio: AudioSignalData | null,
  scenario: DataScenario,
  blockSize: number,
  noiseSegmentSec: number,
  maxPoleMag: number
): ProvenanceRecord[] {
  const records: ProvenanceRecord[] = [];
  const fs = noisyAudio?.sampleRate ?? 16000;
  const blockLatencyMs = (blockSize / fs) * 1000;

  // IIR Max Pole Magnitude
  records.push(
    wrapWithProvenance({
      id: 'audio.iir.max_pole_mag',
      label: 'Magnitudo Pole Maksimum IIR (maks |p|)',
      value: Number(maxPoleMag.toFixed(4)),
      unit: '|z|',
      kind: 'Dihitung',
      formula_latex: '|p|_{\\max} = \\max_k |p_k| = \\max_k \\sqrt{\\text{Re}(p_k)^2 + \\text{Im}(p_k)^2} < 1',
      inputs: [
        {
          id: 'audio.iir.order',
          label: 'Orde Butterworth',
          value: null,
          unit: 'orde',
          kind: 'Parameter',
        },
        {
          id: 'audio.input.sample_rate',
          label: 'Frekuensi Cuplik (Fs)',
          value: fs,
          unit: 'Hz',
          kind: noisyAudio?.isDemoData ? 'DEMO' : 'Terukur',
        },
      ],
      steps: [
        `Menghitung pole-pole pada bidang-Z lewat transformasi bilinear dari prototipe analog Butterworth.`,
        `Magnitudo terjauh dari titik asal |p|_max = ${maxPoleMag.toFixed(4)} (${maxPoleMag < 1 ? '< 1,0 → BIBO Stabil' : '≥ 1,0 → Tidak Stabil'}).`,
      ],
      code_ref: 'src/dsp/filters.ts::designDigitalFilter',
      reference_ids: ['ref_3', 'ref_4'],
      status: maxPoleMag < 1 ? 'stabil' : 'tidak_stabil',
      catatan: 'Syarat mutlak kestabilan BIBO sistem LTI diskrit kausal adalah seluruh pole berada di dalam lingkaran satuan |z| < 1.',
      source: 'Analisis Bidang-Z Filter IIR',
      page: 'audio',
    })
  );

  records.push(
    wrapWithProvenance({
      id: 'eval.methods.count',
      label: 'Jumlah Metode Reduksi Noise Dievaluasi',
      value: results.length,
      unit: 'metode',
      kind: 'Dihitung',
      formula_latex: 'K_{\\text{metode}} = |\\{\\text{FIR},\\; \\text{IIR},\\; \\text{Spectral Sub.}\\}|',
      inputs: [],
      steps:
        results.length > 0
          ? [`Telah dijalankan ${results.length} metode pemrosesan audio: ${results.map((r) => r.methodLabel).join(', ')}.`]
          : ['Belum ada eksekusi perbandingan metode pada sesi aktif.'],
      code_ref: 'src/dsp/blockProcessor.ts::runThreeMethodComparison',
      reference_ids: ['ref_1', 'ref_3', 'ref_4'],
      status: results.length > 0 ? 'terhitung' : 'menunggu_data',
      catatan: 'Menghitung jumlah algoritma reduksi noise yang telah selesai diproses pada rekaman aktif.',
      source: 'Pipeline Pembanding Audio',
      page: 'evaluation',
    })
  );

  if (results.length === 0) return records;

  const isEst = results[0].snrIsEstimate;
  const snrKind: ProvenanceKind = noisyAudio?.isDemoData ? 'DEMO' : 'Dihitung';
  const refLabel =
    scenario === 'B'
      ? `Estimasi Segmen Noise Awal (${noiseSegmentSec} s)`
      : referenceAudio
        ? `Referensi Bersih: ${referenceAudio.name}`
        : 'Tidak ada referensi';

  // Baseline input SNR
  records.push(
    wrapWithProvenance({
      id: 'eval.baseline.input_snr_db',
      label: isEst ? 'Estimasi SNR Masukan Awal' : 'SNR Masukan Awal',
      value: results[0].inputSnrDb !== null ? Number(results[0].inputSnrDb.toFixed(2)) : null,
      unit: 'dB',
      kind: results[0].inputSnrDb === null ? 'Parameter' : snrKind,
      formula_latex: isEst
        ? '\\widehat{\\text{SNR}}_{\\text{in}} = 10\\log_{10}\\!\\left(\\frac{\\max(\\varepsilon, P_{\\text{aktif}} - P_{\\text{noise,awal}})}{P_{\\text{noise,awal}}}\\right)'
        : '\\text{SNR}_{\\text{in}} = 10\\log_{10}\\!\\left(\\frac{\\sum x_{\\text{ref}}[n]^2}{\\sum (x_{\\text{noisy}}[n] - x_{\\text{ref}}[n])^2}\\right)',
      inputs: [
        {
          id: 'audio.input.sample_count',
          label: 'Sampel Masukan Bising',
          value: noisyAudio?.samples.length ?? null,
          unit: 'sampel',
          kind: noisyAudio?.isDemoData ? 'DEMO' : 'Terukur',
        },
      ],
      steps:
        results[0].inputSnrDb !== null
          ? [
              `Metode perhitungan: ${refLabel}.`,
              `Diperoleh SNR awal = ${results[0].inputSnrDb.toFixed(2)} dB.`,
            ]
          : ['Referensi bersih belum diunggah (Skenario C) sehingga SNR awal tidak dapat dihitung.'],
      code_ref: isEst
        ? 'src/dsp/scenarios.ts::estimateSnrFromNoiseSegment'
        : 'src/dsp/metrics.ts::computeReferenceMetrics',
      reference_ids: ['ref_10', 'ref_11'],
      status: results[0].inputSnrDb !== null ? 'terhitung' : 'tidak_tersedia',
      catatan: isEst
        ? 'Tanpa referensi bersih (Skenario B), nilai ini adalah estimasi dari segmen noise awal, bukan SNR eksak.'
        : 'Dihitung langsung terhadap sinyal referensi bersih yang terselaraskan.',
      source: refLabel,
      page: 'evaluation',
    })
  );

  for (const r of results) {
    const mKey = r.methodId;
    const rtf = r.blockLatencyMs > 0 ? r.computePerBlockMs / r.blockLatencyMs : 0;

    records.push(
      wrapWithProvenance({
        id: `eval.${mKey}.output_snr_db`,
        label: `SNR Keluaran (${r.methodLabel})`,
        value: r.outputSnrDb !== null ? Number(r.outputSnrDb.toFixed(2)) : null,
        unit: 'dB',
        kind: r.outputSnrDb !== null ? snrKind : 'Parameter',
        formula_latex: isEst
          ? '\\widehat{\\text{SNR}}_{\\text{out}} = 10\\log_{10}\\!\\left(\\frac{P_{\\text{aktif,out}} - P_{\\text{noise,out}}}{P_{\\text{noise,out}}}\\right)'
          : '\\text{SNR}_{\\text{out}} = 10\\log_{10}\\!\\left(\\frac{\\sum x_{\\text{ref}}[n]^2}{\\sum (y[n] - x_{\\text{ref}}[n])^2}\\right)',
        inputs: [
          {
            id: 'eval.baseline.input_snr_db',
            label: 'SNR Masukan Awal',
            value: r.inputSnrDb !== null ? Number(r.inputSnrDb.toFixed(2)) : null,
            unit: 'dB',
            kind: snrKind,
          },
          {
            id: 'audio.input.sample_count',
            label: 'Sampel Sinyal',
            value: noisyAudio?.samples.length ?? null,
            unit: 'sampel',
            kind: noisyAudio?.isDemoData ? 'DEMO' : 'Terukur',
          },
        ],
        steps:
          r.outputSnrDb !== null
            ? [
                `Sinyal diproses dengan ${r.methodLabel}.`,
                `Menggunakan ${refLabel}, SNR keluaran = ${r.outputSnrDb.toFixed(2)} dB.`,
              ]
            : ['Tidak tersedia tanpa sinyal referensi bersih.'],
        code_ref: 'src/dsp/blockProcessor.ts::runThreeMethodComparison',
        reference_ids: ['ref_10', 'ref_11'],
        status: r.outputSnrDb !== null ? 'terhitung' : 'tidak_tersedia',
        catatan: isEst
          ? 'Berupa estimasi SNR segmen awal (Skenario B).'
          : 'Mengukur rasio daya sinyal bersih terhadap sisa galat keluaran.',
        source: r.outputAudio.name,
        page: 'evaluation',
      }),
      wrapWithProvenance({
        id: `eval.${mKey}.snr_improvement_db`,
        label: `Perubahan ΔSNR (${r.methodLabel})`,
        value: r.snrImprovementDb !== null ? Number(r.snrImprovementDb.toFixed(2)) : null,
        unit: 'dB',
        kind: r.snrImprovementDb !== null ? snrKind : 'Parameter',
        formula_latex: '\\Delta\\text{SNR} = \\text{SNR}_{\\text{out}} - \\text{SNR}_{\\text{in}}',
        inputs: [
          {
            id: `eval.${mKey}.output_snr_db`,
            label: 'SNR Keluaran',
            value: r.outputSnrDb !== null ? Number(r.outputSnrDb.toFixed(2)) : null,
            unit: 'dB',
            kind: snrKind,
          },
          {
            id: 'eval.baseline.input_snr_db',
            label: 'SNR Masukan',
            value: r.inputSnrDb !== null ? Number(r.inputSnrDb.toFixed(2)) : null,
            unit: 'dB',
            kind: snrKind,
          },
        ],
        steps:
          r.snrImprovementDb !== null && r.outputSnrDb !== null && r.inputSnrDb !== null
            ? [
                `ΔSNR = ${r.outputSnrDb.toFixed(2)} − (${r.inputSnrDb.toFixed(2)}) = ${r.snrImprovementDb >= 0 ? '+' : ''}${r.snrImprovementDb.toFixed(2)} dB`,
              ]
            : ['Tidak dapat dihitung tanpa SNR masukan & keluaran.'],
        code_ref: 'src/dsp/metrics.ts::computeReferenceMetrics',
        reference_ids: ['ref_10'],
        status: r.snrImprovementDb !== null ? 'terhitung' : 'tidak_tersedia',
        catatan: 'Nilai positif menunjukkan peningkatan rasio sinyal terhadap derau.',
        source: r.outputAudio.name,
        page: 'evaluation',
      }),
      wrapWithProvenance({
        id: `eval.${mKey}.mse`,
        label: `Mean Squared Error — MSE (${r.methodLabel})`,
        value: r.mse !== null ? Number(r.mse.toExponential(3)) : null,
        unit: 'amp²',
        kind: r.mse !== null ? snrKind : 'Parameter',
        formula_latex: '\\text{MSE} = \\frac{1}{N}\\sum_{n=0}^{N-1} \\left(y[n] - x_{\\text{ref}}[n]\\right)^2',
        inputs: [
          {
            id: 'audio.input.sample_count',
            label: 'Jumlah Sampel Terselaraskan',
            value: noisyAudio?.samples.length ?? null,
            unit: 'sampel',
            kind: noisyAudio?.isDemoData ? 'DEMO' : 'Terukur',
          },
        ],
        steps:
          r.mse !== null
            ? [
                `Menghitung selisih kuadrat sampel-demi-sampel terhadap ${referenceAudio?.name ?? 'referensi'}.`,
                `MSE = ${r.mse.toExponential(3)}`,
              ]
            : ['Skenario B tidak memiliki referensi bersih sehingga MSE sengaja tidak dihitung (bukan angka palsu).'],
        code_ref: 'src/dsp/metrics.ts::computeReferenceMetrics',
        reference_ids: ['ref_11'],
        status: r.mse !== null ? 'terhitung' : 'tidak_tersedia',
        catatan: 'Membutuhkan sinyal referensi bersih yang terselaraskan waktu.',
        source: refLabel,
        page: 'evaluation',
      }),
      wrapWithProvenance({
        id: `eval.${mKey}.rmse`,
        label: `Root Mean Squared Error — RMSE (${r.methodLabel})`,
        value: r.rmse !== null ? Number(r.rmse.toFixed(5)) : null,
        unit: 'amp',
        kind: r.rmse !== null ? snrKind : 'Parameter',
        formula_latex: '\\text{RMSE} = \\sqrt{\\text{MSE}}',
        inputs: [
          {
            id: `eval.${mKey}.mse`,
            label: 'MSE',
            value: r.mse !== null ? Number(r.mse.toExponential(3)) : null,
            unit: 'amp²',
            kind: r.mse !== null ? snrKind : 'Parameter',
          },
        ],
        steps:
          r.rmse !== null && r.mse !== null
            ? [`RMSE = √(${r.mse.toExponential(3)}) = ${r.rmse.toFixed(5)}`]
            : ['Tidak tersedia tanpa sinyal referensi bersih.'],
        code_ref: 'src/dsp/metrics.ts::computeReferenceMetrics',
        reference_ids: ['ref_11'],
        status: r.rmse !== null ? 'terhitung' : 'tidak_tersedia',
        catatan: 'Akar kuadrat MSE sehingga bersatuan sama dengan amplitudo gelombang.',
        source: refLabel,
        page: 'evaluation',
      }),
      wrapWithProvenance({
        id: `eval.${mKey}.compute_ms`,
        label: `Waktu Komputasi per Blok (${r.methodLabel})`,
        value: Number(r.computePerBlockMs.toFixed(3)),
        unit: 'ms',
        kind: 'Dihitung',
        formula_latex: 'T_{\\text{proc}} = \\frac{1}{K}\\sum_{b=1}^{K} t_{\\text{exec}}(\\text{blok}_b)',
        inputs: [
          {
            id: 'param.audio.block_size',
            label: 'Ukuran Blok (B)',
            value: blockSize,
            unit: 'sampel',
            kind: 'Parameter',
          },
          {
            id: 'audio.input.sample_rate',
            label: 'Frekuensi Cuplik (Fs)',
            value: fs,
            unit: 'Hz',
            kind: noisyAudio?.isDemoData ? 'DEMO' : 'Terukur',
          },
        ],
        steps: [
          `Diukur menggunakan timer performance.now() pada hingga 24 blok sampel berukuran ${blockSize}.`,
          `Rata-rata waktu eksekusi = ${r.computePerBlockMs.toFixed(3)} ms terhadap anggaran durasi blok ${blockLatencyMs.toFixed(1)} ms.`,
        ],
        code_ref: 'src/dsp/blockProcessor.ts::measureBlockCompute',
        reference_ids: ['ref_11'],
        status: 'terukur_runtime',
        catatan: 'Mengukur kecepatan eksekusi mesin JS/TS pada browser pengguna.',
        source: 'Timer Runtime performance.now()',
        page: 'evaluation',
      }),
      wrapWithProvenance({
        id: `eval.${mKey}.block_latency_ms`,
        label: `Durasi Anggaran Blok Audio (${blockSize} sampel)`,
        value: Number(blockLatencyMs.toFixed(1)),
        unit: 'ms',
        kind: 'Dihitung',
        formula_latex: 'T_{\\text{block}} = \\frac{B}{F_s} \\times 1000',
        inputs: [
          {
            id: 'param.audio.block_size',
            label: 'Ukuran Blok (B)',
            value: blockSize,
            unit: 'sampel',
            kind: 'Parameter',
          },
          {
            id: 'audio.input.sample_rate',
            label: 'Frekuensi Cuplik (Fs)',
            value: fs,
            unit: 'Hz',
            kind: noisyAudio?.isDemoData ? 'DEMO' : 'Terukur',
          },
        ],
        steps: [`T_block = (${blockSize} / ${fs}) × 1000 = ${blockLatencyMs.toFixed(2)} ms`],
        code_ref: 'src/dsp/blockProcessor.ts::runThreeMethodComparison',
        reference_ids: ['ref_11'],
        status: 'terhitung',
        catatan: 'Batas waktu maksimal yang tersedia untuk memproses satu blok sebelum buffer audio berikutnya tiba.',
        source: 'Konfigurasi Blok DSP',
        page: 'evaluation',
      }),
      wrapWithProvenance({
        id: `eval.${mKey}.rtf`,
        label: `Real-Time Factor — RTF (${r.methodLabel})`,
        value: Number(rtf.toFixed(4)),
        unit: 'rasio',
        kind: 'Dihitung',
        formula_latex: '\\text{RTF} = \\frac{T_{\\text{proc}}}{T_{\\text{block}}},\\quad \\text{Real-Time} \\iff \\text{RTF} < 1.0',
        inputs: [
          {
            id: `eval.${mKey}.compute_ms`,
            label: 'Waktu Komputasi Blok',
            value: Number(r.computePerBlockMs.toFixed(3)),
            unit: 'ms',
            kind: 'Dihitung',
          },
          {
            id: `eval.${mKey}.block_latency_ms`,
            label: 'Durasi Blok Audio',
            value: Number(blockLatencyMs.toFixed(1)),
            unit: 'ms',
            kind: 'Dihitung',
          },
        ],
        steps: [
          `RTF = ${r.computePerBlockMs.toFixed(3)} / ${blockLatencyMs.toFixed(1)} = ${rtf.toFixed(4)}`,
          rtf < 1 ? 'RTF < 1,0 → memenuhi syarat pemrosesan waktu nyata.' : 'RTF ≥ 1,0 → melebihi anggaran blok.',
        ],
        code_ref: 'src/pages/PerformanceEvaluation.tsx::rtfValues',
        reference_ids: ['ref_11'],
        status: rtf < 1 ? 'real_time_ok' : 'melebihi_batas',
        catatan: 'Rasio beban komputasi terhadap waktu blok nyata.',
        source: 'Evaluasi Kinerja Blok',
        page: 'evaluation',
      })
    );
  }

  return records;
}

export function buildEegProvenance(
  dataset: EegDataset | null,
  eegOutput: EegProcessingOutput | null,
  focusChannel: string,
  filterConfig: FilterConfig,
  startSec: number,
  endSec: number
): ProvenanceRecord[] {
  const records: ProvenanceRecord[] = [];
  if (!dataset) return records;

  const baseKind: ProvenanceKind = dataset.isSyntheticCalibration ? 'DEMO' : 'Terukur';
  const sourceLabel = dataset.isSyntheticCalibration
    ? 'Sinyal Kalibrasi Sintetis Non-Fisiologis (DEMO)'
    : `Berkas EEG ${dataset.format}: ${dataset.name}`;
  const nyquist = dataset.samplingRateHz / 2;

  records.push(
    wrapWithProvenance({
      id: 'eeg.dataset.fs',
      label: 'Frekuensi Cuplik Dataset EEG (Fs)',
      value: dataset.samplingRateHz,
      unit: 'Hz',
      kind: baseKind,
      formula_latex: 'F_s = \\frac{N_{\\text{rec}}}{T_{\\text{rec}}}',
      inputs: [],
      steps: [
        dataset.isSyntheticCalibration
          ? `Generator sinyal uji kalibrasi memakai Fs = ${dataset.samplingRateHz} Hz.`
          : `Dibaca dari header berkas ${dataset.format} (${dataset.name}): Fs = ${dataset.samplingRateHz} Hz.`,
      ],
      code_ref: 'src/dsp/eegOffline.ts::parseEdfBuffer',
      reference_ids: ['ref_6', 'ref_7'],
      status: 'tervalidasi',
      catatan: 'Frekuensi cuplik asli rekaman EEG.',
      source: sourceLabel,
      page: 'eeg',
    }),
    wrapWithProvenance({
      id: 'eeg.dataset.channels',
      label: 'Jumlah Kanal EEG',
      value: dataset.channelNames.length,
      unit: 'kanal',
      kind: baseKind,
      formula_latex: 'C_{\\text{EEG}} = \\text{length}(\\text{channelNames})',
      inputs: [],
      steps: [`Kanal terbaca: ${dataset.channelNames.join(', ')} (${dataset.channelNames.length} kanal).`],
      code_ref: 'src/dsp/eegOffline.ts::parseEdfBuffer',
      reference_ids: ['ref_7'],
      status: 'tervalidasi',
      catatan: 'Kanal anotasi EDF+ disaring otomatis sehingga hanya kanal sinyal biologis yang dimuat.',
      source: sourceLabel,
      page: 'eeg',
    }),
    wrapWithProvenance({
      id: 'eeg.dataset.duration',
      label: 'Durasi Total Dataset EEG',
      value: Number(dataset.durationSec.toFixed(2)),
      unit: 's',
      kind: dataset.isSyntheticCalibration ? 'DEMO' : 'Dihitung',
      formula_latex: 'T_{\\text{EEG}} = \\frac{N_{\\text{total}}}{F_s}',
      inputs: [
        {
          id: 'eeg.dataset.fs',
          label: 'Fs Dataset',
          value: dataset.samplingRateHz,
          unit: 'Hz',
          kind: baseKind,
        },
        {
          label: 'Total Sampel per Kanal',
          value: dataset.totalSamples,
          unit: 'sampel',
          kind: baseKind,
        },
      ],
      steps: [`T = ${dataset.totalSamples} / ${dataset.samplingRateHz} = ${dataset.durationSec.toFixed(2)} s`],
      code_ref: 'src/dsp/eegOffline.ts::parseEdfBuffer',
      reference_ids: ['ref_7'],
      status: 'tervalidasi',
      catatan: 'Durasi rekaman penuh dalam detik.',
      source: sourceLabel,
      page: 'eeg',
    }),
    wrapWithProvenance({
      id: 'eeg.dataset.nyquist',
      label: 'Batas Frekuensi Nyquist EEG',
      value: Math.floor(nyquist),
      unit: 'Hz',
      kind: 'Dihitung',
      formula_latex: 'f_{\\text{Nyquist}} = \\frac{F_s}{2}',
      inputs: [
        {
          id: 'eeg.dataset.fs',
          label: 'Fs Dataset EEG',
          value: dataset.samplingRateHz,
          unit: 'Hz',
          kind: baseKind,
        },
      ],
      steps: [`f_Nyquist = ${dataset.samplingRateHz} / 2 = ${nyquist} Hz`],
      code_ref: 'src/pages/EEGAnalysis.tsx::nyquist',
      reference_ids: ['ref_11'],
      status: 'terhitung',
      catatan: 'Pita frekuensi di atas Nyquist tidak dievaluasi untuk mencegah aliasing.',
      source: sourceLabel,
      page: 'eeg',
    }),
    wrapWithProvenance({
      id: 'eeg.filter.cutoff_low',
      label: 'Cutoff Bawah Filter EEG (f₁)',
      value: filterConfig.cutoffHz,
      unit: 'Hz',
      kind: 'Parameter',
      formula_latex: 'f_{c1} = ' + filterConfig.cutoffHz + '\\;\\text{Hz}',
      inputs: [{ id: 'param.eeg.cutoff_low_hz', label: 'Default params.yaml', value: 1.0, unit: 'Hz', kind: 'Parameter' }],
      steps: [`Diterapkan pada filter offline fase-nol (${filterConfig.architecture} ${filterConfig.type}).`],
      code_ref: 'src/dsp/eegOffline.ts::runOfflineEegFiltering',
      reference_ids: ['ref_6', 'ref_7'],
      status: 'aktif',
      catatan: 'Menekan drift DC dan osilasi lambat di bawah 1 Hz.',
      source: 'Konfigurasi Filter EEG',
      page: 'eeg',
    }),
    wrapWithProvenance({
      id: 'eeg.filter.cutoff_high',
      label: 'Cutoff Atas Filter EEG (f₂)',
      value: filterConfig.cutoffHighHz,
      unit: 'Hz',
      kind: 'Parameter',
      formula_latex: 'f_{c2} = ' + filterConfig.cutoffHighHz + '\\;\\text{Hz}',
      inputs: [{ id: 'param.eeg.cutoff_high_hz', label: 'Default params.yaml', value: 40.0, unit: 'Hz', kind: 'Parameter' }],
      steps: [`Membatasi spektrum hingga ${filterConfig.cutoffHighHz} Hz (pita EEG 0,5–40 Hz).`],
      code_ref: 'src/dsp/eegOffline.ts::runOfflineEegFiltering',
      reference_ids: ['ref_6', 'ref_7'],
      status: 'aktif',
      catatan: 'Membantu menekan interferensi jala-jala 50/60 Hz saat band-pass 1–40 Hz digunakan.',
      source: 'Konfigurasi Filter EEG',
      page: 'eeg',
    }),
    wrapWithProvenance({
      id: 'eeg.filter.order',
      label: 'Orde Filter EEG',
      value: filterConfig.order,
      unit: 'orde',
      kind: 'Parameter',
      formula_latex: 'N_{\\text{orde}} = ' + filterConfig.order,
      inputs: [{ id: 'param.eeg.order', label: 'Default params.yaml', value: 4, unit: 'orde', kind: 'Parameter' }],
      steps: [`Orde ${filterConfig.order} pada arsitektur ${filterConfig.architecture}.`],
      code_ref: 'src/dsp/eegOffline.ts::runOfflineEegFiltering',
      reference_ids: ['ref_4', 'ref_12'],
      status: 'aktif',
      catatan: 'Filter IIR Butterworth dijalankan bolak-balik (sosfiltfilt) agar tidak menggeser fase.',
      source: 'Konfigurasi Filter EEG',
      page: 'eeg',
    }),
    wrapWithProvenance({
      id: 'eeg.window.range',
      label: 'Rentang Segmen Waktu EEG',
      value: `${startSec.toFixed(1)}–${endSec.toFixed(1)}`,
      unit: 's',
      kind: 'Parameter',
      formula_latex: '\\Delta t = t_{\\text{end}} - t_{\\text{start}} = ' + (endSec - startSec).toFixed(1) + '\\;\\text{s}',
      inputs: [
        { id: 'eeg.dataset.duration', label: 'Durasi Dataset', value: Number(dataset.durationSec.toFixed(2)), unit: 's', kind: baseKind },
      ],
      steps: [`Indeks sampel: ${Math.floor(startSec * dataset.samplingRateHz)} s.d. ${Math.floor(endSec * dataset.samplingRateHz)}.`],
      code_ref: 'src/dsp/eegOffline.ts::runOfflineEegFiltering',
      reference_ids: ['ref_7'],
      status: 'aktif',
      catatan: 'Jendela waktu analisis offline pada kanal terpilih.',
      source: 'Pemilih Jendela EEG',
      page: 'eeg',
    })
  );

  const chComp = eegOutput?.channelResults[focusChannel];
  if (chComp) {
    const fftSeg = dataset.samplingRateHz >= 256 ? 512 : 256;
    for (const b of chComp.bands) {
      const bKey = b.band.toLowerCase();
      records.push(
        wrapWithProvenance({
          id: `eeg.band.${bKey}.before`,
          label: `Daya Pita ${b.band} Sebelum Filter (${focusChannel})`,
          value: b.supported && b.powerBefore !== null ? Number(b.powerBefore.toFixed(2)) : null,
          unit: 'µV²',
          kind: dataset.isSyntheticCalibration ? 'DEMO' : 'Dihitung',
          formula_latex: `P_{\\text{${b.band}}} = \\int_{${b.minHz}}^{${b.maxHz}} \\text{PSD}_{\\text{Welch}}(f)\\,df`,
          inputs: [
            { id: 'eeg.dataset.fs', label: 'Fs EEG', value: dataset.samplingRateHz, unit: 'Hz', kind: baseKind },
            { id: 'param.eeg.welch_nperseg', label: 'Segmen Welch (nperseg)', value: fftSeg, unit: 'sampel', kind: 'Parameter' },
            { id: 'param.eeg.welch_overlap_ratio', label: 'Overlap Welch', value: 0.5, unit: 'rasio', kind: 'Parameter' },
            { id: `param.eeg.band_${bKey}_hz`, label: `Batas Pita ${b.band}`, value: b.rangeHz, unit: 'Hz', kind: 'Rujukan' },
          ],
          steps:
            b.supported && b.powerBefore !== null
              ? [
                  `Welch PSD dihitung pada segmen ${fftSeg} sampel, jendela Hann, overlap 50%.`,
                  `Integrasi trapesium PSD(${b.minHz}–${b.maxHz} Hz) = ${b.powerBefore.toFixed(4)} µV².`,
                ]
              : [`Batas atas pita (${b.maxHz} Hz) melebihi Nyquist (${nyquist} Hz).`],
          code_ref: 'src/dsp/eegOffline.ts::integrateBandPower',
          reference_ids: ['ref_5', 'ref_6'],
          status: b.supported ? 'terhitung' : 'melebihi_nyquist',
          catatan: 'Daya absolut spektral pita fisiologis sebelum filtering.',
          source: sourceLabel,
          page: 'eeg',
        }),
        wrapWithProvenance({
          id: `eeg.band.${bKey}.after`,
          label: `Daya Pita ${b.band} Sesudah Filter (${focusChannel})`,
          value: b.supported && b.powerAfter !== null ? Number(b.powerAfter.toFixed(2)) : null,
          unit: 'µV²',
          kind: dataset.isSyntheticCalibration ? 'DEMO' : 'Dihitung',
          formula_latex: `P_{\\text{${b.band}},\\text{filt}} = \\int_{${b.minHz}}^{${b.maxHz}} \\text{PSD}_{\\text{after}}(f)\\,df`,
          inputs: [
            { id: `eeg.band.${bKey}.before`, label: `Daya ${b.band} Sebelum`, value: b.powerBefore !== null ? Number(b.powerBefore.toFixed(2)) : null, unit: 'µV²', kind: dataset.isSyntheticCalibration ? 'DEMO' : 'Dihitung' },
            { id: 'eeg.filter.cutoff_low', label: 'Cutoff f₁', value: filterConfig.cutoffHz, unit: 'Hz', kind: 'Parameter' },
            { id: 'eeg.filter.cutoff_high', label: 'Cutoff f₂', value: filterConfig.cutoffHighHz, unit: 'Hz', kind: 'Parameter' },
          ],
          steps:
            b.supported && b.powerAfter !== null
              ? [`Integrasi trapesium Welch PSD pasca-filter pada ${b.minHz}–${b.maxHz} Hz = ${b.powerAfter.toFixed(4)} µV².`]
              : ['Tidak dievaluasi karena melewati batas Nyquist.'],
          code_ref: 'src/dsp/eegOffline.ts::runOfflineEegFiltering',
          reference_ids: ['ref_5', 'ref_6'],
          status: b.supported ? 'terhitung' : 'melebihi_nyquist',
          catatan: 'Perubahan daya pita setelah penerapan filter digital EEG.',
          source: sourceLabel,
          page: 'eeg',
        }),
        wrapWithProvenance({
          id: `eeg.band.${bKey}.rel_pct`,
          label: `Kontribusi Relatif Pita ${b.band} (${focusChannel})`,
          value: b.supported && b.relativeAfterPct !== null ? Number(b.relativeAfterPct.toFixed(1)) : null,
          unit: '%',
          kind: dataset.isSyntheticCalibration ? 'DEMO' : 'Dihitung',
          formula_latex: `R_{\\text{${b.band}}} = \\frac{P_{\\text{${b.band}},\\text{filt}}}{P_{\\text{total}}} \\times 100\\%,\\quad P_{\\text{total}} = \\sum_{i=1}^{5} P_i`,
          inputs: [
            { id: `eeg.band.${bKey}.after`, label: `Daya ${b.band} Sesudah`, value: b.powerAfter !== null ? Number(b.powerAfter.toFixed(2)) : null, unit: 'µV²', kind: dataset.isSyntheticCalibration ? 'DEMO' : 'Dihitung' },
            { id: 'eeg.band.total.after', label: 'Daya Total 5 Pita (P_total)', value: Number(chComp.totalBandPowerAfter.toFixed(2)), unit: 'µV²', kind: dataset.isSyntheticCalibration ? 'DEMO' : 'Dihitung' },
          ],
          steps:
            b.supported && b.relativeAfterPct !== null
              ? [`(${b.powerAfter?.toFixed(2)} / ${chComp.totalBandPowerAfter.toFixed(2)}) × 100% = ${b.relativeAfterPct.toFixed(1)}%`]
              : ['Tidak tersedia.'],
          code_ref: 'src/dsp/eegOffline.ts::runOfflineEegFiltering',
          reference_ids: ['ref_6'],
          status: b.supported ? 'terhitung' : 'melebihi_nyquist',
          catatan: 'Proporsi energi pita terhadap jumlah daya lima pita EEG (0,5–40 Hz).',
          source: sourceLabel,
          page: 'eeg',
        })
      );
    }

    records.push(
      wrapWithProvenance({
        id: 'eeg.band.total.before',
        label: `P_total 5 Pita EEG Sebelum Filter (${focusChannel})`,
        value: Number(chComp.totalBandPowerBefore.toFixed(2)),
        unit: 'µV²',
        kind: dataset.isSyntheticCalibration ? 'DEMO' : 'Dihitung',
        formula_latex: 'P_{\\text{total,raw}} = P_{\\Delta} + P_{\\Theta} + P_{\\alpha} + P_{\\beta} + P_{\\gamma}',
        inputs: chComp.bands
          .filter((b) => b.supported)
          .map((b) => ({
            id: `eeg.band.${b.band.toLowerCase()}.before`,
            label: `Pita ${b.band}`,
            value: b.powerBefore !== null ? Number(b.powerBefore.toFixed(2)) : null,
            unit: 'µV²',
            kind: dataset.isSyntheticCalibration ? 'DEMO' : 'Dihitung',
          })),
        steps: [`Penjumlahan daya terintegrasi dari semua pita yang didukung Nyquist = ${chComp.totalBandPowerBefore.toFixed(2)} µV².`],
        code_ref: 'src/dsp/eegOffline.ts::runOfflineEegFiltering',
        reference_ids: ['ref_5', 'ref_6'],
        status: 'terhitung',
        catatan: 'Total daya spektral lima pita standar EEG (0,5–40 Hz) sebelum filtering.',
        source: sourceLabel,
        page: 'eeg',
      }),
      wrapWithProvenance({
        id: 'eeg.band.total.after',
        label: `P_total 5 Pita EEG Sesudah Filter (${focusChannel})`,
        value: Number(chComp.totalBandPowerAfter.toFixed(2)),
        unit: 'µV²',
        kind: dataset.isSyntheticCalibration ? 'DEMO' : 'Dihitung',
        formula_latex: 'P_{\\text{total,filt}} = P_{\\Delta} + P_{\\Theta} + P_{\\alpha} + P_{\\beta} + P_{\\gamma}',
        inputs: chComp.bands
          .filter((b) => b.supported)
          .map((b) => ({
            id: `eeg.band.${b.band.toLowerCase()}.after`,
            label: `Pita ${b.band}`,
            value: b.powerAfter !== null ? Number(b.powerAfter.toFixed(2)) : null,
            unit: 'µV²',
            kind: dataset.isSyntheticCalibration ? 'DEMO' : 'Dihitung',
          })),
        steps: [`Penjumlahan daya pasca-filter dari semua pita yang didukung Nyquist = ${chComp.totalBandPowerAfter.toFixed(2)} µV².`],
        code_ref: 'src/dsp/eegOffline.ts::runOfflineEegFiltering',
        reference_ids: ['ref_5', 'ref_6'],
        status: 'terhitung',
        catatan: 'Total daya spektral lima pita standar EEG (0,5–40 Hz) sesudah filtering.',
        source: sourceLabel,
        page: 'eeg',
      })
    );
  }

  return records;
}

export function buildRelationshipProvenance(
  result: RelationshipAnalysisResult | null,
  cfg: Pick<
    RelationshipConfig,
    'audioVersionLabel' | 'eegChannel' | 'trialIndex' | 'triggerOffsetSec' | 'envelopeCutoffHz' | 'maxLagMs' | 'trfRidgeLambda' | 'permutations' | 'hasTriggerAlignment'
  >,
  selectedAudio: AudioSignalData | null,
  eegDataset: EegDataset | null
): ProvenanceRecord[] {
  const isDemo = Boolean(selectedAudio?.isDemoData || eegDataset?.isSyntheticCalibration);
  const metricKind: ProvenanceKind = isDemo ? 'DEMO' : 'Dihitung';
  const records: ProvenanceRecord[] = [
    wrapWithProvenance({
      id: 'rel.param.envelope_cutoff',
      label: 'Cutoff Low-pass Envelope Audio',
      value: cfg.envelopeCutoffHz,
      unit: 'Hz',
      kind: 'Parameter',
      formula_latex: 'e(t) = \\text{LPF}_{f_c}(|x(t)|),\\quad f_c = ' + cfg.envelopeCutoffHz + '\\;\\text{Hz}',
      inputs: [{ id: 'param.relationship.envelope_cutoff_hz', label: 'Default params.yaml', value: 12, unit: 'Hz', kind: 'Parameter' }],
      steps: [`Ekstraksi penyearah gelombang penuh |x[n]| diikuti filter IIR Butterworth orde-2 fase-nol pada ${cfg.envelopeCutoffHz} Hz.`],
      code_ref: 'src/dsp/relationship.ts::extractAudioEnvelope',
      reference_ids: ['ref_8', 'ref_9'],
      status: 'aktif',
      catatan: 'Menangkap kontur modulasi amplitudo ucapan pada pita lambat.',
      source: 'Konfigurasi Relasi Audio–EEG',
      page: 'relationship',
    }),
    wrapWithProvenance({
      id: 'rel.param.max_lag_ms',
      label: 'Lag Maksimum Korelasi Silang',
      value: cfg.maxLagMs,
      unit: 'ms',
      kind: 'Parameter',
      formula_latex: '\\tau \\in [-\\tau_{\\max}, +\\tau_{\\max}],\\quad \\tau_{\\max} = ' + cfg.maxLagMs + '\\;\\text{ms}',
      inputs: [{ id: 'param.relationship.max_lag_ms', label: 'Default params.yaml', value: 500, unit: 'ms', kind: 'Parameter' }],
      steps: [`Mengevaluasi lag ±${cfg.maxLagMs} ms pada frekuensi cuplik EEG.`],
      code_ref: 'src/dsp/relationship.ts::runAudioEegRelationshipAnalysis',
      reference_ids: ['ref_8', 'ref_9'],
      status: 'aktif',
      catatan: 'Rentang geser temporal untuk mencari korelasi silang puncak.',
      source: 'Konfigurasi Relasi Audio–EEG',
      page: 'relationship',
    }),
    wrapWithProvenance({
      id: 'rel.param.lambda',
      label: 'Regularisasi Ridge TRF (λ)',
      value: cfg.trfRidgeLambda,
      unit: 'tanpa satuan',
      kind: 'Parameter',
      formula_latex: '\\mathbf{w} = \\left(\\mathbf{X}^T\\mathbf{X} + \\lambda N \\mathbf{I}\\right)^{-1}\\mathbf{X}^T\\mathbf{y}',
      inputs: [{ id: 'param.relationship.trf_ridge_lambda', label: 'Default params.yaml', value: 1.0, unit: '-', kind: 'Parameter' }],
      steps: [`Parameter penalti L2 Ridge disetel ke λ = ${cfg.trfRidgeLambda}.`],
      code_ref: 'src/dsp/relationship.ts::runAudioEegRelationshipAnalysis',
      reference_ids: ['ref_8'],
      status: 'aktif',
      catatan: 'Mencegah multikolinearitas pada matriks desain Toeplitz lag envelope.',
      source: 'Konfigurasi Relasi Audio–EEG',
      page: 'relationship',
    }),
    wrapWithProvenance({
      id: 'rel.param.permutations',
      label: 'Jumlah Uji Permutasi Sirkular',
      value: cfg.permutations,
      unit: 'permutasi',
      kind: 'Parameter',
      formula_latex: 'p = \\frac{\\#\\{|r_{\\text{null}}| \\ge |r_{\\text{obs}}|\\} + 1}{K + 1},\\quad K = ' + cfg.permutations,
      inputs: [{ id: 'param.relationship.permutations', label: 'Default params.yaml', value: 60, unit: 'permutasi', kind: 'Parameter' }],
      steps: [`Melakukan ${cfg.permutations} pergeseran sirkular terhadap envelope audio untuk membentuk distribusi nol.`],
      code_ref: 'src/dsp/relationship.ts::runAudioEegRelationshipAnalysis',
      reference_ids: ['ref_8'],
      status: 'aktif',
      catatan: 'Pergeseran sirkular menjaga struktur autokorelasi temporal sinyal asli.',
      source: 'params.yaml',
      page: 'relationship',
    }),
  ];

  if (result) {
    records.push(
      wrapWithProvenance({
        id: 'rel.metric.peak_corr',
        label: 'Korelasi Silang Puncak (r)',
        value: Number(result.peakCorrelation.toFixed(3)),
        unit: 'r',
        kind: metricKind,
        formula_latex: 'r_{\\text{peak}} = \\arg\\max_{\\tau} |R_{xy}(\\tau)|,\\quad R_{xy}(\\tau) = \\frac{1}{N}\\sum_{t} z_e(t)\\,z_{\\text{EEG}}(t+\\tau)',
        inputs: [
          { id: 'rel.param.envelope_cutoff', label: 'Cutoff Envelope', value: cfg.envelopeCutoffHz, unit: 'Hz', kind: 'Parameter' },
          { id: 'rel.param.max_lag_ms', label: 'Batas Lag', value: cfg.maxLagMs, unit: 'ms', kind: 'Parameter' },
          { label: 'Sampel Terselaraskan', value: result.alignedSamples, unit: 'sampel', kind: metricKind },
        ],
        steps: [
          `Envelope audio (${cfg.audioVersionLabel}) di-resample ke ${result.sampleRateHz} Hz dan dinormalisasi Z-score.`,
          `Puncak |r| ditemukan sebesar ${result.peakCorrelation.toFixed(4)} pada lag ${result.peakLagMs.toFixed(1)} ms.`,
        ],
        code_ref: 'src/dsp/relationship.ts::runAudioEegRelationshipAnalysis',
        reference_ids: ['ref_8', 'ref_9'],
        status: result.hasTriggerAlignment ? 'tersinkronisasi' : 'eksploratori',
        catatan: result.hasTriggerAlignment
          ? 'Dihitung dengan konfirmasi penyelarasan trigger pengguna.'
          : 'Eksploratori tanpa trigger eksperimental; tidak menyiratkan hubungan kausal.',
        source: `${selectedAudio?.name ?? 'Audio'} × ${eegDataset?.name ?? 'EEG'} (${cfg.eegChannel})`,
        page: 'relationship',
      }),
      wrapWithProvenance({
        id: 'rel.metric.peak_lag_ms',
        label: 'Lag Korelasi Silang Puncak',
        value: Number(result.peakLagMs.toFixed(1)),
        unit: 'ms',
        kind: metricKind,
        formula_latex: '\\tau_{\\text{peak}} = \\frac{k_{\\text{peak}}}{F_{s,\\text{EEG}}} \\times 1000',
        inputs: [
          { id: 'rel.metric.peak_corr', label: 'Korelasi Puncak', value: Number(result.peakCorrelation.toFixed(3)), unit: 'r', kind: metricKind },
        ],
        steps: [`Lag optimal berada pada ${result.peakLagMs.toFixed(1)} ms dalam rentang ±${cfg.maxLagMs} ms.`],
        code_ref: 'src/dsp/relationship.ts::runAudioEegRelationshipAnalysis',
        reference_ids: ['ref_8', 'ref_9'],
        status: 'terhitung',
        catatan: 'Menunjukkan pergeseran waktu di mana kesesuaian linier envelope dan EEG paling kuat.',
        source: 'Cross-Correlation Audio–EEG',
        page: 'relationship',
      }),
      wrapWithProvenance({
        id: 'rel.metric.coherence',
        label: 'Koherensi Spektral Rata-rata (1–12 Hz)',
        value: Number(result.meanCoherenceLowBand.toFixed(3)),
        unit: 'Cxy',
        kind: metricKind,
        formula_latex: 'C_{xy}(f) = \\frac{|P_{xy}(f)|^2}{P_{xx}(f)\\cdot P_{yy}(f)},\\quad \\overline{C} = \\text{mean}_{1 \\le f \\le 12\\,\\text{Hz}} C_{xy}(f)',
        inputs: [
          { id: 'param.relationship.coherence_band_hz', label: 'Pita Koherensi', value: '1–12', unit: 'Hz', kind: 'Rujukan' },
        ],
        steps: [
          `Menghitung cross-spectral density Welch (FFT 128, jendela Hann, overlap 50%).`,
          `Rata-rata koherensi pada bin 1–12 Hz = ${result.meanCoherenceLowBand.toFixed(4)}.`,
        ],
        code_ref: 'src/dsp/relationship.ts::computeWelchCoherence',
        reference_ids: ['ref_5', 'ref_9'],
        status: 'terhitung',
        catatan: 'Koherensi bernilai [0, 1] dan mengukur konsistensi spektral antar dua deret waktu.',
        source: 'Welch Coherence',
        page: 'relationship',
      }),
      wrapWithProvenance({
        id: 'rel.metric.trf_r',
        label: `Skor Prediksi TRF (${cfg.audioVersionLabel})`,
        value: Number(result.predictionScoreR.toFixed(3)),
        unit: 'r',
        kind: metricKind,
        formula_latex: 'r_{\\text{TRF}} = \\text{corr}(\\mathbf{X}\\hat{\\mathbf{w}}, \\mathbf{y}),\\quad \\tau \\in [0, ' + (result.trfLagsMs[result.trfLagsMs.length - 1] ?? 350) + ']\\,\\text{ms}',
        inputs: [
          { id: 'rel.param.lambda', label: 'Regularisasi Ridge (λ)', value: cfg.trfRidgeLambda, unit: '-', kind: 'Parameter' },
          { id: 'param.relationship.trf_lag_max_ms', label: 'Rentang Lag TRF', value: `0–${result.trfLagsMs[result.trfLagsMs.length - 1] ?? 350}`, unit: 'ms', kind: 'Parameter' },
          { id: 'param.relationship.trf_steps', label: 'Basis Lag TRF', value: 15, unit: 'titik', kind: 'Parameter' },
        ],
        steps: [
          `Menyusun matriks lag Toeplitz pada 15 titik lag (0–${result.trfLagsMs[result.trfLagsMs.length - 1] ?? 350} ms) dan menyelesaikan sistem linear Ridge (λ = ${cfg.trfRidgeLambda}).`,
          `Korelasi antara prediksi model maju Xŵ dan sinyal EEG = ${result.predictionScoreR.toFixed(4)}.`,
        ],
        code_ref: 'src/dsp/relationship.ts::runAudioEegRelationshipAnalysis',
        reference_ids: ['ref_8'],
        status: 'terhitung',
        catatan: 'Evaluasi kemampuan model maju envelope audio memprediksi fluktuasi EEG.',
        source: `TRF Forward Model (${cfg.audioVersionLabel})`,
        page: 'relationship',
      }),
      wrapWithProvenance({
        id: 'rel.metric.perm_p',
        label: 'p-value Uji Permutasi Sirkular',
        value: Number(result.permutationPValue.toFixed(3)),
        unit: 'p-value',
        kind: metricKind,
        formula_latex: 'p = \\frac{\\text{exceedCount} + 1}{K + 1}',
        inputs: [
          { id: 'rel.metric.trf_r', label: 'Skor Prediksi TRF', value: Number(result.predictionScoreR.toFixed(3)), unit: 'r', kind: metricKind },
          { id: 'rel.param.permutations', label: 'Jumlah Permutasi (K)', value: cfg.permutations, unit: 'permutasi', kind: 'Parameter' },
        ],
        steps: [
          `Membandingkan |r_obs| = ${Math.abs(result.predictionScoreR).toFixed(3)} terhadap ${cfg.permutations} pergeseran sirkular.`,
          `Diperoleh p = ${result.permutationPValue.toFixed(3)}.`,
        ],
        code_ref: 'src/dsp/relationship.ts::runAudioEegRelationshipAnalysis',
        reference_ids: ['ref_8'],
        status: 'terhitung',
        catatan: 'p < 0,05 baru bermakna secara statistik apabila rekaman benar-benar tersinkronisasi trigger eksperimental.',
        source: 'Circular-Shift Permutation Test',
        page: 'relationship',
      })
    );
  }

  return records;
}

export interface LabProvenanceContext {
  sourceMode: 'synthetic' | 'audio' | 'eeg';
  datasetName?: string;
  channelName?: string;
  isDemoData?: boolean;
  effectiveFs?: number;
  windowStartSec?: number;
  windowDurSec?: number;
}

export function buildLabProvenance(
  params: SignalLabParams,
  ctx?: LabProvenanceContext
): ProvenanceRecord[] {
  const mode = ctx?.sourceMode ?? 'synthetic';
  const isRealInput = mode !== 'synthetic' && !ctx?.isDemoData;
  const fs = ctx?.effectiveFs ?? params.sampleRateHz;
  const nyquist = fs / 2;
  const dataKind: ProvenanceKind = isRealInput ? 'Terukur' : 'DEMO';
  const sourceLabel =
    mode === 'audio'
      ? `Audio Input (${ctx?.datasetName ?? 'Rekaman Audio'})`
      : mode === 'eeg'
        ? `Dataset EEG (${ctx?.datasetName ?? 'EEG'} · ${ctx?.channelName ?? 'CH'})`
        : 'Laboratorium Sinyal (DEMO)';

  return [
    wrapWithProvenance({
      id: 'lab.param.fs',
      label: isRealInput ? 'Sampling Rate Aktif (Fs)' : 'Sampling Rate Simulasi (Fs)',
      value: fs,
      unit: 'Hz',
      kind: dataKind,
      formula_latex: 'F_s = ' + fs + '\\;\\text{Hz},\\quad f_{\\text{Nyquist}} = \\frac{F_s}{2} = ' + nyquist + '\\;\\text{Hz}',
      inputs: [{ id: 'param.lab.sample_rate_hz', label: 'Default params.yaml', value: 1000, unit: 'Hz', kind: 'Parameter' }],
      steps: [
        mode === 'synthetic'
          ? `Menghasilkan N = ${fs} sampel untuk simulasi berdurasi 1,0 detik.`
          : `Mengambil segmen ${ctx?.windowDurSec?.toFixed(2) ?? '1.00'} s (mulai ${(ctx?.windowStartSec ?? 0).toFixed(2)} s) pada Fs efektif ${fs} Hz dari ${ctx?.datasetName ?? 'berkas'}.`,
      ],
      code_ref: 'src/pages/SignalLaboratory.tsx::sim',
      reference_ids: ['ref_11'],
      status: isRealInput ? 'data_nyata' : 'simulasi',
      catatan: isRealInput
        ? 'Berasal dari dataset audio/EEG aktual yang dimuat pengguna.'
        : 'Parameter simulasi edukasional (bukan data pengukuran fisik).',
      source: sourceLabel,
      page: 'lab',
    }),
    wrapWithProvenance({
      id: 'lab.metric.nyquist',
      label: 'Batas Frekuensi Nyquist',
      value: nyquist,
      unit: 'Hz',
      kind: 'Dihitung',
      formula_latex: 'f_{\\text{Nyquist}} = \\frac{F_s}{2}',
      inputs: [{ id: 'lab.param.fs', label: 'Sampling Rate Aktif', value: fs, unit: 'Hz', kind: dataKind }],
      steps: [`f_Nyquist = ${fs} / 2 = ${nyquist} Hz`],
      code_ref: 'src/pages/SignalLaboratory.tsx::nyquist',
      reference_ids: ['ref_11'],
      status: 'terhitung',
      catatan: 'Frekuensi komponen di atas f_Nyquist mengalami pelipatan spektrum (aliasing).',
      source: 'Teorema Nyquist–Shannon',
      page: 'lab',
    }),
    wrapWithProvenance({
      id: 'lab.param.f1',
      label: 'Frekuensi Sinusoidal f₁',
      value: params.freq1Hz,
      unit: 'Hz',
      kind: 'DEMO',
      formula_latex: 's_1[n] = A \\sin\\!\\left(2\\pi f_1 \\frac{n}{F_s} + \\phi\\right)',
      inputs: [],
      steps: [`f₁ disetel ke ${params.freq1Hz} Hz.`],
      code_ref: 'src/pages/SignalLaboratory.tsx::sim',
      reference_ids: ['ref_11'],
      status: 'simulasi',
      catatan: 'Sinyal uji sintetis.',
      source: 'Laboratorium Sinyal (DEMO)',
      page: 'lab',
    }),
    wrapWithProvenance({
      id: 'lab.param.f2',
      label: 'Frekuensi Komposit f₂',
      value: params.freq2Hz,
      unit: 'Hz',
      kind: 'DEMO',
      formula_latex: 's_2[n] = 0.45 A \\sin\\!\\left(2\\pi f_2 \\frac{n}{F_s}\\right)',
      inputs: [],
      steps: [`f₂ disetel ke ${params.freq2Hz} Hz.`],
      code_ref: 'src/pages/SignalLaboratory.tsx::sim',
      reference_ids: ['ref_11'],
      status: 'simulasi',
      catatan: 'Komponen frekuensi kedua untuk simulasi komposit dan efek aliasing/filter.',
      source: 'Laboratorium Sinyal (DEMO)',
      page: 'lab',
    }),
    wrapWithProvenance({
      id: 'lab.param.amp_phase',
      label: 'Amplitudo & Fase Awal',
      value: `${params.amplitude.toFixed(2)} · ${params.phaseRad.toFixed(2)}`,
      unit: 'norm · rad',
      kind: 'DEMO',
      formula_latex: 'A = ' + params.amplitude.toFixed(2) + ',\\quad \\phi = ' + params.phaseRad.toFixed(2) + '\\;\\text{rad}',
      inputs: [],
      steps: [`Mengatur amplitudo puncak dan pergeseran fase gelombang sinusoidal.`],
      code_ref: 'src/pages/SignalLaboratory.tsx::sim',
      reference_ids: ['ref_11'],
      status: 'simulasi',
      catatan: 'Parameter pembangkitan sinyal simulasi.',
      source: 'Laboratorium Sinyal (DEMO)',
      page: 'lab',
    }),
    wrapWithProvenance({
      id: 'lab.param.bits',
      label: 'Resolusi Kuantisasi (B-bit)',
      value: params.quantizationBits,
      unit: 'bit',
      kind: 'Parameter',
      formula_latex: 'L = 2^B - 1 = ' + (Math.pow(2, params.quantizationBits) - 1) + ',\\quad \\Delta_q = \\frac{2 R}{2^B - 1}',
      inputs: [],
      steps: [`Kuantisasi seragam ${params.quantizationBits}-bit menghasilkan ${Math.pow(2, params.quantizationBits) - 1} tingkat diskretisasi.`],
      code_ref: 'src/pages/SignalLaboratory.tsx::sim',
      reference_ids: ['ref_11'],
      status: 'aktif',
      catatan: 'Mengukur pengaruh kedalaman bit terhadap galat kuantisasi sinyal.',
      source: sourceLabel,
      page: 'lab',
    }),
    wrapWithProvenance({
      id: 'lab.param.noise',
      label: 'Level Noise Tambahan (σ)',
      value: Number(params.noiseStd.toFixed(2)),
      unit: mode === 'eeg' ? 'µV' : 'amp',
      kind: 'Parameter',
      formula_latex: 'x_{\\text{noisy}}[n] = x[n] + \\eta[n],\\quad \\sigma = ' + params.noiseStd.toFixed(2),
      inputs: [],
      steps: [`Derau deterministik LCG PRNG ditambahkan dengan skala σ = ${params.noiseStd.toFixed(2)} (0 = sinyal murni tanpa tambahan noise).`],
      code_ref: 'src/pages/SignalLaboratory.tsx::sim',
      reference_ids: ['ref_11'],
      status: 'aktif',
      catatan: 'Gunakan 0.00 untuk memproses sinyal masukan murni tanpa injeksi noise uji.',
      source: sourceLabel,
      page: 'lab',
    }),
    wrapWithProvenance({
      id: 'lab.param.cutoff',
      label: 'Cutoff Filter Aktif',
      value: params.cutoffHz,
      unit: 'Hz',
      kind: 'Parameter',
      formula_latex: 'f_c = ' + params.cutoffHz + '\\;\\text{Hz}',
      inputs: [],
      steps: [`Frekuensi cutoff filter digital aktif: ${params.cutoffHz} Hz (Nyquist ${nyquist} Hz).`],
      code_ref: 'src/pages/SignalLaboratory.tsx::sim',
      reference_ids: ['ref_3'],
      status: 'aktif',
      catatan: 'Parameter cutoff filter yang langsung diterapkan secara interaktif.',
      source: sourceLabel,
      page: 'lab',
    }),
    wrapWithProvenance({
      id: 'lab.param.order',
      label: 'Orde Filter Aktif',
      value: params.filterOrder,
      unit: 'orde',
      kind: 'Parameter',
      formula_latex: 'M = ' + params.filterOrder,
      inputs: [],
      steps: [`Arsitektur ${params.filterArchitecture} (${params.filterType}) orde ${params.filterOrder}.`],
      code_ref: 'src/pages/SignalLaboratory.tsx::sim',
      reference_ids: ['ref_3', 'ref_4'],
      status: 'aktif',
      catatan: 'Orde filter digital.',
      source: sourceLabel,
      page: 'lab',
    }),
  ];
}
