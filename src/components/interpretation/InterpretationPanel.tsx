import React from 'react';
import { MethodComparisonResult } from '../../dsp/blockProcessor';
import { EegDataset, EegProcessingOutput } from '../../dsp/eegOffline';
import {
  AudioSignalData,
  FilterConfig,
  NavPageId,
  RelationshipAnalysisResult,
  SignalLabParams,
} from '../../types/sonora';

export interface InterpretationDataContext {
  activePage: NavPageId;
  activeAudioMethod: 'fir' | 'iir' | 'spectral';
  noisyAudio: AudioSignalData | null;
  referenceAudio: AudioSignalData | null;
  audioResults: MethodComparisonResult[];
  firConfig: FilterConfig;
  iirConfig: FilterConfig;
  eegDataset: EegDataset | null;
  eegOutput: EegProcessingOutput | null;
  eegFocusChannel: string;
  relationshipResult: RelationshipAnalysisResult | null;
  labParams: SignalLabParams;
}

interface InterpretationBlock {
  whatAnalyzed: string;
  whatGraphRepresents: string;
  whatChanged: string;
  whatSpectrumIndicates: string;
  scientificMeaning: string;
  limitations: string;
}

function buildInterpretation(ctx: InterpretationDataContext): InterpretationBlock {
  const { activePage } = ctx;

  if (activePage === 'audio' || activePage === 'evaluation') {
    const activeRes = ctx.audioResults.find((r) => r.methodId === ctx.activeAudioMethod) ?? ctx.audioResults[0];
    const audioName = ctx.noisyAudio ? ctx.noisyAudio.name : 'belum ada audio';
    const fs = ctx.noisyAudio ? `${ctx.noisyAudio.sampleRate.toLocaleString('id-ID')} Hz` : '—';
    const dur = ctx.noisyAudio ? `${ctx.noisyAudio.durationSec.toFixed(2)} detik` : '—';

    if (!ctx.noisyAudio) {
      return {
        whatAnalyzed: 'Modul reduksi noise audio siap menerima rekaman WAV/MP3/FLAC atau tangkapan mikrofon.',
        whatGraphRepresents: 'Grafik akan menampilkan bentuk gelombang amplitudo waktu dan spektrogram STFT sebelum serta sesudah pemrosesan.',
        whatChanged: 'Belum ada pemrosesan filter yang dijalankan pada sesi ini.',
        whatSpectrumIndicates: 'Spektrum frekuensi akan menunjukkan distribusi energi sinyal target terhadap pita noise.',
        scientificMeaning: 'Reduksi noise bertujuan menaikkan rasio sinyal-terhadap-derau (SNR) tanpa merusak komponen spektral utama.',
        limitations: 'Metrik SNR, MSE, dan RMSE terhadap referensi bersih hanya dapat dihitung jika sinyal referensi bersih tersedia.',
      };
    }

    const methodDesc =
      ctx.activeAudioMethod === 'fir'
        ? `Filter FIR Windowed-Sinc (${ctx.firConfig.type}, orde ${ctx.firConfig.order}, cutoff ${ctx.firConfig.cutoffHz} Hz)`
        : ctx.activeAudioMethod === 'iir'
          ? `Filter IIR Butterworth (${ctx.iirConfig.type}, orde ${ctx.iirConfig.order}, cutoff ${ctx.iirConfig.cutoffHz} Hz)`
          : 'Spectral Subtraction berbasis STFT dan estimasi spektrum noise';

    const changeText = activeRes
      ? `Setelah menjalankan ${activeRes.methodLabel}, waktu komputasi rata-rata tercatat ${activeRes.computePerBlockMs.toFixed(3)} ms per blok` +
        (activeRes.outputSnrDb !== null
          ? `, dengan ${activeRes.snrIsEstimate ? 'estimasi ' : ''}SNR keluaran ${activeRes.outputSnrDb.toFixed(2)} dB` +
            (activeRes.snrImprovementDb !== null
              ? ` (perubahan ${activeRes.snrImprovementDb >= 0 ? '+' : ''}${activeRes.snrImprovementDb.toFixed(2)} dB).`
              : '.')
          : '.')
      : `Konfigurasi aktif adalah ${methodDesc}. Jalankan pemrosesan untuk menghitung perubahan kuantitatif.`;

    return {
      whatAnalyzed: `Sinyal audio "${audioName}" dengan frekuensi cuplik ${fs} dan durasi ${dur}${ctx.noisyAudio.isDemoData ? ' (DEMO DATA)' : ''}.`,
      whatGraphRepresents:
        'Plot gelombang membandingkan amplitudo sinyal bising asli terhadap sinyal hasil reduksi noise pada sumbu waktu tersinkronisasi, sedangkan spektrogram STFT memetakan energi frekuensi (dB) terhadap waktu.',
      whatChanged: changeText,
      whatSpectrumIndicates:
        ctx.activeAudioMethod === 'spectral'
          ? 'Spektrogram sesudah pemrosesan menunjukkan pengurangan lantai noise spektral pada bin frekuensi yang mendekati profil noise estimasi.'
          : 'Respons frekuensi filter memperlihatkan pita lulus (passband) yang mempertahankan energi sinyal dan pita henti (stopband) yang meredam komponen frekuensi pengganggu.',
      scientificMeaning:
        activeRes && activeRes.snrImprovementDb !== null
          ? activeRes.snrImprovementDb > 0
            ? `Peningkatan SNR sebesar +${activeRes.snrImprovementDb.toFixed(2)} dB mengindikasikan energi gangguan di luar pita sinyal target berhasil ditekan relatif terhadap sinyal acuan.`
            : `Perubahan SNR negatif (${activeRes.snrImprovementDb.toFixed(2)} dB) menandakan frekuensi cutoff atau faktor pengurangan terlalu agresif sehingga ikut meredam komponen sinyal target.`
          : 'Perbandingan FIR (fase linear), IIR Butterworth (efisien orde rendah), dan Spectral Subtraction (adaptif stasioner) memperlihatkan trade-off antara akurasi spektral, artefak musikal, dan latensi komputasi.',
      limitations: ctx.referenceAudio
        ? 'Evaluasi MSE/RMSE sangat sensitif terhadap pergeseran fase; oleh karena itu filter fase-nol atau penjajaran sampel diperlukan agar perbandingan akurat.'
        : 'Tidak ada referensi bersih yang tersedia, sehingga MSE dan RMSE tidak dapat dihitung dan estimasi SNR hanya bersifat aproksimasi dari segmen noise awal.',
    };
  }

  if (activePage === 'eeg') {
    if (!ctx.eegDataset) {
      return {
        whatAnalyzed: 'Modul Analisis EEG menunggu unggahan berkas rekaman EEG (.csv, .edf, .json, atau persiapan .bdf/.fif).',
        whatGraphRepresents: 'Grafik akan memvisualisasikan gelombang EEG multi-kanal (µV), spektrum FFT/Welch PSD (µV²/Hz), serta spektrogram waktu-frekuensi.',
        whatChanged: 'Belum ada pemrosesan band-pass atau ekstraksi pita frekuensi EEG yang dijalankan.',
        whatSpectrumIndicates: 'Analisis PSD memisahkan kontribusi pita Delta (0,5–4 Hz), Theta (4–8 Hz), Alpha (8–13 Hz), Beta (13–30 Hz), dan Gamma (30–40 Hz).',
        scientificMeaning: 'Distribusi daya relatif antar pita frekuensi mencerminkan karakteristik osilasi spektral pada kanal EEG terpilih.',
        limitations: 'Analisis EEG di browser berjalan secara offline. Berkas BDF/FIF memerlukan backend Python MNE-Python untuk pembacaan metadata penuh.',
      };
    }

    const ch = ctx.eegFocusChannel || ctx.eegDataset.channelNames[0];
    const chRes = ctx.eegOutput?.channelResults[ch];
    const row = ctx.eegOutput?.evaluationRows.find((r) => r.channel === ch);
    const alphaBand = chRes?.bands.find((b) => b.band === 'Alpha');
    const nyq = ctx.eegDataset.samplingRateHz / 2;

    return {
      whatAnalyzed: `Dataset EEG "${ctx.eegDataset.name}" (${ctx.eegDataset.channelNames.length} kanal, Fs = ${ctx.eegDataset.samplingRateHz} Hz, durasi ${ctx.eegDataset.durationSec.toFixed(2)} s) pada kanal fokus ${ch}${ctx.eegDataset.isSyntheticCalibration ? ' — sinyal kalibrasi sintetis non-fisiologis' : ''}.`,
      whatGraphRepresents:
        'Tampilan multi-kanal menampilkan variasi potensial listrik (µV) terhadap waktu, sedangkan kurva Welch PSD membandingkan kerapatan daya spektral sebelum dan sesudah filtering.',
      whatChanged: row
        ? `Filtering offline (${row.filterSummary}) mengubah daya total sinyal pada kanal ${ch} dari ${row.powerBeforeUv2.toFixed(2)} µV² menjadi ${row.powerAfterUv2.toFixed(2)} µV² (${row.powerChangePct.toFixed(1)}%) dalam ${row.processingTimeMs.toFixed(2)} ms.`
        : 'Dataset telah dimuat. Jalankan filter digital EEG untuk melihat perubahan daya spektral sebelum dan sesudah filtering.',
      whatSpectrumIndicates:
        alphaBand && alphaBand.supported && alphaBand.relativeAfterPct !== null
          ? `Pada batas Nyquist ${nyq} Hz, pita Alpha (8–13 Hz) menyumbang ${alphaBand.relativeAfterPct.toFixed(1)}% dari daya total pita terukur setelah filtering.`
          : `Batas frekuensi Nyquist dataset adalah ${nyq} Hz; pita frekuensi yang melebihi batas Nyquist tidak dievaluasi untuk mencegah kesalahan aliasing.`,
      scientificMeaning:
        'Filtering band-pass dan notch membantu mengisolasi rentang osilasi saraf target sekaligus menekan drift frekuensi sangat rendah serta interferensi jala-jala 50/60 Hz.',
      limitations:
        'Penurunan daya total EEG tidak otomatis berarti kualitas sinyal meningkat—cutoff yang terlalu sempit dapat meredam aktivitas fisiologis. Dataset yang diunggah harus memiliki satuan amplitudo yang terkalibrasi (mis. µV).',
    };
  }

  if (activePage === 'relationship') {
    const r = ctx.relationshipResult;
    if (!r) {
      return {
        whatAnalyzed: 'Modul Relasi Audio–EEG mengeksplorasi hubungan temporal antara envelope amplitudo stimulus audio dan sinyal kanal EEG.',
        whatGraphRepresents: 'Grafik akan menampilkan envelope audio, gelombang EEG tersinkronisasi, fungsi korelasi silang (cross-correlation), koherensi spektral, dan bobot Temporal Response Function (TRF).',
        whatChanged: 'Belum ada perhitungan korelasi silang, koherensi, atau TRF yang dijalankan.',
        whatSpectrumIndicates: 'Koherensi mengukur konsistensi fase-amplitudo antara envelope audio dan EEG pada frekuensi rendah (1–12 Hz).',
        scientificMeaning: 'TRF memodelkan respons linier sistem terhadap modulasi amplitudo stimulus audio pada berbagai lag waktu.',
        limitations: 'Korelasi eksploratori antara audio dan EEG yang tidak direkam dalam sesi eksperimen yang sama tidak membuktikan respons otak terhadap stimulus tersebut.',
      };
    }

    return {
      whatAnalyzed: `Analisis hubungan temporal pada ${r.alignedSamples} sampel terselaraskan (${r.durationSec.toFixed(2)} s pada ${r.sampleRateHz} Hz). Status sinkronisasi trigger: ${r.hasTriggerAlignment ? 'Tersinkronisasi Trigger' : 'Eksploratori Tanpa Trigger Eksperimental'}.`,
      whatGraphRepresents:
        'Panel menampilkan perbandingan Z-score envelope audio vs EEG, kurva korelasi silang terhadap lag (ms), koherensi spektral (0–30 Hz), serta bobot TRF (0–350 ms).',
      whatChanged: `Korelasi silang puncak terukur sebesar r = ${r.peakCorrelation.toFixed(3)} pada lag ${r.peakLagMs.toFixed(1)} ms; koherensi rata-rata pita 1–12 Hz sebesar ${r.meanCoherenceLowBand.toFixed(3)}.`,
      whatSpectrumIndicates:
        `Skor prediksi model maju TRF Ridge menghasilkan r = ${r.predictionScoreR.toFixed(3)} dengan p-value uji permutasi sirkular sebesar p = ${r.permutationPValue.toFixed(3)}.`,
      scientificMeaning: r.hasTriggerAlignment
        ? 'Nilai korelasi silang dan TRF menunjukkan seberapa kuat variasi envelope akustik memprediksi fluktuasi EEG pada jendela lag fisiologis.'
        : 'Hasil ini murni bersifat eksploratori karena stimulus audio dan rekaman EEG belum diverifikasi berasal dari perekaman serempak dengan trigger stimulus.',
      limitations:
        'Korelasi atau koherensi tidak menyiratkan hubungan kausalitas. Jangan menyimpulkan bahwa versi audio terfilter mengubah respons otak apabila EEG tidak direkam saat subjek mendengarkan audio tersebut.',
    };
  }

  if (activePage === 'lab') {
    const p = ctx.labParams;
    const nyquist = p.sampleRateHz / 2;
    const aliased = p.freq1Hz >= nyquist || p.freq2Hz >= nyquist;
    return {
      whatAnalyzed: `Simulasi sinyal sintetis edukasional (${p.topic}) dengan Fs = ${p.sampleRateHz} Hz, f₁ = ${p.freq1Hz} Hz, f₂ = ${p.freq2Hz} Hz, kuantisasi ${p.quantizationBits}-bit, dan noise σ = ${p.noiseStd.toFixed(2)}.`,
      whatGraphRepresents:
        'Grafik membandingkan sinyal domain waktu sebelum dan sesudah proses kuantisasi/filtering serta spektrum magnitudo FFT dan spektrogram STFT.',
      whatChanged:
        p.topic === 'filtering' || p.topic === 'spectral-subtraction'
          ? `Filter ${p.filterArchitecture} (${p.filterType}, orde ${p.filterOrder}, cutoff ${p.cutoffHz} Hz) diterapkan secara langsung pada sinyal simulasi.`
          : `Perubahan parameter langsung memperbarui resolusi sampel (${(1000 / p.sampleRateHz).toFixed(2)} ms/sampel) dan tingkat kesalahan kuantisasi.`,
      whatSpectrumIndicates: aliased
        ? `Peringatan Teorema Nyquist: frekuensi sinyal mendekati atau melebihi batas Nyquist (${nyquist} Hz) sehingga terjadi pelipatan spektrum (aliasing).`
        : `Puncak spektrum FFT muncul tepat pada f₁ = ${p.freq1Hz} Hz dan f₂ = ${p.freq2Hz} Hz karena keduanya berada di bawah batas Nyquist (${nyquist} Hz).`,
      scientificMeaning:
        'Laboratorium interaktif ini memvalidasi prinsip teorema cuplik Nyquist–Shannon, resolusi bit kuantisasi, dan karakteristik pelemahan filter digital secara deterministik.',
      limitations:
        'Seluruh sinyal pada Laboratorium Sinyal adalah sinyal simulasi matematis untuk pembelajaran konsep DSP, bukan rekaman EEG fisiologis manusia.',
    };
  }

  return {
    whatAnalyzed:
      'Ringkasan sistem SONORA mencakup pipeline pemrosesan audio real-time/offline, analisis EEG berbasis dataset, serta eksplorasi hubungan Audio–EEG.',
    whatGraphRepresents:
      'Diagram alir menampilkan tahapan baku DSP mulai dari akuisisi sinyal, prapemrosesan, transformasi spektral/filtering, hingga evaluasi metrik.',
    whatChanged:
      ctx.audioResults.length > 0
        ? `Terdapat ${ctx.audioResults.length} metode reduksi noise audio yang telah dievaluasi pada sesi ini.`
        : 'Belum ada eksekusi eksperimen audio yang dijalankan pada sesi ini.',
    whatSpectrumIndicates:
      'Analisis domain frekuensi (FFT, STFT, dan Welch PSD) mengungkap komponen sinyal dan noise yang tidak tampak pada domain waktu saja.',
    scientificMeaning:
      'Pemisahan modul primer (reduksi noise audio) dan modul sekunder (EEG & eksplorasi Audio–EEG) menjaga validitas metodologis penelitian.',
    limitations:
      'Setiap modul hanya melaporkan metrik yang benar-benar dihitung dari data yang tersedia tanpa fabrikasi hasil eksperimen.',
  };
}

