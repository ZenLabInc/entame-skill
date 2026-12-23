"""Anima(アニメ・イラスト向けの画像生成モデル)で絵を描く。ローカル・無料。ComfyUI に HTTP で注文を送る。

  python3 gen.py "タグや英語の短い文" -o out.png [--size 1216 832] [--seed 1] [--ref chara.png]
  python3 gen.py --batch jobs.json     # [{"prompt":…, "out":…, "size":[w,h], "seed":…, "neg":…, "ref":[…]}, …]

ComfyUI の場所:
- 環境変数 ANIMA_DIR … ComfyUI のフォルダ(main.py がある所)か、その 1 つ上のフォルダ。ComfyUI が動いていなければここから立て、終わったら止める
- 環境変数 COMFY_URL … すでに動いている ComfyUI の URL(既定 http://127.0.0.1:8188)。動いていればそのまま使い、止めない
- 環境変数 COMFY_PYTHON … ComfyUI を動かす python(既定は ComfyUI/.venv/bin/python、なければ python3)
参照画像(--ref)は参照アダプタ SnapRef のノード(SnapRefSimple)があるときだけ効く。ないときは注意を出して、参照なしで描く。
プロンプトに作家名・作品名・既存のキャラ名を入れない。
"""
import argparse, json, os, subprocess, sys, time, urllib.parse, urllib.request, uuid
from pathlib import Path

URL = os.environ.get('COMFY_URL', 'http://127.0.0.1:8188').rstrip('/')
PREFIX = 'masterpiece, best quality, score_7, safe, '
NEG = 'worst quality, low quality, score_1, score_2, score_3, artist name, blurry, jpeg artifacts, chromatic aberration, text, letters, logo, watermark, signature, speech bubble'
MODEL = os.environ.get('ANIMA_MODEL', 'anima-turbo-v1.2.safetensors')
CLIP = os.environ.get('ANIMA_CLIP', 'qwen_3_06b_base.safetensors')
VAE = os.environ.get('ANIMA_VAE', 'qwen_image_vae.safetensors')
ADAPTER = os.environ.get('ANIMA_SNAPREF', 'snapref_v1a.safetensors')
_state = {}


def call(path, data=None, raw=False, headers=None, timeout=60):
    body = data if isinstance(data, (bytes, type(None))) else json.dumps(data).encode()
    req = urllib.request.Request(URL + path, data=body, headers=headers or {'Content-Type': 'application/json'})
    out = urllib.request.urlopen(req, timeout=timeout).read()
    return out if raw else json.loads(out or b'{}')


def up():
    try: call('/system_stats', timeout=5); return True
    except Exception: return False


def comfy_dir():
    d = os.environ.get('ANIMA_DIR')
    if not d: return None
    d = Path(d).expanduser()
    return d if (d / 'main.py').exists() else d / 'ComfyUI'


def start():
    """ComfyUI が動いていなければ立てる。自分で立てたときだけプロセスを返す(終わったら stop で止める)"""
    if up(): return None
    d = comfy_dir()
    if not d or not (d / 'main.py').exists():
        sys.exit(f'ComfyUI が動いていません({URL})。環境変数 ANIMA_DIR に ComfyUI のフォルダを書くか、ComfyUI を先に立ててください')
    py = os.environ.get('COMFY_PYTHON') or next((str(p) for p in (d / '.venv/bin/python', d / 'venv/bin/python', d / '.venv/Scripts/python.exe') if p.exists()), sys.executable)
    u = urllib.parse.urlparse(URL)
    log = open(d / 'bunko-comfy.log', 'w')
    p = subprocess.Popen([py, 'main.py', '--listen', u.hostname, '--port', str(u.port or 8188), '--disable-auto-launch'], cwd=d, stdout=log, stderr=subprocess.STDOUT)
    for _ in range(180):
        if up(): return p
        if p.poll() is not None: sys.exit(f'ComfyUI が起動しませんでした。{d / "bunko-comfy.log"} を見てください')
        time.sleep(1)
    p.terminate(); sys.exit('ComfyUI の起動が 3 分で終わりませんでした')


