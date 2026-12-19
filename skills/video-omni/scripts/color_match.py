"""Iguala el color de una toma de Omni al del video original, en espacio LAB, cuadro a cuadro.

Omni suele devolver una luz más plana que la del original (en car-boy perdió el atardecer rojizo y las sombras).
Como una edición sale alineada con el original, se igualan la media y el contraste de cada canal LAB, medidos
fuera de la zona de la persona (que sí cambió a propósito). Fue el acabado elegido en el caso car-boy
(«solo el color corregido»), sin recortes ni compuestos.

Uso (venv con numpy, scikit-image):
  python3 color_match.py ORIGINAL.mp4 TOMA.mp4 SALIDA.mp4 [--strength 0.9] [--fps 24] \
      [--box y0 y1 x0 x1]      # zona de la persona en píxeles de la toma; se excluye de la medición
"""
import argparse
import json
import os
import subprocess

import numpy as np
from skimage.color import lab2rgb, rgb2lab

FF = os.environ.get("FFMPEG", "ffmpeg")


def size(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                          "-of", "json", path], check=True, capture_output=True, text=True).stdout
    s = json.loads(out)["streams"][0]
    return s["width"], s["height"]


def read(path, fps, w, h):
    raw = subprocess.run([FF, "-v", "error", "-i", path, "-vf", f"fps={fps},scale={w}:{h},format=rgb24",
                          "-f", "rawvideo", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("original"); ap.add_argument("take"); ap.add_argument("out")
    ap.add_argument("--strength", type=float, default=0.9)
    ap.add_argument("--fps", type=float, default=24)
    ap.add_argument("--box", type=int, nargs=4, metavar=("Y0", "Y1", "X0", "X1"))
    a = ap.parse_args()

    w, h = size(a.take)
    O, V = read(a.original, a.fps, w, h), read(a.take, a.fps, w, h)
    n = min(len(O), len(V))
    env = np.ones((h, w), bool)
    if a.box:
        y0, y1, x0, x1 = a.box
        env[y0:y1, x0:x1] = False

    enc = subprocess.Popen([FF, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}",
                            "-r", str(a.fps), "-i", "-", "-c:v", "libx264", "-crf", "14", "-pix_fmt", "yuv420p",
                            a.out], stdin=subprocess.PIPE)
    for i in range(n):
        lo, lv = rgb2lab(O[i] / 255.0), rgb2lab(V[i] / 255.0)
        out = lv.copy()
        for c in range(3):
            mo, so = lo[..., c][env].mean(), lo[..., c][env].std()
            mv, sv = lv[..., c][env].mean(), lv[..., c][env].std()
            target = (lv[..., c] - mv) * (so / (sv + 1e-6)) + mo
            out[..., c] = lv[..., c] + (target - lv[..., c]) * a.strength
        enc.stdin.write((np.clip(lab2rgb(out), 0, 1) * 255 + 0.5).astype(np.uint8).tobytes())
    enc.stdin.close()
    enc.wait()
    print(f"{n} cuadros -> {a.out} (sin audio; montalo después con el audio original)")


if __name__ == "__main__":
    main()
