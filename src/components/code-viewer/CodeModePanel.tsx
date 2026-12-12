import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { FilterConfig, NavPageId, SignalLabParams } from '../../types/sonora';

interface CodeModePanelProps {
  activePage: NavPageId;
  activeAudioMethod: 'fir' | 'iir' | 'spectral';
  sampleRate: number;
  firConfig: FilterConfig;
  iirConfig: FilterConfig;
  eegFilterConfig: FilterConfig;
  eegChannel: string;
  labParams: SignalLabParams;
}

interface CodeSnippetSpec {
  title: string;
  libraries: string;
  formula: string;
  parametersSummary: string;
  ioExplanation: string;
  steps: string[];
  code: string;
}

function getCodeSpec(props: CodeModePanelProps): CodeSnippetSpec {
  const {
    activePage,
    activeAudioMethod,
    sampleRate,
    firConfig,
    iirConfig,
    eegFilterConfig,
    eegChannel,
    labParams,
  } = props;

  if (activePage === 'audio' || activePage === 'evaluation' || activePage === 'overview') {
    if (activeAudioMethod === 'fir') {
      const btype =
        firConfig.type === 'bandpass' || firConfig.type === 'bandstop'
          ? `[${firConfig.cutoffHz}, ${firConfig.cutoffHighHz}]`
          : `${firConfig.cutoffHz}`;
      const passZero =
        firConfig.type === 'lowpass'
          ? 'True'
          : firConfig.type === 'highpass'
            ? 'False'
            : firConfig.type === 'bandpass'
              ? "'bandpass'"
              : "'bandstop'";
      return {
        title: 'Implementasi Python — Filter Digital FIR (Windowed-Sinc)',
        libraries: 'NumPy · SciPy (scipy.signal) · Matplotlib',
        formula: 'y[n] = Σ_{k=0}^{M} b_k · x[n - k],  h[n] = h_ideal[n] · w[n]',
        parametersSummary: `Fs = ${sampleRate} Hz | Jenis = ${firConfig.type} | Orde = ${firConfig.order} | Window = ${firConfig.windowType} | Cutoff = ${btype} Hz`,
        ioExplanation:
          'Input: sinyal audio 1D x[n] (float32) dan parameter cutoff. Output: sinyal terfilter y[n] dengan fase linear serta respons frekuensi H(e^{jω}).',
        steps: [
          'Rancang koefisien impuls b_k menggunakan scipy.signal.firwin dengan window terpilih.',
          'Terapkan konvolusi fase-nol (filtfilt) atau kausal (lfilter) pada kanal audio.',
          'Evaluasi respons magnitudo |H(f)| menggunakan scipy.signal.freqz.',
        ],
        code: `import numpy as np
from scipy.signal import firwin, filtfilt, freqz
import matplotlib.pyplot as plt

fs = ${sampleRate}
numtaps = ${firConfig.order + 1}
cutoff_hz = ${btype}

# 1. Perancangan koefisien filter FIR berbasis window
b = firwin(
    numtaps=numtaps,
    cutoff=cutoff_hz,
    window="${firConfig.windowType}",
    pass_zero=${passZero},
    fs=fs,
)

# 2. Penerapan filter pada sinyal audio x[n]
def apply_fir_audio(x: np.ndarray) -> np.ndarray:
    return ${firConfig.zeroPhase ? 'filtfilt(b, [1.0], x)' : 'np.convolve(x, b, mode="same")'}

# 3. Evaluasi respons frekuensi
freqs, h = freqz(b, worN=1024, fs=fs)
mag_db = 20 * np.log10(np.maximum(np.abs(h), 1e-6))`,
      };
    }

    if (activeAudioMethod === 'iir') {
      const wn =
        iirConfig.type === 'bandpass' || iirConfig.type === 'bandstop'
          ? `[${iirConfig.cutoffHz}, ${iirConfig.cutoffHighHz}]`
          : `${iirConfig.cutoffHz}`;
      return {
        title: 'Implementasi Python — Filter Digital IIR Butterworth',
        libraries: 'NumPy · SciPy (butter, sosfiltfilt, tf2zpk) · Matplotlib',
        formula: 'H(z) = (Σ b_k z^{-k}) / (1 + Σ a_k z^{-k}),  s = 2Fs · (1 - z^{-1}) / (1 + z^{-1})',
        parametersSummary: `Fs = ${sampleRate} Hz | Jenis = ${iirConfig.type} | Orde = ${iirConfig.order} | Cutoff = ${wn} Hz`,
        ioExplanation:
          'Input: sinyal audio x[n] dan orde Butterworth. Output: sinyal terfilter y[n] menggunakan Second-Order Sections (SOS) agar stabil secara numerik.',
        steps: [
          'Hitung matriks SOS Butterworth menggunakan scipy.signal.butter(..., output="sos").',
          'Ekstrak pole dan zero pada bidang-Z untuk verifikasi stabilitas (|p| < 1).',
          'Terapkan sosfiltfilt untuk menjaga keselarasan fase waktu.',
        ],
        code: `import numpy as np
from scipy.signal import butter, sosfiltfilt, sosfreqz, tf2zpk

fs = ${sampleRate}
order = ${iirConfig.order}
cutoff_hz = ${wn}

# 1. Perancangan IIR Butterworth dalam bentuk Second-Order Sections (SOS)
sos = butter(N=order, Wn=cutoff_hz, btype="${iirConfig.type}", fs=fs, output="sos")
b, a = butter(N=order, Wn=cutoff_hz, btype="${iirConfig.type}", fs=fs)
zeros, poles, gain = tf2zpk(b, a)
is_stable = np.all(np.abs(poles) < 1.0)

# 2. Penerapan filter IIR pada sinyal audio
y_denoised = sosfiltfilt(sos, x_noisy)

# 3. Respons frekuensi
freqs, h = sosfreqz(sos, worN=1024, fs=fs)
mag_db = 20 * np.log10(np.maximum(np.abs(h), 1e-6))`,
      };
    }

    return {
      title: 'Implementasi Python — Spectral Subtraction (STFT & iSTFT)',
      libraries: 'NumPy · SciPy (stft, istft) · SoundFile',
      formula: '|Ŷ(m, k)| = max(β·|N̂(k)|, |X(m, k)| - α·|N̂(k)|),  Ŷ = |Ŷ|·e^{j∠X}',
      parametersSummary: `Fs = ${sampleRate} Hz | STFT Frame = 512 | Overlap = 50% | Lantai Spektral β = 0.04`,
      ioExplanation:
        'Input: sinyal audio bising x[n]. Output: sinyal hasil rekonstruksi iSTFT y[n] setelah pengurangan magnitudo noise sambil mempertahankan fase asli.',
      steps: [
        'Transformasi sinyal ke domain waktu-frekuensi dengan STFT berjendela Hann.',
        'Estimasi magnitudo noise rata-rata |N̂(k)| dari segmen awal atau persentil minimum.',
        'Kurangi magnitudo spektrum dan rekonstruksi sinyal dengan Inverse STFT.',
      ],
      code: `import numpy as np
from scipy.signal import stft, istft

def spectral_subtraction(x: np.ndarray, fs: int, nperseg: int = 512, alpha: float = 1.8) -> np.ndarray:
    noverlap = nperseg // 2
    _, _, Zxx = stft(x, fs=fs, window="hann", nperseg=nperseg, noverlap=noverlap)
    mag = np.abs(Zxx)
    phase = np.angle(Zxx)

    # Estimasi profil noise dari frame awal (atau persentil ke-15)
    noise_frames = max(1, int((2.0 * fs) / (nperseg - noverlap)))
    noise_mag = np.mean(mag[:, :noise_frames], axis=1, keepdims=True)

    # Half-wave rectification dengan spectral floor
    clean_mag = np.maximum(0.04 * noise_mag, mag - alpha * noise_mag)
    Z_clean = clean_mag * np.exp(1j * phase)

    _, y = istft(Z_clean, fs=fs, window="hann", nperseg=nperseg, noverlap=noverlap)
    return y[: len(x)]`,
    };
  }

  if (activePage === 'eeg') {
    return {
      title: 'Implementasi Python — Prapemrosesan & Welch PSD EEG (MNE-Python + SciPy)',
      libraries: 'MNE-Python · NumPy · SciPy (welch, butter, sosfiltfilt)',
      formula: 'P_band = ∫_{f_min}^{f_max} PSD(f) df,   f_max < Fs / 2 (Nyquist)',
      parametersSummary: `Kanal Fokus = ${eegChannel} | Filter = ${eegFilterConfig.architecture} ${eegFilterConfig.type} (${eegFilterConfig.cutoffHz}–${eegFilterConfig.cutoffHighHz} Hz, Orde ${eegFilterConfig.order})`,
      ioExplanation:
        'Input: berkas EEG (.edf / .bdf / .fif / .csv) dalam satuan µV. Output: sinyal EEG terfilter, kurva Welch PSD, serta daya absolut & relatif tiap pita frekuensi.',
      steps: [
        'Muat rekaman EEG menggunakan mne.io.read_raw_* atau pandas/numpy untuk CSV.',
        'Terapkan filter band-pass / notch secara offline dan pertahankan data mentah untuk perbandingan.',
        'Hitung Welch PSD dan integralkan daya pada pita Delta–Gamma di bawah batas Nyquist.',
      ],
      code: `import mne
import numpy as np
from scipy.signal import welch

# 1. Membaca berkas EEG (EDF / BDF / FIF) melalui MNE-Python
raw = mne.io.read_raw_edf("dataset_eeg.edf", preload=True)
fs = raw.info["sfreq"]

# 2. Filtering offline fase-nol pada kanal terpilih
raw_filtered = raw.copy().filter(
    l_freq=${eegFilterConfig.cutoffHz},
    h_freq=${eegFilterConfig.cutoffHighHz},
    method="iir",
    picks=["${eegChannel}"],
)

# 3. Estimasi Power Spectral Density (Welch) & integrasi pita frekuensi
data = raw_filtered.get_data(picks=["${eegChannel}"])[0] * 1e6  # konversi ke µV
freqs, psd = welch(data, fs=fs, nperseg=min(512, len(data)))

bands = {"Delta": (0.5, 4), "Theta": (4, 8), "Alpha": (8, 13), "Beta": (13, 30), "Gamma": (30, 40)}
band_power = {
    name: np.trapezoid(psd[(freqs >= f0) & (freqs < f1)], freqs[(freqs >= f0) & (freqs < f1)])
    for name, (f0, f1) in bands.items() if f1 < fs / 2
}`,
    };
  }

  if (activePage === 'relationship') {
    return {
      title: 'Implementasi Python — Envelope Audio, Koherensi & Ridge TRF',
      libraries: 'NumPy · SciPy (hilbert, coherence) · scikit-learn (Ridge)',
      formula: 'w_TRF = (X^T X + λI)^{-1} X^T y,   C_{xy}(f) = |P_{xy}(f)|^2 / (P_{xx}(f)·P_{yy}(f))',
      parametersSummary: 'Envelope Cutoff = 12 Hz | Korelasi Silang ±500 ms | TRF Lag = 0–350 ms',
      ioExplanation:
        'Input: stimulus audio x[n] dan kanal EEG y[n]. Output: envelope terselaraskan, fungsi korelasi silang, koherensi spektral, bobot TRF, serta p-value permutasi.',
      steps: [
        'Ekstrak envelope amplitudo audio menggunakan transformasi Hilbert / low-pass dan resample ke Fs EEG.',
        'Hitung korelasi silang ter-normalisasi serta koherensi magnitudo kuadrat Welch.',
        'Bangun matriks lag Toeplitz untuk estimasi TRF ter-regularisasi Ridge dan uji permutasi sirkular.',
      ],
      code: `import numpy as np
from scipy.signal import hilbert, resample_poly, coherence

def extract_envelope(audio: np.ndarray, audio_fs: int, eeg_fs: int) -> np.ndarray:
    analytic = hilbert(audio)
    env = np.abs(analytic)
    env_eeg = resample_poly(env, up=eeg_fs, down=audio_fs)
    return (env_eeg - env_eeg.mean()) / (env_eeg.std() + 1e-12)

def fit_ridge_trf(env: np.ndarray, eeg: np.ndarray, lag_samples: np.ndarray, lam: float = 1.0):
    n = min(len(env), len(eeg))
    valid_start = int(lag_samples.max())
    X = np.column_stack([env[valid_start - k : n - k] for k in lag_samples])
    y = eeg[valid_start:n]
    w = np.linalg.solve(X.T @ X + lam * len(y) * np.eye(len(lag_samples)), X.T @ y)
    r_pred = np.corrcoef(X @ w, y)[0, 1]
    return w, r_pred`,
    };
  }

  if (activePage === 'lab') {
    return {
      title: 'Implementasi Python — Simulasi Sinyal, Kuantisasi & FFT',
      libraries: 'NumPy · SciPy · Plotly',
      formula: 'x[n] = A·sin(2π f₁ n/Fs + φ) + 0.5·sin(2π f₂ n/Fs),   Δq = 2A / (2^B - 1)',
      parametersSummary: `Fs = ${labParams.sampleRateHz} Hz | f₁ = ${labParams.freq1Hz} Hz | f₂ = ${labParams.freq2Hz} Hz | Kuantisasi = ${labParams.quantizationBits}-bit`,
      ioExplanation:
        'Input: parameter gelombang & tingkat kuantisasi. Output: vektor sinyal diskrit, sinyal terkuantisasi, dan spektrum magnitudo FFT satu sisi.',
      steps: [
        'Bangkitkan sumbu waktu t = n / Fs dan sinyal komposit x[n].',
        'Lakukan kuantisasi seragam B-bit untuk mengamati noise kuantisasi.',
        'Hitung FFT satu sisi menggunakan np.fft.rfft dengan jendela Hann.',
      ],
      code: `import numpy as np

fs = ${labParams.sampleRateHz}
t = np.arange(0, 1.0, 1.0 / fs)
x = ${labParams.amplitude.toFixed(2)} * np.sin(2 * np.pi * ${labParams.freq1Hz} * t + ${labParams.phaseRad.toFixed(2)}) \\
    + 0.4 * np.sin(2 * np.pi * ${labParams.freq2Hz} * t)

# Kuantisasi seragam B-bit
bits = ${labParams.quantizationBits}
levels = 2 ** bits - 1
x_q = np.round((x + 1.0) * 0.5 * levels) / levels * 2.0 - 1.0

# Spektrum FFT satu sisi
win = np.hanning(len(x_q))
spec = np.abs(np.fft.rfft(x_q * win)) * 2.0 / np.sum(win)
freqs = np.fft.rfftfreq(len(x_q), d=1.0 / fs)`,
    };
  }

  if (activePage === 'params') {
    return {
      title: 'Implementasi Backend — Registri Parameter Terpusat (params.yaml) & Provenance',
      libraries: 'Express · js-yaml · REST JSON',
      formula: 'GET /api/params → params.yaml,   GET /api/provenance/{id} → ProvenanceRecord',
      parametersSummary: 'Sumber tunggal konstanta DSP, status optimasi, rumus LaTeX, dan daftar pustaka IEEE.',
      ioExplanation:
        'Input: berkas params.yaml di root proyek dan pendaftaran metrik runtime POST /api/provenance/batch. Output: objek JSON parameter, rujukan, dan jejak perhitungan.',
      steps: [
        'Baca dan parse berkas params.yaml saat server Express dimulai.',
        'Sajikan seluruh konstanta DSP dan daftar referensi IEEE melalui GET /api/params.',
        'Layani audit asal-usul tiap angka dashboard lewat GET /api/provenance/:id.',
      ],
      code: `import fs from "node:fs";
import { load as loadYaml } from "js-yaml";

const paramsDoc = loadYaml(fs.readFileSync("params.yaml", "utf8"));
app.get("/api/params", (_req, res) => res.json(paramsDoc));
app.get("/api/provenance/:id", (req, res) => {
  const item = provenanceStore.get(req.params.id);
  if (!item) return res.status(404).json({ error: "Not found" });
  return res.json(item);
});`,
    };
  }

  return {
    title: 'Implementasi Python — FastAPI Backend Endpoint Skeleton',
    libraries: 'FastAPI · NumPy · SciPy · MNE-Python · SoundFile',
    formula: 'REST JSON / Multipart Upload → NumPy / SciPy / MNE DSP Pipeline',
    parametersSummary: 'Endpoints: /api/health, /api/audio/*, /api/eeg/*, /api/relationship/analyze',
    ioExplanation:
      'Menyediakan layanan pemrosesan DSP sisi server untuk berkas EEG berkapasitas besar (.edf, .bdf, .fif) dan pemrosesan audio tingkat lanjut.',
    steps: [
      'Jalankan server FastAPI secara terpisah dari frontend Vite/Vercel.',
      'Terima unggahan audio/EEG melalui UploadFile dan baca menggunakan soundfile atau mne.io.',
      'Kembalikan metrik kuantitatif serta array spektral dalam format JSON.',
    ],
    code: `from fastapi import FastAPI, UploadFile, File
import soundfile as sf
import mne

app = FastAPI(title="SONORA DSP Backend")

@app.get("/api/health")
def health_check():
    return {"status": "ok", "engine": "SciPy + MNE-Python"}

@app.post("/api/audio/upload")
async def upload_audio(file: UploadFile = File(...)):
    data, sr = sf.read(file.file)
    return {"filename": file.filename, "sample_rate": sr, "samples": len(data)}`,
  };
}