def stop(proc):
    if proc: proc.terminate()      # 自分で立てたものだけ止める


def has_snapref():
    if 'snapref' not in _state:
        try: _state['snapref'] = 'SnapRefSimple' in call('/object_info/SnapRefSimple')
        except Exception: _state['snapref'] = False
        if not _state['snapref']: print('注意: 参照アダプタ SnapRef のノードが ComfyUI にありません。参照なしで描きます(同じキャラの顔はそろいにくくなる)', flush=True)
    return _state['snapref']


def upload(path):
    """参照画像を ComfyUI の input に送り、そこでの名前を返す"""
    src = Path(path).resolve(); name = f'bk_{src.stem}_{int(src.stat().st_mtime)}{src.suffix}'
    b = uuid.uuid4().hex
    body = (f'--{b}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\nContent-Type: image/png\r\n\r\n').encode() + src.read_bytes() + \
           (f'\r\n--{b}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n--{b}--\r\n').encode()
    r = call('/upload/image', body, headers={'Content-Type': f'multipart/form-data; boundary={b}'})
    return r.get('name', name)


def graph(prompt, size, seed, neg, steps, cfg, sampler, ref=None, strength=1.3, fidelity=1.0, mode='Character & Style', init=None, mask=None, denoise=1.0):
    g = {
        '44': {'class_type': 'UNETLoader', 'inputs': {'unet_name': MODEL, 'weight_dtype': 'default'}},
        '45': {'class_type': 'CLIPLoader', 'inputs': {'clip_name': CLIP, 'type': 'stable_diffusion', 'device': 'default'}},
        '15': {'class_type': 'VAELoader', 'inputs': {'vae_name': VAE}},
        '11': {'class_type': 'CLIPTextEncode', 'inputs': {'text': PREFIX + prompt, 'clip': ['45', 0]}},
        '12': {'class_type': 'CLIPTextEncode', 'inputs': {'text': NEG + (', ' + neg if neg else ''), 'clip': ['45', 0]}},
        '28': {'class_type': 'EmptyLatentImage', 'inputs': {'width': size[0], 'height': size[1], 'batch_size': 1}},
        '19': {'class_type': 'KSampler', 'inputs': {'seed': int(seed), 'steps': steps, 'cfg': cfg, 'sampler_name': sampler, 'scheduler': 'simple',
                                                    'denoise': 1.0, 'model': ['44', 0], 'positive': ['11', 0], 'negative': ['12', 0], 'latent_image': ['28', 0]}},
        '8': {'class_type': 'VAEDecode', 'inputs': {'samples': ['19', 0], 'vae': ['15', 0]}},
        '9': {'class_type': 'SaveImage', 'inputs': {'images': ['8', 0], 'filename_prefix': 'bunko'}},
    }
    if init:                      # 元の絵から描き直す。mask(白い所)を渡すと、そこだけ描き替える
        g['60'] = {'class_type': 'LoadImage', 'inputs': {'image': upload(init)}}
        g['61'] = {'class_type': 'VAEEncode', 'inputs': {'pixels': ['60', 0], 'vae': ['15', 0]}}
        g['19']['inputs'].update(latent_image=['61', 0], denoise=float(denoise)); del g['28']
        if mask:
            g['62'] = {'class_type': 'LoadImageMask', 'inputs': {'image': upload(mask), 'channel': 'red'}}
            g['63'] = {'class_type': 'SetLatentNoiseMask', 'inputs': {'samples': ['61', 0], 'mask': ['62', 0]}}
            g['19']['inputs']['latent_image'] = ['63', 0]
    refs = [ref] if isinstance(ref, str) else list(ref or [])
    if refs and has_snapref():   # 人物は参照の絵から、場面は文から
        names = [upload(r) for r in refs[:8]]
        g['50'] = {'class_type': 'SnapRefSimple', 'inputs': {'model': ['44', 0], 'clip': ['45', 0], 'vae': ['15', 0], 'adapter': ADAPTER,
                                                             'reference': names[0], 'mode': mode, 'strength': strength, 'fidelity': fidelity,
                                                             **{k: v for i, n in enumerate(names[1:], 2) for k, v in ((f'reference_{i}', n), (f'strength_{i}', strength))}}}
        g['19']['inputs']['model'] = ['50', 0]
    return g


