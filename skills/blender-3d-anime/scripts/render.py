"""scene.py を Blender(背景モード)で動かして、静止画か動画に書き出す。

  python3 render.py check                         Blender と ffmpeg が使えるか確かめる
  python3 render.py still scene.py out.png --at 3.5      3.5 秒目の 1 枚(確かめ用。速い)
  python3 render.py sheet scene.py sheet.png             0%・25%・50%・75%・100% の 5 枚を 1 枚に並べる(動きの確かめ用)
  python3 render.py movie scene.py out.mp4 [--half]       全部のフレームを書き出して mp4 にする(--half は半分の大きさで速く)

Blender は PATH の blender、なければ Mac の /Applications/Blender.app、Windows の Program Files から探す。
環境変数 BLENDER で場所を指定してもよい。
"""
import glob, json, os, shutil, subprocess, sys, tempfile, time
from pathlib import Path

KIT = Path(__file__).resolve().parent


def find_blender():
    c = [os.environ.get("BLENDER"), shutil.which("blender"), "/Applications/Blender.app/Contents/MacOS/Blender"]
    c += sorted(glob.glob(r"C:\Program Files\Blender Foundation\Blender*\blender.exe"), reverse=True)
    for p in c:
        if p and Path(p).exists():
            return p
    sys.exit("Blender が見つからない。https://www.blender.org/download/ から入れる(Mac は brew install --cask blender でもよい)")


def run(scene, tail, quiet=True):
    """scene.py を読み込んだあとに tail(書き出しの指示)を足して Blender で動かす"""
    runner = Path(tempfile.mkdtemp()) / "runner.py"
    runner.write_text(
        "import runpy, bpy\n"
        f"runpy.run_path({str(Path(scene).resolve())!r}, run_name='__main__')\n"
        "sc = bpy.context.scene\n" + tail)
    env = dict(os.environ, ANIMKIT_DIR=str(KIT), PYTHONDONTWRITEBYTECODE="1")
    t = time.time()
    r = subprocess.run([find_blender(), "-b", "--factory-startup", "--python-exit-code", "1", "-P", str(runner)],
                       env=env, capture_output=True, text=True)
    if r.returncode:
        err = [l for l in (r.stdout + r.stderr).splitlines() if "Error" in l or "Traceback" in l or l.startswith("  ")]
        sys.exit("Blender でエラー:\n" + "\n".join(err[-25:]))
    return time.time() - t


def still(scene, out, at):
    out = Path(out).resolve()
    sec = run(scene, f"sc.frame_set(int(round({at} * sc.render.fps)) + 1)\n"
                     f"sc.render.filepath = {str(out)!r}\nsc.render.image_settings.file_format = 'PNG'\n"
                     "bpy.ops.render.render(write_still=True)\n")
    print(json.dumps({"still": str(out), "at": at, "seconds": round(sec, 1)}, ensure_ascii=False))


def sheet(scene, out):
    out = Path(out).resolve()
    tmp = Path(tempfile.mkdtemp())
    run(scene, "sc.render.resolution_percentage = 40\nsc.render.image_settings.file_format = 'PNG'\n"
               "fs = [sc.frame_start + round((sc.frame_end - sc.frame_start) * p) for p in (0, .25, .5, .75, 1)]\n"
               "for i, f in enumerate(fs):\n"
               f"    sc.frame_set(f); sc.render.filepath = {str(tmp)!r} + f'/s{{i}}.png'; bpy.ops.render.render(write_still=True)\n")
    ins = sum([["-i", str(tmp / f"s{i}.png")] for i in range(5)], [])
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *ins, "-filter_complex", "hstack=inputs=5", str(out)], check=True)
    print(json.dumps({"sheet": str(out)}, ensure_ascii=False))


def movie(scene, out, half=False):
    out = Path(out).resolve()
    tmp = Path(tempfile.mkdtemp())
    sec = run(scene, ("sc.render.resolution_percentage = 50\n" if half else "") +
              f"sc.render.filepath = {str(tmp)!r} + '/f_####'\nsc.render.image_settings.file_format = 'PNG'\n"
              "bpy.ops.render.render(animation=True)\n"
              f"open({str(tmp / 'fps.txt')!r}, 'w').write(str(sc.render.fps))\n")
    fps = (tmp / "fps.txt").read_text().strip()
    first = sorted(tmp.glob("f_*.png"))[0].stem.split("_")[1]
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", fps, "-start_number", str(int(first)),
                    "-i", str(tmp / "f_%04d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", str(out)], check=True)
    n = len(list(tmp.glob("f_*.png")))
    shutil.rmtree(tmp, ignore_errors=True)
    print(json.dumps({"movie": str(out), "frames": n, "fps": int(fps), "render_seconds": round(sec, 1)}, ensure_ascii=False))


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    if a[0] == "check":
        b = find_blender()
        v = subprocess.run([b, "-b", "--factory-startup", "--version"], capture_output=True, text=True).stdout.splitlines()[0]
        print(json.dumps({"blender": b, "version": v, "ffmpeg": bool(shutil.which("ffmpeg"))}, ensure_ascii=False))
    elif a[0] == "still":
        still(a[1], a[2], float(a[a.index("--at") + 1]) if "--at" in a else 0)
    elif a[0] == "sheet":
        sheet(a[1], a[2])
    elif a[0] == "movie":
        movie(a[1], a[2], "--half" in a)
