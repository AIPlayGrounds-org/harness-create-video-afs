// node render.cjs still 3.5 12 …        → out/stills/t-<t>.png
// node render.cjs sheet [--n 4]         → out/sheet.jpg (n cuadros por escena)
// node render.cjs bench                 → ms por cuadro con y sin perspectiva
// node render.cjs video [--from a --to b --out f.mp4 --workers 3]   (tramos en procesos hijos + concat)
// Memoria: cede el event loop (setImmediate) y llama a gc() cada 10 cuadros; correr con
//   node --expose-gc render.cjs video   (en Linux, con prlimit --as=6000000000 delante para limitar la memoria)
// FFmpeg: el del PATH, o la ruta en FFMPEG.
"use strict";
const path = require("path"), fs = require("fs"), os = require("os"), { spawn } = require("child_process");
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const OUT = path.join(__dirname, "out");
const yieldLoop = () => new Promise((r) => setImmediate(r));

const F = require(path.join(__dirname, process.env.FILM || "film.cjs")); // FILM=film-v2.cjs para la v2
const args = process.argv.slice(2), mode = args[0];
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const STILLS = path.join(OUT, opt("--stills", "stills")); fs.mkdirSync(STILLS, { recursive: true });

(async () => {
  if (F.init) await F.init();
  const cv = F.createCanvas(F.W, F.H), ctx = cv.getContext("2d");
  if (mode === "still") {
    for (const s of args.slice(1).filter((a, i, A) => !a.startsWith("--") && !(A[i - 1] || "").startsWith("--") && Number.isFinite(+a))) {
      const t0 = process.hrtime.bigint(); F.draw(ctx, +s); const ms = Number(process.hrtime.bigint() - t0) / 1e6;
      const f = path.join(STILLS, `${opt("--prefix", "t")}-${(+s).toFixed(2).padStart(5, "0")}.png`); fs.writeFileSync(f, cv.toBuffer("image/png")); console.log(f, `${ms.toFixed(0)} ms`);
      await yieldLoop();
    }
    return;
  }
  if (mode === "sheet") {
    const n = +opt("--n", 4), ts = [];
    F.SCENES.forEach((s) => { for (let k = 0; k < n; k++) ts.push([s.id, +(s.start + ((k + 0.5) / n) * (s.end - s.start)).toFixed(2)]); });
    const extra = opt("--times", null); if (extra) { ts.length = 0; extra.split(",").forEach((x) => ts.push(["", +x])); }
    const tw = 640, th = 360, cols = n <= 4 ? n : 4, rows = Math.ceil(ts.length / cols);
    const sheet = F.createCanvas(tw * cols, th * rows), sx = sheet.getContext("2d");
    for (let i = 0; i < ts.length; i++) {
      const [id, t] = ts[i]; F.draw(ctx, t); sx.drawImage(cv, (i % cols) * tw, Math.floor(i / cols) * th, tw, th);
      sx.fillStyle = "rgba(0,0,0,.6)"; sx.fillRect((i % cols) * tw, Math.floor(i / cols) * th, 150, 24);
      sx.fillStyle = "#d1e043"; sx.font = "15px Geist Mono"; sx.fillText(`${id} ${t}s`, (i % cols) * tw + 6, Math.floor(i / cols) * th + 17);
      if (i % 10 === 9) await yieldLoop();
    }
    const f = opt("--out", path.join(OUT, "sheet.jpg")); fs.writeFileSync(f, sheet.toBuffer("image/jpeg", 88)); console.log(f); return;
  }
  if (mode === "bench") {
    const run = (label, ts) => { let tot = 0; for (const t of ts) { const t0 = process.hrtime.bigint(); F.draw(ctx, t); ctx.getImageData(0, 0, 1, 1); tot += Number(process.hrtime.bigint() - t0) / 1e6; } console.log(label.padEnd(36), (tot / ts.length).toFixed(1), "ms/cuadro"); };
    const r = (a, b, n = 20) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n);
    F.draw(ctx, 1); // calentar
    run("con perspectiva (Studio 3D, 2-20 s)", r(2, 20, 40)); await yieldLoop();
    run("sin perspectiva (cifra y cierre, 23-32 s)", r(23, 32, 30));
    return;
  }
  if (mode === "chunk") { // un proceso, un tramo de cuadros → un segmento mp4 (mismo códec, se concatena sin recodificar)
    const f0 = +args[1], f1 = +args[2], out = args[3];
    const ff = spawn(FFMPEG, ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${F.W}x${F.H}`, "-r", String(F.FPS), "-i", "-",
      "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-threads", "1", out], { stdio: ["pipe", "inherit", "inherit"] });
    for (let i = f0; i < f1; i++) {
      F.draw(ctx, i / F.FPS);
      if (!ff.stdin.write(Buffer.from(cv.data()))) await new Promise((r) => ff.stdin.once("drain", r));
      if ((i - f0) % 10 === 9) { if (global.gc) global.gc(); await yieldLoop(); process.send && process.send(i - f0 + 1); }
    }
    ff.stdin.end(); await new Promise((r) => ff.on("close", r)); return;
  }
  if (mode === "video") { // procesos hijos en paralelo (los worker_threads fugaban ~8 MB por cuadro con @napi-rs/canvas)
    const from = +opt("--from", 0), to = Math.min(F.DURATION, +opt("--to", F.DURATION));
    const out = opt("--out", path.join(OUT, "ia-academy-lanzamiento-16x9.mp4"));
    const i0 = Math.round(from * F.FPS), i1 = Math.round(to * F.FPS), N = i1 - i0, nw = Math.max(1, Math.min(4, +opt("--workers", 3)));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "iaa-")), t0 = Date.now(), done = new Array(nw).fill(0);
    const parts = Array.from({ length: nw }, (_, k) => [i0 + Math.round((N * k) / nw), i0 + Math.round((N * (k + 1)) / nw), path.join(tmp, `p${k}.mp4`)]);
    await Promise.all(parts.map(([a, b, f], k) => new Promise((res, rej) => {
      const cp = require("child_process").fork(__filename, ["chunk", a, b, f], { execArgv: ["--expose-gc"] });
      cp.on("message", (n) => { done[k] = n; const w = done.reduce((x, y) => x + y); process.stdout.write(`\r${w}/${N}  ${(w / ((Date.now() - t0) / 1000)).toFixed(1)} fps   `); });
      cp.on("exit", (c) => (c === 0 ? res() : rej(new Error(`tramo ${k} salió con ${c}`))));
    })));
    fs.writeFileSync(path.join(tmp, "list.txt"), parts.map((p) => `file '${p[2]}'`).join("\n"));
    await new Promise((r) => spawn(FFMPEG, ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", path.join(tmp, "list.txt"), "-c", "copy", "-movflags", "+faststart", out], { stdio: "inherit" }).on("close", r));
    fs.rmSync(tmp, { recursive: true, force: true });
    const secs = (Date.now() - t0) / 1000;
    console.log(`\n${out}  ${N} cuadros en ${secs.toFixed(0)} s (${((secs * 1000) / N).toFixed(0)} ms/cuadro de pared con ${nw} procesos)`);
    return;
  }
  console.log("modo: still | sheet | bench | video");
})();
