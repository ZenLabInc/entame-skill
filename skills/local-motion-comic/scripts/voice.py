"""Irodori-TTS(ローカル・無料の日本語の声の生成)で台詞の声を作る。

  python3 voice.py --batch jobs.json
  python3 voice.py --text "こんにちは!" --out a.wav --voice "明るく元気な少女の声" [--style "はずむように"] [--seed 1]
  python3 voice.py --text "こんにちは!" --out a.wav --ref voice_ref.wav

jobs.json は [{"out": "a.wav", "text": "…", "ref": "基準の声.wav" か "voice": "声の説明(日本語)", "style": "演技の説明", "seed": 1}, …]。
- 声をそろえるには ref(基準の声の wav)を使う。voice(説明文)だけだと台詞ごとに声が少し変わる
- 出力は 48kHz・モノラル・16bit の wav。頭と終わりの無音は詰める
- 環境変数 IRODORI_DIR … Irodori-TTS のリポジトリのフォルダ(uv sync 済み)。この中の環境(uv)で自分を動かし直す
- 環境変数 IRODORI_MODEL … モデル名(既定 Aratako/Irodori-TTS-v5-Small)。IRODORI_DEVICE … mps / cuda / cpu(既定は自動)
- 同時に 2 つ動かさない(ロックで順番待ちする。場所は環境変数 IRODORI_LOCK で変えられる)
"""
import argparse, json, os, subprocess, sys, time
from pathlib import Path

REPO = Path(os.environ.get('IRODORI_DIR', '')).expanduser() if os.environ.get('IRODORI_DIR') else None
MODEL = os.environ.get('IRODORI_MODEL', 'Aratako/Irodori-TTS-v5-Small')

try:
    from irodori_tts.inference_runtime import InferenceRuntime, RuntimeKey, SamplingRequest, download_hf_checkpoint, save_wav
except ImportError:
    if os.environ.get('IRODORI_REEXEC'):
        raise
    if not REPO or not (REPO / 'pyproject.toml').exists():
        sys.exit('環境変数 IRODORI_DIR に Irodori-TTS のリポジトリのフォルダを書いてください(git clone して uv sync したもの)')
    env = {**os.environ, 'IRODORI_REEXEC': '1', 'PYTHONPATH': str(REPO), 'PYTORCH_ENABLE_MPS_FALLBACK': '1', 'PYTHONWARNINGS': 'ignore'}
    os.execvpe('uv', ['uv', 'run', '--no-sync', '--project', str(REPO), 'python', str(Path(__file__).resolve()), *sys.argv[1:]], env)


def device():
    if os.environ.get('IRODORI_DEVICE'): return os.environ['IRODORI_DEVICE']
    import torch
    return 'mps' if torch.backends.mps.is_available() else 'cuda' if torch.cuda.is_available() else 'cpu'


def post(path):
    """頭と終わりの無音を詰め、48kHz・モノラル・16bit にそろえる"""
    af = ('silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,'
          'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,apad=pad_dur=0.08')
    tmp = path.with_suffix('.tmp.wav')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(path), '-af', af, '-ar', '48000', '-ac', '1', '-sample_fmt', 's16', str(tmp)], check=True)
    tmp.replace(path)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--text'); ap.add_argument('--out'); ap.add_argument('--voice'); ap.add_argument('--ref')
    ap.add_argument('--style'); ap.add_argument('--seed', type=int); ap.add_argument('--batch')
    a = ap.parse_args()
    if a.batch: jobs = json.loads(Path(a.batch).read_text())
    elif a.text and a.out: jobs = [{'out': a.out, 'text': a.text, 'voice': a.voice, 'ref': a.ref, 'style': a.style, 'seed': a.seed}]
    else: sys.exit('--text と --out(まとめてなら --batch)')

    lock = open(os.environ.get('IRODORI_LOCK') or (REPO or Path('.')) / '.motion-comic.lock', 'w')
    try:
        import fcntl; fcntl.flock(lock, fcntl.LOCK_EX)      # ほかの声の生成が終わるまで待つ(Windows にはないので飛ばす)
    except ImportError: pass
    t0 = time.time()
    dev = device()
    rt = InferenceRuntime.from_key(RuntimeKey(checkpoint=download_hf_checkpoint(MODEL), model_device=dev, codec_device=dev))
    print(f'[voice] 読み込み {time.time() - t0:.0f} 秒({dev})、{len(jobs)} 本', flush=True)
    for j in jobs:
        t = time.time()
        out = Path(j['out']); out.parent.mkdir(parents=True, exist_ok=True)
        r = rt.synthesize(SamplingRequest(text=j['text'], voice_caption=j.get('voice') if not j.get('ref') else None,
                                          ref_wav=j.get('ref'), style_caption=j.get('style'), seed=j.get('seed')))
        save_wav(str(out), r.audio, r.sample_rate)
        post(out)
        print(f'[voice] {out.name} {time.time() - t:.1f} 秒', flush=True)
    print(f'[voice] 合計 {time.time() - t0:.0f} 秒', flush=True)


if __name__ == '__main__':
    main()
