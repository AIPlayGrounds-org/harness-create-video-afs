"""Cliente mínimo de Gemini Omni 1.2 Flash y Nano Banana en Vertex AI (REST, sin llaves JSON).

Sale de un laboratorio interno del 2026-12-07, sin rutas ni cuentas fijas.

Configuración por variables de entorno:
  OMNI_LAB      carpeta local del laboratorio (default: cwd). Ahí van manifest.json y takes/<toma>/take.mp4
  OMNI_BUCKET   prefijo gs:// del laboratorio, p. ej. gs://<bucket>/labs/omni-<slug>          (obligatoria)
  OMNI_PROJECT  proyecto de Google Cloud con Vertex AI habilitado                             (obligatoria)
  OMNI_SA       cuenta de servicio que se impersona (opcional; sin ella se usan las credenciales
                de `gcloud auth login`). Debe poder usar Vertex AI y leer y escribir en el bucket.
  OMNI_LOCATION región de Vertex AI (default: global)

CLI:
  python3 omni.py sheet  --prompt p.txt --images a.jpg b.jpg --out refs/face_sheet.png [--aspect 9:16]
  python3 omni.py edit   --video refs/in-10s.mp4 --refs refs/face.png refs/sheet.png --prompt edit.txt \
                         --name E1 [--takes 3]
  python3 omni.py gen    --refs ... --prompt p.txt --name S1 --duration 5 --aspect 16:9 \
                         [--first-frame f.png] [--last-frame l.png] [--ref-video clip.mp4] [--takes 3]

Como librería: `import omni` y usar sheet(), upload(), start(), wait(), run_parallel().
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests

PROJECT = os.environ.get("OMNI_PROJECT", "")
SA = os.environ.get("OMNI_SA", "")
LOCATION = os.environ.get("OMNI_LOCATION", "global")
BUCKET = os.environ.get("OMNI_BUCKET", "").rstrip("/")
LAB = Path(os.environ.get("OMNI_LAB", ".")).resolve()
MANIFEST = LAB / "manifest.json"
OMNI_MODEL = "gemini-omni-1.2-flash"
SHEET_MODEL = "gemini-3-pro-image"          # Nano Banana Pro
OMNI_USD_PER_MTOK_OUT = 12.0                 # tarifa de salida de Omni 1.2 Flash al 2026-12
API = "https://aiplatform.googleapis.com" if LOCATION == "global" else f"https://{LOCATION}-aiplatform.googleapis.com"
MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4"}

_token: tuple[str, float] | None = None


def _gcloud() -> str:
    """Ruta de gcloud. En Windows es gcloud.cmd y subprocess no lo encuentra sin resolverlo."""
    path = shutil.which("gcloud")
    if not path:
        sys.exit("No se encontró gcloud en el PATH. Instala Google Cloud CLI y ejecuta `gcloud auth login`.")
    return path


def _impersonate() -> list[str]:
    return [f"--impersonate-service-account={SA}"] if SA else []


def _need_project() -> None:
    if not PROJECT:
        sys.exit("Falta OMNI_PROJECT: el proyecto de Google Cloud con Vertex AI habilitado.")


def token() -> str:
    global _token
    if _token and time.time() - _token[1] < 45 * 60:
        return _token[0]
    _need_project()
    out = subprocess.run([_gcloud(), "auth", "print-access-token", *_impersonate()],
                         check=True, capture_output=True, text=True).stdout
    _token = (out.strip().splitlines()[-1], time.time())
    return _token[0]


def _headers() -> dict:
    return {"Authorization": f"Bearer {token()}", "Content-Type": "application/json"}


def log(entry: dict) -> None:
    """Toda llamada (prompt, entradas, latencia, tokens, costo) queda en manifest.json."""
    data = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {"calls": []}
    entry["at"] = time.strftime("%Y-%m-%dT%H:%M:%S%z")
    data["calls"].append(entry)
    MANIFEST.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")


def _need_bucket() -> None:
    if not BUCKET.startswith("gs://"):
        sys.exit("Falta OMNI_BUCKET (p. ej. gs://<bucket>/labs/omni-<slug>)")


def upload(local: Path | str) -> tuple[str, str]:
    """Sube un archivo a <BUCKET>/refs/ y devuelve (gs_uri, mime)."""
    _need_bucket()
    p = Path(local).resolve()
    uri = f"{BUCKET}/refs/{p.name}"
    subprocess.run([_gcloud(), "storage", "cp", str(p), uri, *_impersonate(), "--quiet"],
                   check=True, capture_output=True, text=True)
    return uri, MIME[p.suffix.lower()]


def duration_s(video: Path | str) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0",
                          str(video)], check=True, capture_output=True, text=True).stdout
    return float(out.strip())


# ------------------------------------------------------------------ Nano Banana (hojas)

def sheet(prompt: str, images: list[Path], out: Path, aspect: str = "16:9", size: str = "2K",
          model: str = SHEET_MODEL) -> Path:
    out = out if out.is_absolute() else LAB / out
    parts = [{"inlineData": {"mimeType": MIME[p.suffix.lower()], "data": base64.b64encode(p.read_bytes()).decode()}}
             for p in images]
    parts.append({"text": prompt})
    body = {"contents": [{"role": "user", "parts": parts}],
            "generationConfig": {"responseModalities": ["IMAGE"],
                                 "imageConfig": {"aspectRatio": aspect, "imageSize": size}}}
    url = f"{API}/v1/projects/{PROJECT}/locations/{LOCATION}/publishers/google/models/{model}:generateContent"
    t0 = time.time()
    r = requests.post(url, headers=_headers(), json=body, timeout=300)
    dt = round(time.time() - t0, 1)
    entry = {"kind": "sheet", "model": model, "prompt": prompt, "inputs": [str(p) for p in images],
             "aspect": aspect, "size": size, "latency_s": dt}
    if r.status_code != 200:
        log({**entry, "status": r.status_code, "error": r.text[:2000]})
        raise RuntimeError(f"{r.status_code}: {r.text[:800]}")
    resp = r.json()
    img = next((base64.b64decode(pt["inlineData"]["data"]) for c in resp.get("candidates", [])
                for pt in c.get("content", {}).get("parts", []) if "inlineData" in pt), None)
    if img is None:
        finish = [c.get("finishReason") for c in resp.get("candidates", [])]
        log({**entry, "status": "no_image", "finish": finish})
        raise RuntimeError(f"sin imagen: {finish}")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(img)
    log({**entry, "output": str(out), "usage": resp.get("usageMetadata")})
    return out


# ------------------------------------------------------------------ Omni

def start(take: str, parts: list[dict], duration_s_: int, aspect: str | None = None,
          resolution: str = "720p", task: str | None = None) -> str:
    """Lanza una interacción asíncrona. `parts` = entradas en orden (imágenes, video, texto al final).
    Edición: aspect=None y task=None (aspect_ratio con edición da error)."""
    _need_bucket()
    rf = {"type": "video", "delivery": "uri", "gcs_uri": f"{BUCKET}/takes/{take}/",
          "resolution": resolution, "duration": f"{duration_s_}s"}
    if aspect:
        rf["aspect_ratio"] = aspect
    body = {"model": OMNI_MODEL, "store": True, "background": True, "input": parts, "response_format": [rf],
            "labels": {"lab": BUCKET.rsplit("/", 1)[-1].lower()[:60], "take": take.lower().replace("_", "-")}}
    if task:
        body["generation_config"] = {"video_config": {"task": task}}
    r = requests.post(f"{API}/v1beta1/projects/{PROJECT}/locations/{LOCATION}/interactions",
                      headers=_headers(), json=body, timeout=120)
    prompt = next((p["text"] for p in parts if p.get("type") == "text"), "")
    inputs = [p.get("uri") for p in parts if p.get("uri")]
    if r.status_code not in (200, 201):
        log({"kind": "omni_start", "take": take, "status": r.status_code, "error": r.text[:2000],
             "prompt": prompt, "inputs": inputs})
        raise RuntimeError(f"{r.status_code}: {r.text[:800]}")
    iid = r.json()["id"]
    log({"kind": "omni_start", "take": take, "interaction_id": iid, "prompt": prompt, "inputs": inputs,
         "duration": duration_s_, "aspect": aspect, "resolution": resolution, "task": task})
    return iid


def wait(iid: str, take: str, started: float, poll_s: int = 15, max_s: int = 1800) -> dict:
    """Consulta hasta que termina; si hay video, lo baja a takes/<take>/take.mp4."""
    url = f"{API}/v1beta1/projects/{PROJECT}/locations/{LOCATION}/interactions/{iid}"
    while True:
        r = requests.get(url, headers=_headers(), timeout=60)
        r.raise_for_status()
        it = r.json()
        if it.get("status") not in ("in_progress", "queued", "pending"):
            break
        if time.time() - started > max_s:
            raise TimeoutError(f"{take}: sigue {it.get('status')} tras {max_s}s")
        time.sleep(poll_s)
    uri = next((c.get("uri") for s in it.get("steps", []) for c in (s.get("content") or [])
                if isinstance(c, dict) and c.get("type") == "video"), None)
    usage = it.get("usage", {})
    out_tok = usage.get("total_output_tokens") or usage.get("output_tokens") or 0
    entry = {"kind": "omni_done", "take": take, "interaction_id": iid, "status": it.get("status"),
             "latency_s": round(time.time() - started, 1), "video_uri": uri, "usage": usage,
             "est_usd": round(out_tok * OMNI_USD_PER_MTOK_OUT / 1e6, 3) if out_tok else 0,
             "errors": it.get("errors")}
    if uri:
        dest = LAB / "takes" / take / "take.mp4"
        dest.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([_gcloud(), "storage", "cp", uri, str(dest), *_impersonate(),
                        "--quiet"], check=True, capture_output=True, text=True)
        entry["local"] = str(dest.relative_to(LAB))
    log(entry)
    return entry


def run_parallel(jobs: list[tuple[str, list[dict], dict]]) -> list[str]:
    """jobs = [(take, parts, kwargs de start)]. Lanza todas a la vez (los fallos por recitation no cobran)."""
    def one(job):
        take, parts, kw = job
        t0 = time.time()
        try:
            res = wait(start(take, parts, **kw), take, t0)
            return f"{take}: {res['status']} {res['latency_s']}s ~US${res['est_usd']} -> {res.get('local')} " \
                   f"{res.get('errors') or ''}"
        except Exception as e:  # noqa: BLE001
            return f"{take}: ERROR {str(e)[:600]}"
    with ThreadPoolExecutor(len(jobs)) as ex:
        return list(ex.map(one, jobs))


def _img(path: str) -> dict:
    uri, mime = upload(path)
    return {"type": "image", "uri": uri, "mime_type": mime}


def _vid(path: str) -> dict:
    uri, mime = upload(path)
    return {"type": "video", "uri": uri, "mime_type": mime}


def main() -> None:
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("sheet")
    s.add_argument("--prompt", required=True); s.add_argument("--images", nargs="*", default=[])
    s.add_argument("--out", required=True); s.add_argument("--aspect", default="16:9")
    e = sub.add_parser("edit")
    e.add_argument("--video", required=True); e.add_argument("--refs", nargs="*", default=[])
    e.add_argument("--prompt", required=True); e.add_argument("--name", required=True)
    e.add_argument("--takes", type=int, default=3)
    g = sub.add_parser("gen")
    g.add_argument("--refs", nargs="*", default=[]); g.add_argument("--prompt", required=True)
    g.add_argument("--name", required=True); g.add_argument("--duration", type=int, required=True)
    g.add_argument("--aspect", default="16:9"); g.add_argument("--first-frame"); g.add_argument("--last-frame")
    g.add_argument("--ref-video"); g.add_argument("--takes", type=int, default=3)
    a = ap.parse_args()

    if a.cmd == "sheet":
        print(sheet(Path(a.prompt).read_text(), [Path(i) for i in a.images], Path(a.out), a.aspect))
        return
    prompt = {"type": "text", "text": Path(a.prompt).read_text()}
    if a.cmd == "edit":
        d = duration_s(a.video)
        if abs(d - round(d)) > 0.02 or not 3 <= round(d) <= 15:
            sys.exit(f"El video dura {d:.2f} s: la edición exige un entero de 3 a 15 s exactos. Recortalo primero.")
        parts = [_img(r) for r in a.refs] + [_vid(a.video), prompt]
        jobs = [(f"{a.name}-{i + 1}", parts, {"duration_s_": round(d)}) for i in range(a.takes)]
    else:
        parts = []
        if a.first_frame:
            parts.append(_img(a.first_frame))
        if a.last_frame:
            parts.append(_img(a.last_frame))
        parts += [_img(r) for r in a.refs]
        if a.ref_video:
            parts.append(_vid(a.ref_video))
        parts.append(prompt)
        jobs = [(f"{a.name}-{i + 1}", parts, {"duration_s_": a.duration, "aspect": a.aspect})
                for i in range(a.takes)]
    for line in run_parallel(jobs):
        print(line, flush=True)


if __name__ == "__main__":
    main()
