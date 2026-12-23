"""BiRefNet(ZhengPeng7/BiRefNet、MIT)で背景を抜いて RGBA の PNG にする。任意の道具。

使い方: python birefnet_cut.py 入力.png 出力.png [--model ZhengPeng7/BiRefNet または モデルのフォルダ] [--size 1024]
要るもの(無料): pip install torch torchvision transformers timm kornia einops
初回はモデル(約 0.44GB)を Hugging Face から取ってくる(アカウント登録は要らない)。Mac は MPS、NVIDIA は CUDA で速い。
"""
import argparse, time
import torch
from PIL import Image
from torchvision import transforms
from transformers import AutoModelForImageSegmentation

ap = argparse.ArgumentParser()
ap.add_argument("inp"); ap.add_argument("out")
ap.add_argument("--model", default="ZhengPeng7/BiRefNet")
ap.add_argument("--size", type=int, default=1024)
a = ap.parse_args()
dev = "cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu")
t0 = time.time()
m = AutoModelForImageSegmentation.from_pretrained(a.model, trust_remote_code=True).to(dev).float().eval()
img = Image.open(a.inp).convert("RGB")
tf = transforms.Compose([transforms.Resize((a.size, a.size)), transforms.ToTensor(),
                         transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])])
with torch.no_grad():
    pred = m(tf(img).unsqueeze(0).to(dev))[-1].sigmoid().cpu()[0].squeeze()
mask = transforms.ToPILImage()(pred).resize(img.size, Image.BILINEAR)
out = img.copy(); out.putalpha(mask); out.save(a.out)
print(f"birefnet {time.time() - t0:.1f}s on {dev}")