interface InterpretationPanelProps {
  context: InterpretationDataContext;
}

export const InterpretationPanel: React.FC<InterpretationPanelProps> = ({ context }) => {
  const item = buildInterpretation(context);

  const sections: Array<{ title: string; body: string }> = [
    { title: '1. Apa yang sedang dianalisis?', body: item.whatAnalyzed },
    { title: '2. Apa yang direpresentasikan grafik?', body: item.whatGraphRepresents },
    { title: '3. Perubahan apa yang terjadi setelah pemrosesan?', body: item.whatChanged },
    { title: '4. Apa indikasi spektrum frekuensi?', body: item.whatSpectrumIndicates },
    { title: '5. Apa makna ilmiahnya?', body: item.scientificMeaning },
    { title: '6. Apa keterbatasannya?', body: item.limitations },
  ];

  return (
    <section className="sonora-card sonora-accent-warm p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b sonora-divider pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] sm:text-[18px] font-semibold text-[var(--heading)]">
            Mode Interpretasi Ilmiah
          </h2>
          <p className="text-[13.5px] sm:text-[14px] text-[var(--text-secondary)]">
            Penjelasan berbasis aturan (rule-based) yang dihitung langsung dari parameter dan metrik aktual.
          </p>
        </div>
        <span className="text-[12.5px] font-bold text-[var(--accent-text)]">
          Siap integrasi LLM penjelasan opsional
        </span>
      </div>

      <div data-prov-ignore="true" className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sections.map((s) => (
          <div
            key={s.title}
            className="min-w-0 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4"
          >
            <h3 className="text-[14.5px] font-semibold text-[var(--heading)]">{s.title}</h3>
            <p className="mt-1.5 text-[14px] leading-relaxed text-[var(--text-secondary)] [overflow-wrap:anywhere]">
              {s.body}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
};