def run(prompt, out, size=(1216, 832), seed=1, neg='', steps=10, cfg=1.0, sampler='euler', **kw):
    """1 枚描いて out に置き、かかった秒を返す"""
    t = time.time()
    pid = call('/prompt', {'prompt': graph(prompt, tuple(size), seed, neg, steps, cfg, sampler, **kw)})['prompt_id']
    while True:
        h = call('/history/' + pid)
        if pid in h:
            st = h[pid].get('status', {})
            if st.get('status_str') == 'error': sys.exit(f'絵の生成に失敗: {json.dumps(st, ensure_ascii=False)[:800]}')
            imgs = [i for o in h[pid]['outputs'].values() for i in o.get('images', [])]
            if imgs: break
        time.sleep(1)
    q = urllib.parse.urlencode({'filename': imgs[0]['filename'], 'subfolder': imgs[0].get('subfolder', ''), 'type': imgs[0].get('type', 'output')})
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    Path(out).write_bytes(call('/view?' + q, raw=True))
    dt = time.time() - t
    print(f'{out}  ({dt:.0f}s)', flush=True)
    return dt


def lock():
    """同じ PC でこのスキルの生成が 2 本同時に走らないよう、ComfyUI のフォルダ(なければ今のフォルダ)に鍵を置いて順番を待つ"""
    d = comfy_dir() or Path.cwd(); lk = Path(d) / '.bunko-gpu.lock'; t = time.time(); said = False
    while True:
        try:
            lk.mkdir(); (lk / 'pid').write_text(str(os.getpid())); return lk
        except FileExistsError:
            try:
                pid = int((lk / 'pid').read_text()); os.kill(pid, 0)
            except (ValueError, FileNotFoundError, ProcessLookupError):
                if time.time() - lk.stat().st_mtime > 10:            # 持ち主がいない古い鍵は外す
                    for f in lk.iterdir(): f.unlink()
                    lk.rmdir(); continue
            except PermissionError: pass
            if not said: print(f'ほかの生成が終わるのを待っています({lk})', flush=True); said = True
            if time.time() - t > 3600: sys.exit('1 時間待っても順番が来ませんでした')
            time.sleep(5)


def unlock(lk):
    try:
        for f in lk.iterdir(): f.unlink()
        lk.rmdir()
    except Exception: pass


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('prompt', nargs='?'); ap.add_argument('-o', '--out', default='out.png')
    ap.add_argument('--size', nargs=2, type=int, default=[1216, 832]); ap.add_argument('--seed', type=int, default=1)
    ap.add_argument('--neg', default=''); ap.add_argument('--ref', nargs='*', help='参照画像(人物)。1〜8 枚'); ap.add_argument('--batch')
    a = ap.parse_args()
    if not a.prompt and not a.batch: ap.error('プロンプトか --batch')
    lk = lock(); proc = start()
    try:
        if a.batch:
            for j in json.loads(Path(a.batch).read_text()):
                run(j['prompt'], j['out'], j.get('size', a.size), j.get('seed', a.seed), j.get('neg', ''), **{k: j[k] for k in ('steps', 'cfg', 'sampler', 'ref', 'strength', 'fidelity', 'mode', 'init', 'mask', 'denoise') if k in j})
        else:
            run(a.prompt, a.out, a.size, a.seed, a.neg, **({'ref': a.ref} if a.ref else {}))
    finally:
        stop(proc); unlock(lk)
