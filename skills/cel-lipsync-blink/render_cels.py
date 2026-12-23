#!/usr/bin/env python3
"""タイムシート(CSV)に沿って、口と目のセルを差し替えたキャラだけの連番 PNG(透過)を書き出す。確かめ用の mp4 も作れる。

  python3 render_cels.py chara.png --cels cels/ --sheet sheet.csv --out frames/ [--mp4 check.mp4 --audio voice.wav --bg "#7f8fa0"]

要るもの: Python 3、Pillow、numpy、ffmpeg(mp4 を作るときだけ)
"""
import argparse, csv, json, shutil, subprocess
from pathlib import Path
from PIL import Image
from make_cels import apply

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('image'); ap.add_argument('--cels', default='cels'); ap.add_argument('--sheet', default='sheet.csv')
    ap.add_argument('--out', default='frames'); ap.add_argument('--fps', type=int, default=24)
    ap.add_argument('--mp4'); ap.add_argument('--audio'); ap.add_argument('--bg', default='#7f8fa0')
    a = ap.parse_args()
    base = Image.open(a.image).convert('RGBA')
    cels = json.load(open(Path(a.cels) / 'cels.json'))
    rows = list(csv.DictReader(open(a.sheet)))
    out = Path(a.out)
    if out.exists(): shutil.rmtree(out)
    out.mkdir(parents=True)
    made = {}
    for i, r in enumerate(rows):
        key = (r['mouth'], r['eye'])
        dst = out / f'{i:05d}.png'
        if key not in made:
            apply(base, cels, a.cels, *key).save(dst); made[key] = dst
        else:
            shutil.copyfile(made[key], dst)
    print(f'{len(rows)} 枚(絵は {len(made)} 通り)→ {out}/')
    if a.mp4:
        cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', f'color={a.bg.replace("#", "0x")}:s={base.width}x{base.height}:r={a.fps}',
               '-framerate', str(a.fps), '-i', str(out / '%05d.png')]
        if a.audio: cmd += ['-i', a.audio]
        cmd += ['-filter_complex', '[0][1]overlay=shortest=1,scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18']
        if a.audio: cmd += ['-c:a', 'aac']
        subprocess.run(cmd + [a.mp4], check=True)
        print(f'確かめ用の動画 → {a.mp4}')
