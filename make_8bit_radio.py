import os
import subprocess

import numpy as np

INPUT_DIR = "./raw_music"
OUTPUT_DIR = "./grand-bit-auto/assets/music"

TRACK_MAP = {
    "tove": "pop_01.mp3",
    "dua": "pop_02.mp3",
    "zara": "pop_03.mp3",
    "dio": "rock_01.mp3",
    "flower": "rock_02.mp3",
    "maiden": "rock_03.mp3",
    "trooper": "rock_03.mp3",
    "chart": "rap_01.mp3",
    "up": "rap_02.mp3",
    "travis": "rap_03.mp3",
}

SR = 22050
HOP = 512
WIN = 2048


def extract_stem(in_path, af_filter, start_sec=12, duration_sec=75):
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-ss", str(start_sec), "-t", str(duration_sec),
        "-i", in_path,
        "-vn", "-ac", "1", "-ar", str(SR),
        "-af", af_filter,
        "-f", "f32le", "pipe:1",
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, check=True)
    return np.frombuffer(res.stdout, dtype=np.float32)


def quantize_midi(freq):
    if freq <= 0:
        return 0.0
    return float(np.round(69.0 + 12.0 * np.log2(freq / 440.0)))


def midi_to_freq(midi):
    if midi <= 0:
        return 0.0
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def median_smooth(arr, width=5):
    pad = width // 2
    padded = np.pad(arr, pad, mode="edge")
    windows = np.lib.stride_tricks.sliding_window_view(padded, width)
    return np.median(windows, axis=1)


def track_pitch_hps(samples, f_min, f_max, use_hps=True, smooth_width=5, gate_ratio=0.22):
    window = np.hanning(WIN).astype(np.float32)
    freqs = np.fft.rfftfreq(WIN, 1.0 / SR)
    min_bin = max(1, int(f_min * WIN / SR))
    max_bin = min(len(freqs) // 3 - 1, int(f_max * WIN / SR))

    midis = []
    amps = []

    for start in range(0, len(samples) - WIN, HOP):
        frame = samples[start : start + WIN] * window
        rms = float(np.sqrt(np.mean(frame ** 2)))
        mag = np.abs(np.fft.rfft(frame))

        if use_hps:
            spec = (
                mag[min_bin:max_bin]
                * mag[2 * min_bin : 2 * max_bin : 2]
                * mag[3 * min_bin : 3 * max_bin : 3]
            )
        else:
            spec = mag[min_bin:max_bin]

        peak_idx = int(np.argmax(spec)) + min_bin
        peak_freq = freqs[peak_idx]
        midis.append(quantize_midi(peak_freq))
        amps.append(rms)

    midis = np.array(midis, dtype=np.float32)
    amps = np.array(amps, dtype=np.float32)

    if len(midis) == 0:
        return np.zeros(0), np.zeros(0)

    threshold = np.percentile(amps, 35) * gate_ratio + np.max(amps) * 0.08
    midis = median_smooth(midis, width=smooth_width)
    out_freqs = np.array(
        [midi_to_freq(m) if a > threshold else 0.0 for m, a in zip(midis, amps)],
        dtype=np.float32,
    )
    norm_amps = np.clip(amps / (np.percentile(amps, 95) + 1e-6), 0.0, 1.0)
    out_amps = np.where(out_freqs > 0, norm_amps, 0.0)
    return out_freqs, out_amps


def synth_channel(freqs, amps, total_samples, mode="pulse"):
    out = np.zeros(total_samples, dtype=np.float32)
    phase = 0.0
    smooth_amp = 0.0

    for i, (f, target_amp) in enumerate(zip(freqs, amps)):
        start = i * HOP
        end = min(start + HOP, total_samples)
        n = end - start
        if n <= 0:
            break

        smooth_amp = 0.65 * smooth_amp + 0.35 * target_amp
        if f > 0 and smooth_amp > 0.02:
            inc = f / SR
            phases = (phase + np.arange(n, dtype=np.float32) * inc) % 1.0
            phase = float((phase + n * inc) % 1.0)

            if mode == "pulse":
                wave = np.where(phases < 0.25, 1.0, -1.0)
            else:
                tri = 1.0 - 4.0 * np.abs(np.round(phases - 0.25) - (phases - 0.25))
                wave = np.round(tri * 7.0) / 7.0

            out[start:end] = wave * smooth_amp

    return out


def synth_drums(perc_samples):
    total = len(perc_samples)
    out = np.zeros(total, dtype=np.float32)
    rng = np.random.default_rng(42)
    noise = rng.choice([-1.0, 1.0], size=total).astype(np.float32)

    energies = [
        float(np.sqrt(np.mean(perc_samples[s : s + HOP] ** 2)))
        for s in range(0, total - HOP, HOP)
    ]
    if len(energies) < 3:
        return out

    energies = np.array(energies)
    flux = np.maximum(0.0, np.diff(energies, prepend=energies[0]))
    hit_thresh = np.percentile(flux, 84)

    env = 0.0
    for i, fl in enumerate(flux):
        start = i * HOP
        end = min(start + HOP, total)
        if fl > hit_thresh and fl > 0.01:
            env = min(1.0, fl / (np.max(flux) + 1e-6) * 1.4)
        decay = np.exp(-np.arange(end - start, dtype=np.float32) / (SR * 0.035))
        out[start:end] = noise[start:end] * env * decay
        env *= float(decay[-1])

    return out


def convert_to_nes(in_path, out_path):
    lead_stem = extract_stem(
        in_path,
        "highpass=f=280,lowpass=f=1850,acompressor=threshold=-18dB:ratio=4:attack=5:release=90",
    )
    bass_stem = extract_stem(
        in_path,
        "lowpass=f=210,acompressor=threshold=-16dB:ratio=4:attack=10:release=120",
    )
    perc_stem = extract_stem(
        in_path,
        "highpass=f=3200",
    )

    total_samples = len(lead_stem)
    lead_freqs, lead_amps = track_pitch_hps(lead_stem, 240, 1600, use_hps=True, smooth_width=5)
    bass_freqs, bass_amps = track_pitch_hps(bass_stem, 45, 200, use_hps=False, smooth_width=4)

    lead_wave = synth_channel(lead_freqs, lead_amps, total_samples, mode="pulse")
    bass_wave = synth_channel(bass_freqs, bass_amps, total_samples, mode="triangle")
    drum_wave = synth_drums(perc_stem)

    mix = 0.44 * lead_wave + 0.40 * bass_wave + 0.16 * drum_wave
    peak = float(np.max(np.abs(mix))) + 1e-6
    mix = np.clip(mix / peak * 0.88, -1.0, 1.0)

    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "pipe:0",
        "-b:a", "96k", out_path,
    ]
    subprocess.run(cmd, input=mix.tobytes(), check=True)


def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    for fname in sorted(os.listdir(INPUT_DIR)):
        if not fname.lower().endswith((".mp3", ".wav", ".m4a")):
            continue
        low = fname.lower()
        target = next((out for key, out in TRACK_MAP.items() if key in low), None)
        if not target:
            continue
        in_path = os.path.join(INPUT_DIR, fname)
        out_path = os.path.join(OUTPUT_DIR, target)
        print(f"Converting {fname} -> {target} ...")
        convert_to_nes(in_path, out_path)
    print(f"Done! Clean 8-bit radio tracks saved to {OUTPUT_DIR}")


if __name__ == "__main__":
    main()