export const CodeModePanel: React.FC<CodeModePanelProps> = (props) => {
  const [copied, setCopied] = useState(false);
  const spec = getCodeSpec(props);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(spec.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  return (
    <section className="sonora-card sonora-accent-ocean p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b sonora-divider pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] sm:text-[18px] font-semibold text-[var(--heading)]">{spec.title}</h2>
          <p className="mt-0.5 text-[13.5px] sm:text-[14px] text-[var(--text-secondary)]">{spec.libraries}</p>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="sonora-pill-ocean inline-flex w-full items-center justify-center gap-1.5 px-4 py-1.5 text-[13px] sm:w-auto"
        >
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Tersalin' : 'Salin Kode'}
        </button>
      </div>

      {/* Formula & Parameter Context */}
      <div data-prov-ignore="true" className="mb-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="min-w-0 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4">
          <div className="text-[12px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Rumus Matematis &amp; Konfigurasi Aktif
          </div>
          <div className="mt-1.5 overflow-x-auto font-mono text-[13px] text-[var(--text-primary)] [overflow-wrap:anywhere]">
            {spec.formula}
          </div>
          <div className="mt-1.5 font-mono text-[12.5px] text-[var(--accent-text)] [overflow-wrap:anywhere]">
            {spec.parametersSummary}
          </div>
        </div>

        <div className="min-w-0 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface-alt)] p-4">
          <div className="text-[12px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Input / Output &amp; Langkah Pemrosesan
          </div>
          <p className="mt-1 text-[13.5px] text-[var(--text-secondary)] [overflow-wrap:anywhere]">{spec.ioExplanation}</p>
          <ol className="mt-1.5 list-inside list-decimal space-y-0.5 text-[13.5px] text-[var(--text-primary)]">
            {spec.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      </div>

      {/* Syntax-Highlighted Code Frame */}
      <div className="overflow-x-auto rounded-2xl border-2 border-[var(--code-border)] bg-[var(--code-bg)] p-3.5 sm:p-4">
        <pre className="font-mono text-[12.5px] sm:text-[13px] leading-relaxed text-[var(--code-text)]">
          <code>{spec.code}</code>
        </pre>
      </div>
    </section>
  );
};
