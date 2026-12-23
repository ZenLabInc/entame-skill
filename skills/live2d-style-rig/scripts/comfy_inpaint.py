"""手元の ComfyUI で、絵のマスクの所だけを描き直す(表情の差分づくり)。無料・手元で完結。
  python3 comfy_inpaint.py base.png mask.png "closed eyes, smile" out.png --ckpt <モデル名> [--denoise 0.9] [--seed 1] [--neg "open eyes"] [--url http://127.0.0.1:8188]
- ComfyUI を先に起動しておく(既定のポート 8188)。モデルは ComfyUI の models/checkpoints に置いたアニメ絵のモデル(.safetensors)。--ckpt にそのファイル名
- 拡散モデルだけの形式(UNETLoader で読むもの)は --unet <名前> --clip <名前> --clip-type <種類> --vae <名前> で渡す
- 描き直した結果は、マスクの所だけ元の絵に重ねて保存する(ほかの画素は 1 つも変えない)
"""
import argparse, json, time, urllib.request, uuid, io
from PIL import Image, ImageFilter
ap = argparse.ArgumentParser()
ap.add_argument('base'); ap.add_argument('mask'); ap.add_argument('prompt'); ap.add_argument('out')
ap.add_argument('--ckpt'); ap.add_argument('--unet'); ap.add_argument('--clip'); ap.add_argument('--clip-type', default='stable_diffusion'); ap.add_argument('--vae')
ap.add_argument('--denoise', type=float, default=0.85); ap.add_argument('--seed', type=int, default=1); ap.add_argument('--neg', default='')
ap.add_argument('--steps', type=int, default=20); ap.add_argument('--cfg', type=float, default=5.0); ap.add_argument('--sampler', default='euler')
ap.add_argument('--url', default='http://127.0.0.1:8188')
a = ap.parse_args()
NEG = 'worst quality, low quality, blurry, text, watermark'

def call(path, data=None, raw=None, ctype='application/json'):
    req = urllib.request.Request(a.url + path, data=raw if raw is not None else (json.dumps(data).encode() if data is not None else None), headers={'Content-Type': ctype})
    return json.loads(urllib.request.urlopen(req, timeout=60).read() or b'{}')

src = Image.open(a.base).convert('RGB'); m = Image.open(a.mask).convert('L').resize(src.size)
rgba = src.copy(); rgba.putalpha(Image.eval(m, lambda v: 255 - v))
buf = io.BytesIO(); rgba.save(buf, 'PNG'); name = f'inpaint_{uuid.uuid4().hex[:8]}.png'
bd = uuid.uuid4().hex
body = (f'--{bd}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\nContent-Type: image/png\r\n\r\n').encode() + buf.getvalue() + f'\r\n--{bd}--\r\n'.encode()
up = call('/upload/image', raw=body, ctype=f'multipart/form-data; boundary={bd}')
g = {}
if a.ckpt:
    g['1'] = {'class_type': 'CheckpointLoaderSimple', 'inputs': {'ckpt_name': a.ckpt}}; MODEL, CLIP, VAE = ['1', 0], ['1', 1], ['1', 2]
else:
    g['1'] = {'class_type': 'UNETLoader', 'inputs': {'unet_name': a.unet, 'weight_dtype': 'default'}}
    g['2'] = {'class_type': 'CLIPLoader', 'inputs': {'clip_name': a.clip, 'type': a.clip_type, 'device': 'default'}}
    g['3'] = {'class_type': 'VAELoader', 'inputs': {'vae_name': a.vae}}; MODEL, CLIP, VAE = ['1', 0], ['2', 0], ['3', 0]
g.update({
    '10': {'class_type': 'CLIPTextEncode', 'inputs': {'text': a.prompt, 'clip': CLIP}},
    '11': {'class_type': 'CLIPTextEncode', 'inputs': {'text': NEG + (', ' + a.neg if a.neg else ''), 'clip': CLIP}},
    '20': {'class_type': 'LoadImage', 'inputs': {'image': up['name']}},
    '21': {'class_type': 'VAEEncode', 'inputs': {'pixels': ['20', 0], 'vae': VAE}},
    '22': {'class_type': 'SetLatentNoiseMask', 'inputs': {'samples': ['21', 0], 'mask': ['20', 1]}},
    '30': {'class_type': 'KSampler', 'inputs': {'seed': a.seed, 'steps': a.steps, 'cfg': a.cfg, 'sampler_name': a.sampler, 'scheduler': 'simple', 'denoise': a.denoise,
                                                 'model': MODEL, 'positive': ['10', 0], 'negative': ['11', 0], 'latent_image': ['22', 0]}},
    '31': {'class_type': 'VAEDecode', 'inputs': {'samples': ['30', 0], 'vae': VAE}},
    '32': {'class_type': 'SaveImage', 'inputs': {'images': ['31', 0], 'filename_prefix': 'inpaint'}},
})
pid = call('/prompt', {'prompt': g})['prompt_id']
while True:
    h = call('/history/' + pid)
    if pid in h:
        st = h[pid].get('status', {})
        if st.get('status_str') == 'error': raise SystemExit('ComfyUI でエラー: ' + json.dumps(st, ensure_ascii=False)[:600])
        imgs = [i for o in h[pid]['outputs'].values() for i in o.get('images', [])]
        if imgs: break
    time.sleep(1)
i = imgs[0]
data = urllib.request.urlopen(f"{a.url}/view?filename={i['filename']}&subfolder={i.get('subfolder', '')}&type={i.get('type', 'output')}").read()
res = Image.open(io.BytesIO(data)).convert('RGB').resize(src.size)
Image.composite(res, src, m.filter(ImageFilter.GaussianBlur(4))).save(a.out); print('ok', a.out)
