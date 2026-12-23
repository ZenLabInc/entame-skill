"""Irodori-TTS(v5-Small)で台詞をまとめて声にする。kakeai.mjs から呼ばれる(手で動かさなくてよい)。

Irodori-TTS の環境の Python で動かす:
    <Irodori-TTS>/.venv/bin/python irodori_say.py jobs.json
jobs.json は [{"out": "a.wav", "text": "...", "ref": "声の見本.wav" か "voice": "声の説明文", "style": "話し方", "seed": 1}, ...]
1 本できるごとに「DONE <番号>」を出す。モデルの読み込みは 1 回だけ。
環境変数 IRODORI_DIR = Irodori-TTS のフォルダ、IRODORI_DEVICE = cuda / mps / cpu(なければ自動)、
IRODORI_LOCK = 同じ GPU を使うほかの作業と順番を待ち合わせるロックファイル(なくてよい)。
"""
import json
import os
import sys
import time
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")
os.environ.setdefault("PYTORCH_ENABLE_MPS_FALLBACK", "1")
if os.environ.get("IRODORI_DIR"):
    sys.path.insert(0, os.environ["IRODORI_DIR"])


def pick_device():
    import torch
    if os.environ.get("IRODORI_DEVICE"):
        return os.environ["IRODORI_DEVICE"]
    if torch.cuda.is_available():
        return "cuda"
    if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


def main():
    jobs = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    lock = None
    if os.environ.get("IRODORI_LOCK"):
        import fcntl
        lock = open(os.environ["IRODORI_LOCK"], "w")
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            print("WAIT", flush=True)
            fcntl.flock(lock, fcntl.LOCK_EX)
    from irodori_tts.inference_runtime import (
        InferenceRuntime, RuntimeKey, SamplingRequest, download_hf_checkpoint, save_wav)
    t0 = time.time()
    dev = pick_device()
    ckpt = download_hf_checkpoint(os.environ.get("IRODORI_MODEL", "Aratako/Irodori-TTS-v5-Small"))
    rt = InferenceRuntime.from_key(RuntimeKey(checkpoint=ckpt, model_device=dev, codec_device=dev))
    print(f"LOADED {dev} {time.time() - t0:.0f}s", flush=True)
    for i, j in enumerate(jobs):
        t = time.time()
        Path(j["out"]).parent.mkdir(parents=True, exist_ok=True)
        r = rt.synthesize(SamplingRequest(
            text=j["text"], ref_wav=j.get("ref"),
            voice_caption=None if j.get("ref") else j.get("voice"),
            style_caption=j.get("style"), seed=j.get("seed", 1)))
        tmp = j["out"] + ".part.wav"
        save_wav(tmp, r.audio, r.sample_rate)
        os.replace(tmp, j["out"])
        print(f"DONE {i} {time.time() - t:.1f}s", flush=True)


if __name__ == "__main__":
    main()
