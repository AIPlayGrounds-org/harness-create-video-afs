// Cama musical sintetizada para la v4 (sin samples de terceros): pad, arpegio, bajo y percusión suave a 100 BPM en La
// menor, con la forma del storyboard (tensión → producto → resultado → resolución). Determinista. Aplica el ducking
// con los eventos de sonido: node audio/music-v4.cjs <cues.json> <banco.json> <salida.wav>
"use strict";
const fs = require("fs");
const [, , CUES, BANK, OUT] = process.argv;
const SR = 48000, DUR = 30, N = SR * DUR, BEAT = 0.6, BAR = BEAT * 4;
const L = new Float32Array(N), R = new Float32Array(N);
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
// progresión por compás (2,4 s): Am7 · Fmaj7 · Cmaj7 · G6; al final, Fmaj7 → Cmaj7
const CH = { Am7: [57, 60, 64, 67], Fmaj7: [53, 57, 60, 64], Cmaj7: [48, 55, 59, 64], G6: [55, 59, 62, 64] };
const prog = ["Am7", "Fmaj7", "Am7", "Fmaj7", "Cmaj7", "G6", "Am7", "Fmaj7", "Cmaj7", "G6", "Fmaj7", "Cmaj7", "Cmaj7"];
const chordAt = (t) => CH[prog[Math.min(prog.length - 1, Math.floor(t / BAR))]];
// secciones (s): 0–8 tensión, 8–19 producto, 19–25 resultado, 25–30 resolución
const sec = (t) => (t < 8 ? 0 : t < 19 ? 1 : t < 25 ? 2 : 3);

// pad: aditivo (6 armónicos), dos voces desafinadas por oído, filtro de un polo con corte por sección
{
  let lpL = 0, lpR = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR, b = Math.floor(t / BAR), tb = t - b * BAR, xf = clamp(tb / 0.35);
    const cur = CH[prog[Math.min(prog.length - 1, b)]], prev = CH[prog[Math.max(0, Math.min(prog.length - 1, b - 1))]];
    let sl = 0, sr = 0;
    const voice = (notes, g) => { for (const m of notes) { const f = midi(m); for (let k = 1; k <= 6; k++) { const a = g / Math.pow(k, 1.4); sl += a * Math.sin(2 * Math.PI * f * k * 1.0015 * t); sr += a * Math.sin(2 * Math.PI * f * k * 0.9985 * t + 0.6); } } };
    voice(cur, xf); if (xf < 1) voice(prev, 1 - xf);
    const cut = [900, 1500, 2600, 1800][sec(t)], a = 1 - Math.exp((-2 * Math.PI * cut) / SR);
    lpL += a * (sl - lpL); lpR += a * (sr - lpR);
    const env = clamp(t / 1.2) * (t > 28.4 ? clamp((30 - t) / 1.6) : 1);
    L[i] += lpL * 0.05 * env; R[i] += lpR * 0.05 * env;
  }
}
// eventos con envolvente (pluck, bajo, bombo suave, hat)
function addTone(t0, f, dur, g, pan = 0, decay = 6, harm = 3) {
  const i0 = Math.floor(t0 * SR), n = Math.floor(dur * SR);
  for (let j = 0; j < n && i0 + j < N; j++) { const tt = j / SR, e = Math.exp(-decay * tt) * clamp(tt / 0.004); let s = 0; for (let k = 1; k <= harm; k++) s += Math.sin(2 * Math.PI * f * k * tt) / (k * k); s *= g * e; L[i0 + j] += s * (1 - pan) * 0.7; R[i0 + j] += s * (1 + pan) * 0.7; }
}
function addKick(t0, g) { const i0 = Math.floor(t0 * SR); let ph = 0; for (let j = 0; j < SR * 0.35 && i0 + j < N; j++) { const tt = j / SR, f = 48 + 90 * Math.exp(-28 * tt); ph += (2 * Math.PI * f) / SR; const s = Math.sin(ph) * Math.exp(-9 * tt) * g; L[i0 + j] += s; R[i0 + j] += s; } }
function addHat(t0, g) { const i0 = Math.floor(t0 * SR); let p = 0; for (let j = 0; j < SR * 0.06 && i0 + j < N; j++) { const w = rnd() * 2 - 1, hp = w - p; p = w; const s = hp * Math.exp(-70 * (j / SR)) * g; L[i0 + j] += s * 0.8; R[i0 + j] += s; } }
for (let step = 0; step * (BEAT / 2) < DUR - 1.6; step++) {
  const t = step * (BEAT / 2), s = sec(t), ch = chordAt(t), beat = step / 2;
  // arpegio en corcheas desde el producto
  if (s >= 1 && t < 28.2) { const order = [0, 1, 2, 3, 2, 1, 3, 2], m = ch[order[step % 8]] + 12; addTone(t, midi(m), 0.5, s === 2 ? 0.075 : 0.06, step % 2 ? 0.3 : -0.3, 7, 3); }
  // bajo: negras en la tensión (pulso), corcheas en el resultado
  if (step % 2 === 0 || s === 2) addTone(t, midi(ch[0] - 12), 0.45, s === 0 ? 0.11 : 0.13, 0, 5, 2);
  // bombo suave en 1 y 3; hat en contratiempos desde el producto
  if (step % 4 === 0 && s >= 1 && t < 28) addKick(t, s === 2 ? 0.32 : 0.24);
  if (step % 2 === 1 && s >= 1 && t < 28) addHat(t, s === 2 ? 0.05 : 0.035);
  if (s === 0 && step % 8 === 0) addKick(t, 0.16);
}
// acorde final del logo (25,8 s) que queda sonando
for (const m of [48, 55, 59, 64, 67]) addTone(25.8, midi(m), 4.2, 0.07, 0, 0.9, 4);

// ducking con los efectos: baja la cama bed_db (del banco) durante cada efecto, con ataque 40 ms y relevo 260 ms
if (CUES && BANK) {
  const cues = JSON.parse(fs.readFileSync(CUES, "utf8")), bank = JSON.parse(fs.readFileSync(BANK, "utf8"));
  const roles = bank.kits.producto.roles, red = new Float32Array(N);
  for (const c of cues) {
    const r = roles[c.role]; if (!r || r.bed_db < 6) continue;
    const tk = r.takes[0], a = c.start, b = c.start + tk.end_s, depth = r.bed_db * 0.6;
    for (let i = Math.max(0, Math.floor((a - 0.04) * SR)); i < Math.min(N, Math.floor((b + 0.26) * SR)); i++) {
      const t = i / SR, e = t < a ? (t - (a - 0.04)) / 0.04 : t > b ? 1 - (t - b) / 0.26 : 1; red[i] = Math.max(red[i], depth * clamp(e));
    }
  }
  for (let i = 0; i < N; i++) { const g = Math.pow(10, -red[i] / 20); L[i] *= g; R[i] *= g; }
}
// normaliza a −3 dBFS de pico y escribe WAV 16 bits estéreo
let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
const g = 0.707 / pk, buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(clamp(L[i] * g, -1, 1) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(clamp(R[i] * g, -1, 1) * 32767), 46 + i * 4); }
fs.writeFileSync(OUT, buf); console.log(OUT);
