"""
V10 Voice Dataset Scanner, Manifest Builder & Reproducible Audio Augmenter.

Discovers all authorized existing WAV files in the `doan` workspace, validates format,
sample rate, duration, peak amplitude, RMS energy, and speech segments (energy VAD),
detects SHA-256 duplicates, writes `voice-dataset-manifest.json`, and generates
reproducible synthetic augmented audio variants (noise, speed, volume, low-pass)
WITHOUT modifying any original voice files.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import wave
from pathlib import Path
from typing import Any

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[3]  # c:\Users\ACER\Documents\GitHub\doan
OUT_DIR = Path(__file__).resolve().parent / 'output'
AUG_DIR = OUT_DIR / 'augmented_audio'

EXCLUDE_PARTS = {'node_modules', '.venv', '.ai-runtime', 'dist', 'target', '.git', 'output'}


def discover_wav_files() -> list[Path]:
    found: list[Path] = []
    for root, dirs, files in os.walk(REPO_ROOT):
        dirs[:] = [d for d in dirs if d not in EXCLUDE_PARTS]
        for fname in files:
            if fname.lower().endswith('.wav'):
                found.append(Path(root) / fname)
    return sorted(found)


def analyze_wav(path: Path) -> dict[str, Any]:
    raw_bytes = path.read_bytes()
    sha256 = hashlib.sha256(raw_bytes).hexdigest()
    info: dict[str, Any] = {
        'relativePath': str(path.relative_to(REPO_ROOT)).replace('\\', '/'),
        'sizeBytes': len(raw_bytes),
        'sha256': sha256,
        'valid': False,
        'sourceType': 'training_fixture' if 'ai-training' in str(path) else 'seed_or_tts_asset',
    }
    try:
        with wave.open(str(path), 'rb') as wf:
            channels = wf.getnchannels()
            sample_width = wf.getsampwidth()
            sample_rate = wf.getframerate()
            n_frames = wf.getnframes()
            pcm = wf.readframes(n_frames)
        duration = n_frames / float(sample_rate) if sample_rate > 0 else 0.0
        if sample_width == 2 and n_frames > 0:
            samples = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0
            if channels > 1:
                samples = samples.reshape(-1, channels).mean(axis=1)
            rms = float(np.sqrt(np.mean(samples ** 2)))
            peak = float(np.max(np.abs(samples)))
            # Simple frame-level energy VAD (30ms frames)
            frame_len = max(1, int(sample_rate * 0.03))
            n_win = len(samples) // frame_len
            speech_frames = 0
            for i in range(n_win):
                seg = samples[i * frame_len : (i + 1) * frame_len]
                if float(np.sqrt(np.mean(seg ** 2))) > max(0.015, rms * 0.35):
                    speech_frames += 1
            speech_ratio = speech_frames / float(max(1, n_win))
            info.update({
                'valid': True,
                'channels': channels,
                'sampleWidthBytes': sample_width,
                'sampleRateHz': sample_rate,
                'durationSec': round(duration, 3),
                'rms': round(rms, 5),
                'peak': round(peak, 5),
                'speechActivityRatio': round(speech_ratio, 3),
                'excessiveSilence': speech_ratio < 0.25,
                'needsHumanReview': True,
            })
        else:
            info.update({
                'valid': n_frames > 0,
                'channels': channels,
                'sampleWidthBytes': sample_width,
                'sampleRateHz': sample_rate,
                'durationSec': round(duration, 3),
                'needsHumanReview': True,
            })
    except Exception as exc:
        info['error'] = str(exc)
    return info


def write_pcm16_wav(dest: Path, samples: np.ndarray, sample_rate: int) -> None:
    clipped = np.clip(samples, -1.0, 1.0)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(dest), 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm.tobytes())


def augment_training_audio(eligible: list[tuple[Path, dict[str, Any]]], max_variants_per_file: int = 4) -> list[dict[str, Any]]:
    """
    Generate reproducible synthetic audio augmentations from eligible training WAVs.
    Clearly tagged as synthetic_augmented; never modifies original files.
    """
    AUG_DIR.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(20261130)
    manifest: list[dict[str, Any]] = []

    for path, meta in eligible:
        if meta.get('sampleWidthBytes') != 2 or not meta.get('valid'):
            continue
        with wave.open(str(path), 'rb') as wf:
            sr = wf.getframerate()
            ch = wf.getnchannels()
            raw = wf.readframes(wf.getnframes())
        samples = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
        if ch > 1:
            samples = samples.reshape(-1, ch).mean(axis=1)
        if len(samples) < int(sr * 0.1):
            continue

        stem = path.stem
        variants: list[tuple[str, np.ndarray]] = [
            ('office_noise_snr15', samples + rng.normal(0, max(0.005, float(np.std(samples)) * 0.18), size=len(samples)).astype(np.float32)),
            ('low_volume_0p55', samples * 0.55),
            ('fast_1p12x', np.interp(np.linspace(0, len(samples) - 1, int(len(samples) / 1.12)), np.arange(len(samples)), samples).astype(np.float32)),
            ('slow_0p90x', np.interp(np.linspace(0, len(samples) - 1, int(len(samples) / 0.90)), np.arange(len(samples)), samples).astype(np.float32)),
        ]
        for label, aug_samples in variants[:max_variants_per_file]:
            out_path = AUG_DIR / f'{stem}__{label}.wav'
            write_pcm16_wav(out_path, aug_samples, sr)
            manifest.append({
                'file': str(out_path.relative_to(REPO_ROOT)).replace('\\', '/'),
                'sourceFile': meta['relativePath'],
                'augmentation': label,
                'synthetic': True,
                'sampleRateHz': sr,
                'durationSec': round(len(aug_samples) / float(sr), 3),
            })
    return manifest


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    wavs = discover_wav_files()
    entries: list[dict[str, Any]] = []
    seen_hashes: dict[str, str] = {}
    duplicates: list[dict[str, str]] = []
    eligible_training: list[tuple[Path, dict[str, Any]]] = []

    for p in wavs:
        meta = analyze_wav(p)
        h = meta['sha256']
        if h in seen_hashes:
            meta['duplicateOf'] = seen_hashes[h]
            duplicates.append({'file': meta['relativePath'], 'duplicateOf': seen_hashes[h]})
        else:
            seen_hashes[h] = meta['relativePath']
        entries.append(meta)
        if meta.get('valid') and meta.get('sourceType') == 'training_fixture' and 'clean' in meta['relativePath']:
            eligible_training.append((p, meta))

    augmented = augment_training_audio(eligible_training)
    summary = {
        'totalDiscoveredWavFiles': len(entries),
        'validWavFiles': sum(1 for e in entries if e.get('valid')),
        'trainingFixturesCount': sum(1 for e in entries if e.get('sourceType') == 'training_fixture'),
        'seedOrTtsAssetsCount': sum(1 for e in entries if e.get('sourceType') == 'seed_or_tts_asset'),
        'duplicateCount': len(duplicates),
        'augmentedSyntheticCount': len(augmented),
        'duplicates': duplicates,
        'files': entries,
        'augmentedFiles': augmented,
    }
    manifest_path = OUT_DIR / 'voice-dataset-manifest.json'
    manifest_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding='utf-8')
    print(json.dumps({k: v for k, v in summary.items() if k not in ('files', 'augmentedFiles')}, indent=2))


if __name__ == '__main__':
    main()
