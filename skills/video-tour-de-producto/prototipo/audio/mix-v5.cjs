// Audio de la v5: ubica cada efecto del banco del producto en el cuadro de su acción, sintetiza la cama con ducking,
// mezcla con ffmpeg (adelay por efecto, amix normalize=0), normaliza a −14 LUFS / −1 dBTP (dos pasadas) y lo une al video.
//   node audio/mix-v5.cjs <video-mudo.mp4> <salida.mp4>
// Banco de efectos: carpeta TOUR_SFX (por defecto prototipo/sfx) con sfx-bank.json y v1/. FFmpeg: PATH o FFMPEG.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, ".."), OUTD = path.join(ROOT, "out", "audio-v5"); fs.mkdirSync(OUTD, { recursive: true });
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const SFX = process.env.TOUR_SFX || path.join(ROOT, "sfx");
const [, , VIDEO, FINAL] = process.argv;
const F = require(path.join(ROOT, "film-v5.cjs")), CFG = F.CFG, A = CFG.audio;
const BANKF = path.join(SFX, "sfx-bank.json"), bank = JSON.parse(fs.readFileSync(BANKF, "utf8")), roles = bank.kits[A.kit].roles;
const SFXDIR = path.join(SFX, "v1");

// 1) ubicar: inicio = evento + offset del rol − (onset o pico de la toma); respeta el intervalo mínimo del rol
const used = {}, lastByRole = {}, placements = [];
for (const c of F.cues()) {
  const r = roles[c.role]; if (!r) throw new Error("rol sin banco: " + c.role);
  const gap = (r.min_gap_ms || 0) / 1000;
  if (lastByRole[c.role] != null && c.t - lastByRole[c.role] < gap) continue;
  const n = used[c.role] = (used[c.role] || 0) + 1, tk = r.takes[(n - 1) % r.takes.length];
  const sync = r.align === "peak" ? tk.peak_s : tk.onset_s, start = c.t + r.offset_ms / 1000 - sync;
  placements.push({ role: c.role, event_s: c.t, frame: Math.round(c.t * CFG.fps), start: +Math.max(0, start).toFixed(4), file: tk.file, gain_db: +(r.level_db + c.db).toFixed(1) });
  lastByRole[c.role] = c.t;
}
fs.writeFileSync(path.join(OUTD, "placements.json"), JSON.stringify(placements, null, 1));
// 2) cama con ducking
const music = path.join(OUTD, "music-v5.wav");
execFileSync(process.execPath, [path.join(__dirname, "music-v4.cjs"), path.join(OUTD, "placements.json"), BANKF, music], { stdio: "inherit" });
// 3) mezcla
const SFX_BUS = -5, MUSIC_DB = -7;
// bus de efectos armado en Node: cada archivo se decodifica una vez (f32 estéreo 48 kHz) y se suma en su muestra exacta
// con su ganancia; ffmpeg solo mezcla dos entradas (con muchas entradas abre un hilo por cada una y choca con el límite)
const SR = 48000, NS = SR * CFG.duration, bus = new Float32Array(NS * 2), dec = {};
for (const p of placements) {
  if (!dec[p.file]) { const raw = execFileSync(FFMPEG, ["-v", "error", "-threads", "1", "-i", path.join(SFXDIR, p.file), "-ar", "48000", "-ac", "2", "-f", "f32le", "-"], { maxBuffer: 1 << 28 }); dec[p.file] = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4); }
  const src = dec[p.file], g = Math.pow(10, (p.gain_db + SFX_BUS) / 20), i0 = Math.round(p.start * SR) * 2;
  for (let j = 0; j < src.length && i0 + j < bus.length; j++) bus[i0 + j] += src[j] * g;
}
const busF = path.join(OUTD, "sfx-bus.f32"); fs.writeFileSync(busF, Buffer.from(bus.buffer));
const fc = `[0:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=${MUSIC_DB}dB,afade=t=in:d=0.6,afade=t=out:st=${CFG.duration - 1.2}:d=1.2[m];[1:a]aformat=sample_rates=48000:channel_layouts=stereo[s];[m][s]amix=inputs=2:normalize=0:dropout_transition=0,atrim=0:${CFG.duration}[mix]`;
const pre = path.join(OUTD, "mix-pre.wav");
execFileSync(FFMPEG, ["-y", "-v", "error", "-i", music, "-f", "f32le", "-ar", "48000", "-ac", "2", "-i", busF, "-filter_complex", fc, "-map", "[mix]", "-ar", "48000", "-c:a", "pcm_s24le", pre]);
// 4) loudnorm en dos pasadas
const ln = `loudnorm=I=${A.lufs}:TP=${A.truePeak - 1.3}:LRA=11`;
const se = (a) => require("child_process").spawnSync(FFMPEG, a, { encoding: "utf8" }).stderr;
const e1 = se(["-hide_banner", "-nostats", "-i", pre, "-af", ln + ":print_format=json", "-f", "null", "-"]);
const meas = JSON.parse(e1.slice(e1.lastIndexOf("{"), e1.lastIndexOf("}") + 1));
const mixed = path.join(OUTD, "mix-v5.wav");
execFileSync(FFMPEG, ["-y", "-v", "error", "-i", pre, "-af", `${ln}:measured_I=${meas.input_i}:measured_TP=${meas.input_tp}:measured_LRA=${meas.input_lra}:measured_thresh=${meas.input_thresh}:offset=${meas.target_offset}:linear=true`, "-ar", "48000", "-c:a", "pcm_s24le", mixed]);
// 5) unir al video (AAC 192 kbps) y medir el resultado final
execFileSync(FFMPEG, ["-y", "-v", "error", "-i", VIDEO, "-i", mixed, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", FINAL]);
const ebu = se(["-hide_banner", "-nostats", "-i", FINAL, "-filter_complex", "ebur128=peak=true", "-f", "null", "-"]);
const sum = ebu.slice(ebu.lastIndexOf("Summary:")); const I = (sum.match(/I:\s+(-?[\d.]+) LUFS/) || [])[1], TP = (sum.match(/Peak:\s+(-?[\d.]+) dBFS/) || [])[1], LRA = (sum.match(/LRA:\s+(-?[\d.]+) LU/) || [])[1];
fs.writeFileSync(path.join(OUTD, "loudness.json"), JSON.stringify({ integrated_lufs: +I, true_peak_dbtp: +TP, lra_lu: +LRA, file: FINAL }, null, 1));
console.log(`loudness final: ${I} LUFS integrados · true peak ${TP} dBTP · LRA ${LRA} LU`);
console.log(`${placements.length} efectos ubicados → ${path.join(OUTD, "placements.json")}`);
console.log(FINAL);
