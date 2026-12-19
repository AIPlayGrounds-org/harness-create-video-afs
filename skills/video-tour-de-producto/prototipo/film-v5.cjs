// AI-Academy — prototipo de lanzamiento v4: v5: oficio AE (aura en botones, transiciones motivadas, motion blur, íconos animados) sobre la v4 (5 funciones,
// nada se detiene), tema claro Avena y audio (efectos del banco + música, mezcla en mix-v4.cjs). Canvas 2D, 1920×1080, 30 fps. Determinista: draw(ctx, T) no guarda estado entre cuadros.
// La interfaz vive en un "mundo" (coordenadas de UI) y una cámara viaja por dentro: zooms guiados, foco selectivo
// (lo demás desenfocado y atenuado), inclinación 3D suave con una malla de perspectiva y match cuts entre escenas.
// Tema: THEME=light usa Avena claro (crema y oliva); por defecto, Avena oscuro (negro real y lima).
// Dependencias: @napi-rs/canvas del harness (node_modules de la raíz) o CANVAS_FILM_DEPS; fuentes en TOUR_FONTS
// (por defecto prototipo/fonts): Geist-*.ttf, GeistMono-*.ttf y YoungSerif-Regular.ttf.
"use strict";
const path = require("path"), os = require("os");
const fs = require("fs");
const DEPS = process.env.CANVAS_FILM_DEPS;
const { createCanvas, loadImage, GlobalFonts, Path2D } = require(DEPS ? path.join(DEPS, "node_modules", "@napi-rs/canvas") : "@napi-rs/canvas");
// Una fuente de respaldo es un bug (references/render.md): avisa de cada archivo que falte.
const FONTS = process.env.TOUR_FONTS || path.join(__dirname, "fonts");
const registerFont = (file, family) => {
  const candidates = [path.join(FONTS, file), DEPS && path.join(DEPS, "node_modules", "geist", "dist", "fonts", family === "Geist" ? "geist-sans" : "geist-mono", file)];
  const found = candidates.find((f) => f && fs.existsSync(f));
  if (found) GlobalFonts.registerFromPath(found, family);
  else console.warn(`Falta la fuente ${file} en ${FONTS}: el render usará una de respaldo.`);
};
for (const w of ["Regular", "Medium", "SemiBold", "Bold"]) { registerFont(`Geist-${w}.ttf`, "Geist"); registerFont(`GeistMono-${w}.ttf`, "Geist Mono"); }
registerFont("YoungSerif-Regular.ttf", "Young Serif");

const CFG = require(path.join(__dirname, "config-v5.cjs"));
const W = 1920, H = 1080, FPS = CFG.fps, DURATION = CFG.duration;
const SANS = "Geist", MONO = "Geist Mono", SERIF = "Young Serif";
const LIGHT = (process.env.THEME || CFG.theme) === "light";
// ── tokens: config-v5.cjs › colors (paleta Avena del producto de ejemplo) ─────────────────────────────────────
// primary = botón principal · brand = foco, caret, progreso, estado activo · brand2 = texto de acento
const C = CFG.colors[LIGHT ? "light" : "dark"];

// ── utilidades ───────────────────────────────────────────────────────────────────────────────────────
const PI = Math.PI, TAU = PI * 2, DEG = PI / 180;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
function bezier(x1, y1, x2, y2) { // cubic-bezier de CSS, por Newton
  return (x) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let u = x;
    for (let i = 0; i < 8; i++) {
      const bx = 3 * x1 * u * (1 - u) ** 2 + 3 * x2 * u * u * (1 - u) + u ** 3 - x;
      const d = 3 * x1 * (1 - u) ** 2 + 6 * (x2 - x1) * u * (1 - u) + 3 * (1 - x2) * u * u;
      if (Math.abs(d) < 1e-6) break; u = clamp(u - bx / d);
    }
    return 3 * y1 * u * (1 - u) ** 2 + 3 * y2 * u * u * (1 - u) + u ** 3;
  };
}
const E = {
  expo: (k) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k)),
  quint: (k) => 1 - Math.pow(1 - k, 5),
  out: (k) => 1 - Math.pow(1 - k, 3),
  inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  in: (k) => k * k * k,
  soft: bezier(0.2, 0.7, 0.2, 1),      // --ease-out-soft del Studio
  spring: bezier(0.34, 1.4, 0.64, 1),  // --ease-spring: solo confirmaciones
  cam: bezier(0.65, 0, 0.25, 1),       // movimientos de cámara: arranque lento, frenada larga
};
function hash(a, b = 0) { let h = Math.imul((a | 0) ^ 0x27d4eb2d, 0x9e3779b1); h ^= Math.imul((b | 0) + 0x165667b1, 0x85ebca77); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; }
function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a).toFixed(3)})`; }
function mix(h1, h2, k) { const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16); const ch = (s) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, k)); return `rgb(${ch(16)},${ch(8)},${ch(0)})`; }
// claves [[t, ...valores]] con easing de cámara
function keys(K, t, ease = E.cam) {
  if (t <= K[0][0]) return K[0].slice(1);
  for (let i = 1; i < K.length; i++) { const a = K[i - 1], b = K[i]; if (t <= b[0]) { const k = ease(seg(t, a[0], b[0])); return a.slice(1).map((v, j) => lerp(v, b[j + 1], k)); } }
  return K[K.length - 1].slice(1);
}

// ── texto ────────────────────────────────────────────────────────────────────────────────────────────
function font(o) { return `${o.w || 400} ${o.size || 16}px ${o.f || SANS}`; }
function T(ctx, s, x, y, o = {}) {
  const a = o.a == null ? 1 : o.a; if (!s || a <= 0.003) return 0;
  ctx.save(); ctx.font = font(o); ctx.letterSpacing = `${o.ls || 0}px`; ctx.textAlign = o.align || "left"; ctx.textBaseline = o.base || "alphabetic";
  ctx.globalAlpha *= a; ctx.fillStyle = o.c || C.ink; if (o.blur > 0.05) ctx.filter = `blur(${o.blur.toFixed(2)}px)`;
  ctx.fillText(s, x, y); const w = ctx.measureText(s).width; ctx.restore(); return w;
}
function tw(ctx, s, o = {}) { ctx.save(); ctx.font = font(o); ctx.letterSpacing = `${o.ls || 0}px`; const w = ctx.measureText(s).width; ctx.restore(); return w; }
function wrap(ctx, s, maxW, o) { const out = []; let line = ""; for (const wd of s.split(" ")) { const tr = line ? line + " " + wd : wd; if (tw(ctx, tr, o) > maxW && line) { out.push(line); line = wd; } else line = tr; } if (line) out.push(line); return out; }

// Titular cinético: cada palabra sube desde 0.55em con desenfoque y opacidad (expo, sin rebote); sale hacia arriba.
function kinetic(ctx, lines, x, y0, o, t, tIn, tOut, st = 0.075) {
  const lh = o.lh || o.size * 1.08; let n = 0;
  lines.forEach((ln, li) => {
    let cx = x; const sp = tw(ctx, " ", o);
    ln.split(" ").forEach((wd) => {
      const k = E.expo(seg(t, tIn + n * st, tIn + n * st + 1.0));
      const kx = tOut == null ? 0 : E.inOut(seg(t, tOut + n * 0.035, tOut + n * 0.035 + 0.55));
      const a = Math.min(1, k * 1.5) * (1 - kx);
      const w = tw(ctx, wd, o);
      if (a > 0.003) T(ctx, wd, cx, y0 + li * lh + (1 - k) * o.size * 0.55 - kx * o.size * 0.35, { ...o, a: a * (o.a == null ? 1 : o.a), blur: (1 - k) * o.size * 0.12 + kx * 10 });
      cx += w + sp; n++;
    });
  });
  return n;
}
// Bloque de la izquierda: titular serif + subtítulo + línea gris (Young Serif · Geist 500 · Geist 400)
function leftBlock(ctx, t, b) {
  const X = 120, maxW = 600;
  let size = 92; while (Math.max(...b.h.map((l) => tw(ctx, l, { f: SERIF, size }))) > maxW) size -= 2;
  const lh = size * 1.06, hH = lh * b.h.length, total = hH + 34 + 40 + 16 + 30;
  const top = 540 - total / 2, y1 = top + size * 0.82;
  const n = kinetic(ctx, b.h, X, y1, { f: SERIF, size, c: C.ink, ls: -size * 0.01, lh }, t, b.tIn, b.tOut);
  const ySub = top + hH + 34 + 26;
  kinetic(ctx, [b.sub], X, ySub, { f: SANS, w: 500, size: 32, c: C.body, ls: -0.5 }, t, b.tIn + n * 0.075 + 0.25, b.tOut == null ? null : b.tOut + 0.05, 0.035);
  kinetic(ctx, [b.gray], X, ySub + 50, { f: SANS, w: 400, size: 22, c: "#7d7d7d" }, t, b.tIn + n * 0.075 + 0.6, b.tOut == null ? null : b.tOut + 0.1, 0.02);
}

// ── formas e íconos ─────────────────────────────────────────────────────────────────────────────────
function rr(ctx, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function box(ctx, x, y, w, h, r, fill, stroke, lw = 1) { rr(ctx, x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } }
// Íconos lucide (la librería del Studio), en su rejilla de 24 con trazo 2
const ICON = {
  paperclip: ["m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551"],
  chevron: ["m6 9 6 6 6-6"], arrowUp: ["m5 12 7-7 7 7", "M12 19V5"], check: ["M20 6 9 17l-5-5"],
  circleCheck: ["M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20", "m9 12 2 2 4-4"],
  sliders: ["M21 4h-7", "M10 4H3", "M21 12h-9", "M8 12H3", "M21 20h-5", "M12 20H3", "M14 2v4", "M8 10v4", "M16 18v4"],
  zap: ["M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"],
  video: ["m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5", "M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"],
  panel: ["M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z", "M9 3v18"],
  plus: ["M5 12h14", "M12 5v14"],
  history: ["M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5", "M12 7v5l4 2"],
  folder: ["M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"],
  gear: ["M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6", "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"],
  clipboard: ["M9 2h6a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z", "M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2", "m9 14 2 2 4-4"],
  sparkles: ["M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"],
  music: ["M9 18V5l12-2v13", "M6 15a3 3 0 1 0 0 6a3 3 0 1 0 0-6", "M18 13a3 3 0 1 0 0 6a3 3 0 1 0 0-6"],
  wave: ["M2 10v3", "M6 6v11", "M10 3v18", "M14 8v7", "M18 5v13", "M22 10v3"],
  captions: ["M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z", "M7 15h4M15 15h2M7 11h2M13 11h4"],
  scissors: ["M6 3a3 3 0 1 0 0 6a3 3 0 1 0 0-6", "M6 15a3 3 0 1 0 0 6a3 3 0 1 0 0-6", "M20 4 8.12 15.88", "M14.47 14.48 20 20", "M8.12 8.12 12 12"],
  pen: ["M12 19h8", "M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"],
  download: ["M12 15V3", "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4", "m7 10 5 5 5-5"],
  coin: ["M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20", "M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8", "M12 18V6"],
  pencil: ["M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"],
  search: ["M11 3a8 8 0 1 0 0 16a8 8 0 1 0 0-16", "m21 21-4.3-4.3"],
  image: ["M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z", "M9 7a2 2 0 1 0 0 4a2 2 0 1 0 0-4", "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"],
  shapes: ["M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z", "M4 14h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z", "M17.5 14a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7"],
  mail: ["M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"],
  square: ["M7 7h10v10H7z"],
};
const P2D = {};
function icon(ctx, name, x, y, s, color, lw = 2, a = 1) {
  if (a <= 0.003) return;
  if (!P2D[name]) P2D[name] = ICON[name].map((d) => new Path2D(d));
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(s / 24, s / 24);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const p of P2D[name]) ctx.stroke(p);
  ctx.restore();
}
function spinner(ctx, x, y, r, t, color) { ctx.save(); ctx.strokeStyle = rgba(color, 0.2); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.strokeStyle = color; ctx.lineCap = "round"; ctx.beginPath(); const a0 = t * 7; ctx.arc(x, y, r, a0, a0 + 1.9); ctx.stroke(); ctx.restore(); }

// Logo AI-Academy en oscuro: cuadro lima (degradado --logo-a → --logo-b), A abierta y punto oliva oscuro.
// draw 0..1 dibuja el trazo de la A (logo-draw); dot 0..1 hace aparecer el punto (logo-spark).
function logo(ctx, x, y, s, o = {}) {
  const draw = o.draw == null ? 1 : o.draw, dot = o.dot == null ? 1 : o.dot, a = o.a == null ? 1 : o.a;
  if (a <= 0.003) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(s / 64, s / 64);
  const g = ctx.createLinearGradient(0, 0, 64, 64); g.addColorStop(0, C.logoA); g.addColorStop(1, C.logoB);
  rr(ctx, 0, 0, 64, 64, 16); ctx.fillStyle = g; ctx.fill();
  if (draw > 0) {
    ctx.strokeStyle = C.logoFg; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.lineJoin = "round";
    const L = 2 * Math.hypot(17, 32); ctx.setLineDash([L * draw, L]); ctx.beginPath(); ctx.moveTo(15, 47); ctx.lineTo(32, 15); ctx.lineTo(49, 47); ctx.stroke(); ctx.setLineDash([]);
  }
  if (dot > 0) { ctx.fillStyle = C.logoDot; ctx.beginPath(); ctx.arc(32, 35, 3.4 * dot, 0, TAU); ctx.fill(); }
  ctx.restore();
}
// Cursor del mouse (flecha estilo macOS) con clic
function cursor(ctx, x, y, o = {}) {
  const a = o.a == null ? 1 : o.a; if (a <= 0.003) return;
  const press = o.press || 0, s = (o.s || 1) * (1 - press * 0.12);
  if (o.ring > 0 && o.ring < 1) { ctx.save(); ctx.globalAlpha = a * (1 - o.ring) * 0.7; ctx.strokeStyle = C.brand; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 10 + o.ring * 34, 0, TAU); ctx.stroke(); ctx.restore(); }
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(s * 1.25, s * 1.25);
  ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.lineTo(5.2, 17); ctx.lineTo(8.6, 25); ctx.lineTo(12.2, 23.5); ctx.lineTo(8.8, 15.8); ctx.lineTo(15.8, 15.6); ctx.closePath();
  ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.shadowColor = "transparent"; ctx.strokeStyle = "#111"; ctx.lineWidth = 1.3; ctx.lineJoin = "round"; ctx.stroke();
  ctx.restore();
}
// Recorrido del cursor: [[t, x, y]] en coordenadas del panel; los clics son instantes. Devuelve {x, y, press, ring, a}
function cursorAt(path, clicks, t, tShow, tHide) {
  const [x, y] = keys(path, t, E.inOut);
  let press = 0, ring = -1;
  for (const c of clicks) { press = Math.max(press, Math.min(seg(t, c - 0.08, c), 1 - seg(t, c + 0.04, c + 0.16))); if (t >= c && t < c + 0.5) ring = seg(t, c, c + 0.5); }
  const a = Math.min(E.out(seg(t, tShow, tShow + 0.3)), 1 - seg(t, tHide, tHide + 0.3));
  return { x, y, press, ring, a };
}


// ════════════════════════════════════════ v2 ════════════════════════════════════════════════════════
// ── stills del video de ejemplo: generados con el runtime Canvas del producto (tools/gen-stills.cjs) ─────────
const G = { ready: false, img: {} };
const SCENE_IMGS = ["portada", "flujo-avatar", "comparacion", "puntos-clave", "cierre"];
const SCENE_NAMES = ["Portada", "Cómo responde", "Antes y después", "Tres reglas", "Cierre"];
const SCENE_DUR = ["0:10", "0:14", "0:12", "0:14", "0:10"];
function scaleTo(im, w, h) { const c = createCanvas(Math.round(w), Math.round(h)), x = c.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, w, h); return c; }
// Si falta un still en assets/ (no está en el repo; ver tools/gen-stills.cjs), dibuja un marcador con su nombre
// para que el prototipo se pueda renderizar igual y se vea qué imagen hay que aportar.
const STILL_SIZE = { "16x9": [1920, 1080], "9x16": [1080, 1920], "4x5": [1080, 1350], "1x1": [1080, 1080] };
async function loadStill(dir, name, fmt) {
  const file = path.join(dir, `rt-${name}-${fmt}.png`);
  if (fs.existsSync(file)) return loadImage(fs.readFileSync(file));
  const [w, h] = STILL_SIZE[fmt], c = createCanvas(w, h), x = c.getContext("2d");
  x.fillStyle = C.panel || "#eeeeea"; x.fillRect(0, 0, w, h);
  x.strokeStyle = C.lineStrong || "#cccccc"; x.lineWidth = 8; x.strokeRect(4, 4, w - 8, h - 8);
  x.fillStyle = C.muted || "#666666"; x.font = `600 ${Math.round(h / 14)}px ${SANS}`; x.textAlign = "center"; x.textBaseline = "middle";
  x.fillText(`rt-${name}-${fmt}.png`, w / 2, h / 2);
  return c;
}
async function init() {
  if (G.ready) return;
  const A = path.join(__dirname, "assets");
  for (const n of SCENE_IMGS) { const im = await loadStill(A, n, "16x9"); G.img[n] = { big: scaleTo(im, 960, 540), sm: scaleTo(im, 320, 180) }; }
  for (const f of ["9x16", "4x5", "1x1"]) { const im = await loadStill(A, "portada", f); G.img["portada-" + f] = scaleTo(im, im.width / 2, im.height / 2); }
  G.img["portada-16x9"] = G.img.portada.big;
  G.ui = createCanvas(W, H); G.uctx = G.ui.getContext("2d");
  G.comp = createCanvas(W, H); G.cctx = G.comp.getContext("2d");
  G.small = createCanvas(W / 6, H / 6); G.sctx = G.small.getContext("2d"); G.mask = createCanvas(W / 6, H / 6); G.mctx = G.mask.getContext("2d"); G.x = createCanvas(W, H); G.xctx = G.x.getContext("2d");
  // rejilla del fondo (con su desvanecido radial horneado) y viñeta
  G.grid = createCanvas(W + 128, H + 128); { const g = G.grid.getContext("2d"); g.strokeStyle = C.grid; g.lineWidth = 1;
    for (let x = 0; x <= W + 128; x += 64) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H + 128); g.stroke(); }
    for (let y = 0; y <= H + 128; y += 64) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W + 128, y + 0.5); g.stroke(); }
    g.globalCompositeOperation = "destination-in"; const m = g.createRadialGradient(W / 2 + 64, H / 2 + 64, 120, W / 2 + 64, H / 2 + 64, W * 0.62);
    m.addColorStop(0, "rgba(0,0,0,1)"); m.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = m; g.fillRect(0, 0, W + 128, H + 128); }
  G.vig = createCanvas(W, H); { const v = G.vig.getContext("2d"), g = v.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.75); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, LIGHT ? "rgba(120,120,90,.10)" : "rgba(0,0,0,.55)"); v.fillStyle = g; v.fillRect(0, 0, W, H); }
  G.glow = createCanvas(512, 512); { const c = G.glow.getContext("2d"), g = c.createRadialGradient(256, 256, 0, 256, 256, 256); g.addColorStop(0, rgba(C.glow, 1)); g.addColorStop(0.45, rgba(C.glow, 0.35)); g.addColorStop(1, rgba(C.glow, 0)); c.fillStyle = g; c.fillRect(0, 0, 512, 512); }
  G.ready = true;
}
function still(ctx, name, x, y, w, h, r = 6, a = 1) {
  if (a <= 0.003) return;
  const im = G.img[name] && G.img[name].sm ? (w * (ctx.getTransform().a || 1) > 330 ? G.img[name].big : G.img[name].sm) : G.img[name];
  ctx.save(); ctx.globalAlpha *= a; rr(ctx, x, y, w, h, r); ctx.clip(); ctx.drawImage(im, x, y, w, h); ctx.restore();
  ctx.save(); ctx.globalAlpha *= a * 0.6; box(ctx, x, y, w, h, r, null, LIGHT ? "rgba(0,0,0,.10)" : "rgba(255,255,255,.10)", 1); ctx.restore();
}

// ── fondo: negro (o avena) con rejilla que se desplaza con la cámara y destellos lentos de la paleta ─
function background(ctx, t, px, py) {
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  const gx = ((px % 64) + 64) % 64, gy = ((py % 64) + 64) % 64; ctx.drawImage(G.grid, -64 - gx + 64 - 64, -64 - gy + 64 - 64);
  const blob = (x, y, r, a) => { ctx.save(); ctx.globalAlpha = a; ctx.drawImage(G.glow, x - r, y - r, r * 2, r * 2); ctx.restore(); };
  blob(W * 0.72 + Math.sin(t * 0.21) * 120, H * 0.35 + Math.cos(t * 0.17) * 80, 760, C.glowA);
  blob(W * 0.18 + Math.cos(t * 0.13) * 90, H * 0.85 + Math.sin(t * 0.19) * 60, 620, C.glowA * 0.6);
}

// ── callout: punto en la UI + línea guía que se dibuja + etiqueta ───────────────────────────────────
function callout(ctx, t, c, ax, ay) {
  const kin = E.soft(seg(t, c.t0, c.t0 + 0.45)), kout = 1 - E.inOut(seg(t, c.t1, c.t1 + 0.35)); if (kin <= 0 || kout <= 0) return;
  const o = { w: 500, size: 22 }, tw0 = tw(ctx, c.text, o), bw = tw0 + 50, bh = 46;
  const lx = ax + c.dx, ly = ay + c.dy, bx = c.align === "right" ? lx - bw : c.align === "center" ? lx - bw / 2 : lx, by = ly - bh / 2;
  // extremo de la línea en el borde de la etiqueta más cercano al punto
  const ex = clamp(ax, bx, bx + bw), ey = clamp(ay, by, by + bh);
  ctx.save(); ctx.globalAlpha *= kout;
  const lk = E.soft(seg(t, c.t0, c.t0 + 0.4));
  ctx.strokeStyle = rgba(C.brand, 0.85); ctx.lineWidth = 1.6; ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(lerp(ax, ex, lk), lerp(ay, ey, lk)); ctx.stroke();
  const pr = (t - c.t0) % 1.6 / 1.6; ctx.strokeStyle = rgba(C.brand, 0.5 * (1 - pr)); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(ax, ay, 6 + pr * 16, 0, TAU); ctx.stroke();
  ctx.fillStyle = C.brand; ctx.beginPath(); ctx.arc(ax, ay, 5 * Math.min(1, kin * 2), 0, TAU); ctx.fill();
  const pk = E.soft(seg(t, c.t0 + 0.18, c.t0 + 0.6)); ctx.globalAlpha *= pk; ctx.translate(0, (1 - pk) * 8);
  ctx.save(); ctx.shadowColor = C.shadow; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8; box(ctx, bx, by, bw, bh, 12, C.callBg); ctx.restore();
  box(ctx, bx, by, bw, bh, 12, null, rgba(C.brand, 0.55), 1.3);
  ctx.fillStyle = C.brand; rr(ctx, bx + 16, by + bh / 2 - 4, 8, 8, 2); ctx.fill();
  T(ctx, c.text, bx + 34, by + bh / 2 + 7.5, { ...o, c: C.ink });
  ctx.restore();
}

const w2s = (cam, X, Y) => [cam.ax + (X - cam.x) * cam.z, cam.ay + (Y - cam.y) * cam.z];
function tiltPt(cam, x, y) {
  let X = x - cam.ax, Y = y - cam.ay, Z = 0;
  const cy = Math.cos(cam.ry), sy = Math.sin(cam.ry); [X, Z] = [X * cy + Z * sy, -X * sy + Z * cy];
  const cx = Math.cos(cam.rx), sx = Math.sin(cam.rx); [Y, Z] = [Y * cx - Z * sx, Y * sx + Z * cx];
  const k = cam.f / (cam.f + Z); return [cam.ax + X * k, cam.ay + Y * k];
}
const S = (cam, X, Y) => { const p = w2s(cam, X, Y); return tiltPt(cam, p[0], p[1]); };

// malla de perspectiva: la capa de pantalla (G.comp) deformada por tiltPt, en triángulos afines
const GX = 16, GY = 9;
function warp(ctx, layer, cam, a = 1) {
  if (Math.abs(cam.rx) + Math.abs(cam.ry) < 0.0015) { ctx.save(); ctx.globalAlpha = a; ctx.drawImage(layer, 0, 0); ctx.restore(); return; }
  const P = []; for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) P.push(tiltPt(cam, (i / GX) * W, (j / GY) * H));
  ctx.save(); ctx.globalAlpha = a;
  for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
    const u0 = (i / GX) * W, v0 = (j / GY) * H, u1 = ((i + 1) / GX) * W, v1 = ((j + 1) / GY) * H;
    const p00 = P[j * (GX + 1) + i], p10 = P[j * (GX + 1) + i + 1], p01 = P[(j + 1) * (GX + 1) + i], p11 = P[(j + 1) * (GX + 1) + i + 1];
    tri(ctx, layer, [u0, v0, u1, v0, u0, v1], [p00, p10, p01], u0, v0, u1, v1);
    tri(ctx, layer, [u1, v0, u1, v1, u0, v1], [p10, p11, p01], u0, v0, u1, v1);
  }
  ctx.restore();
}
function tri(ctx, layer, s, d, u0, v0, u1, v1) {
  const [x0, y0, x1, y1, x2, y2] = s, X0 = d[0][0], Y0 = d[0][1], X1 = d[1][0], Y1 = d[1][1], X2 = d[2][0], Y2 = d[2][1];
  const den = x0 * (y1 - y2) + x1 * (y2 - y0) + x2 * (y0 - y1); if (Math.abs(den) < 1e-9) return;
  const a = (X0 * (y1 - y2) + X1 * (y2 - y0) + X2 * (y0 - y1)) / den, c = (X0 * (x2 - x1) + X1 * (x0 - x2) + X2 * (x1 - x0)) / den;
  const e = (X0 * (x1 * y2 - x2 * y1) + X1 * (x2 * y0 - x0 * y2) + X2 * (x0 * y1 - x1 * y0)) / den;
  const b = (Y0 * (y1 - y2) + Y1 * (y2 - y0) + Y2 * (y0 - y1)) / den, dd = (Y0 * (x2 - x1) + Y1 * (x0 - x2) + Y2 * (x1 - x0)) / den;
  const f = (Y0 * (x1 * y2 - x2 * y1) + Y1 * (x2 * y0 - x0 * y2) + Y2 * (x0 * y1 - x1 * y0)) / den;
  const mx = (X0 + X1 + X2) / 3, my = (Y0 + Y1 + Y2) / 3, grow = (X, Y) => { const dx = X - mx, dy = Y - my, l = Math.hypot(dx, dy) || 1; return [X + (dx / l) * 0.7, Y + (dy / l) * 0.7]; };
  const q0 = grow(X0, Y0), q1 = grow(X1, Y1), q2 = grow(X2, Y2);
  ctx.save(); ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.closePath(); ctx.clip();
  ctx.transform(a, b, c, dd, e, f);
  const pad = 3, sx = Math.max(0, u0 - pad), sy = Math.max(0, v0 - pad), sw = Math.min(W, u1 + pad) - sx, sh = Math.min(H, v1 + pad) - sy;
  ctx.drawImage(layer, sx, sy, sw, sh, sx, sy, sw, sh);
  ctx.restore();
}

// ════════════════════════ el mundo de la UI (coordenadas de interfaz) ════════════════════════════════
const PROMPT = CFG.copy.prompt;
// tecleo con ritmo humano: cada letra tiene su retardo (sembrado), con pausas tras comas y al empezar palabras largas
const TYPE = (() => { const ts = [0]; let acc = 0; for (let i = 0; i < PROMPT.length; i++) { const ch = PROMPT[i]; let d = 0.03 + hash(i, 9) * 0.036; if (ch === " ") d += 0.018; if (i > 0 && /[,.]/.test(PROMPT[i - 1])) d += 0.22; if (i === 16 || i === 47) d += 0.16; acc += d; ts.push(acc); } return ts.map((v) => v / acc); })();
function typedN(t, a, b) { const k = seg(t, a, b); let n = 0; while (n < PROMPT.length && TYPE[n + 1] <= k) n++; return n; }

const CF = CFG.t.fix;
const T1 = { att: CF.att, type: CF.type, set: CF.set, auto: CF.auto, close: CF.close, send: CF.send };
const COMP = { x: -380, y: -140, w: 760 };
function compH(t) { const att = E.soft(seg(t, T1.att, T1.att + 0.3)); return 150 + 62 * att + (typedN(t, T1.type[0], T1.type[1]) > 56 ? 28 : 0); }
const POP = { x: -156, w: 330, h: 268 }; POP.y = COMP.y + 240 - 30 - 25 - POP.h;

function drawRail(ctx, x, y, h) {
  ctx.fillStyle = C.panel; ctx.fillRect(x, y, 60, h); ctx.fillStyle = C.line; ctx.fillRect(x + 59, y, 1, h);
  logo(ctx, x + 13, y + 14, 34);
  ["panel", "plus", "history", "folder"].forEach((n, i) => icon(ctx, n, x + 20, y + 74 + i * 46, 20, C.muted, 1.8));
  icon(ctx, "gear", x + 20, y + h - 98, 20, C.muted, 1.8);
  box(ctx, x + 13, y + h - 52, 34, 34, 8, C.strong); T(ctx, "JC", x + 30, y + h - 29.5, { w: 600, size: 12, c: C.body, align: "center" });
}
function homeWindow(ctx, t) {
  const X = -500, Y = -440, Wd = 1260, Hd = 1010;
  ctx.save(); ctx.shadowColor = C.shadow; ctx.shadowBlur = 60; ctx.shadowOffsetY = 20; box(ctx, X, Y, Wd, Hd, 22, C.bg); ctx.restore();
  ctx.save(); rr(ctx, X, Y, Wd, Hd, 22); ctx.clip(); ctx.fillStyle = C.bg; ctx.fillRect(X, Y, Wd, Hd); drawRail(ctx, X, Y, Hd); ctx.restore();
  box(ctx, X + 0.5, Y + 0.5, Wd - 1, Hd - 1, 22, null, LIGHT ? "rgba(0,0,0,.08)" : "rgba(255,255,255,.09)", 1.2);
  logo(ctx, -22, -300, 44);
  T(ctx, CFG.copy.greeting, 0, -202, { f: SERIF, size: 36, c: C.ink, align: "center", ls: -0.4 });
  // compositor
  const h = compH(t), x = COMP.x, y = COMP.y, w = COMP.w;
  const att = E.soft(seg(t, T1.att, T1.att + 0.32)), n = typedN(t, T1.type[0], T1.type[1]), sent = t >= T1.send + 0.05;
  const focus = seg(t, 1.0, 1.3);
  ctx.save(); ctx.globalAlpha *= focus; box(ctx, x - 3, y - 3, w + 6, h + 6, 15, null, rgba(C.brand, 0.22), 4); ctx.restore();
  box(ctx, x, y, w, h, 12, C.card, mix(C.line, C.brand, focus * 0.8), 1.2);
  let ty = y + 36;
  if (att > 0) { const s = 0.98 + 0.02 * att; ctx.save(); ctx.globalAlpha *= att; ctx.translate(x + 14 + 115, y + 14 + 25 + (1 - att) * 6); ctx.scale(s, s); ctx.translate(-(x + 14 + 115), -(y + 14 + 25));
    box(ctx, x + 14, y + 14, 230, 50, 8, C.sunken, C.line); box(ctx, x + 22, y + 22, 34, 34, 6, C.strong); icon(ctx, "video", x + 29, y + 29, 20, C.body, 1.8);
    T(ctx, "referencia.mp4", x + 66, y + 35, { w: 500, size: 14.5, c: C.ink }); T(ctx, "Video · 2:14 · 38 MB", x + 66, y + 53, { size: 12.5, c: C.body }); ctx.restore(); ty += 62 * att; }
  const tO = { size: 19, c: C.ink, ls: -0.1 }, caretOn = !sent && (n > 0 && n < PROMPT.length ? true : Math.floor(t * 2) % 2 === 0);
  if (n > 0 && !sent) {
    const lines = wrap(ctx, PROMPT, w - 40, tO); let left = n, cy = ty, lx = x + 20, ly = ty;
    for (const l of lines) { if (left <= 0) break; const p = l.slice(0, left); T(ctx, p, x + 20, cy, tO); lx = x + 20 + tw(ctx, p, tO); ly = cy; left -= l.length + 1; cy += 28; }
    if (caretOn) { ctx.fillStyle = C.brand; ctx.fillRect(lx + 2, ly - 17, 2, 22); }
  } else { T(ctx, sent ? "Escríbele al Autor…" : "Describe el video: para quién es, qué deben aprender y cuánto dura.", x + 20, ty, { size: 19, c: C.placeholder }); if (caretOn && t > 1.1) { ctx.fillStyle = C.brand; ctx.fillRect(x + 19, ty - 17, 2, 22); } }
  const by = y + h - 30, row = { size: 15, c: C.body };
  icon(ctx, "paperclip", x + 18, by - 9, 17, C.body, 1.9); T(ctx, "Adjuntar", x + 41, by + 5, row);
  T(ctx, "Opus 5.5", x + 132, by + 5, row); icon(ctx, "chevron", x + 199, by - 4, 13, C.body, 2);
  const auto = t >= T1.auto + 0.12, sx = x + 232;
  const hov = Math.max(seg(t, T1.set - 0.3, T1.set - 0.12) * (1 - seg(t, T1.close, T1.close + 0.2)), 0);
  if (hov > 0) { ctx.save(); ctx.globalAlpha *= hov; box(ctx, sx - 8, by - 16, auto ? 246 : 222, 32, 8, C.strong); ctx.restore(); }
  icon(ctx, "sliders", sx, by - 7.5, 15, C.body, 2); T(ctx, `Kore · 16:9 · ${auto ? "Automático" : "Manual"}`, sx + 23, by + 5, { ...row, c: auto ? C.ink : C.body });
  // enviar: deshabilitado → lima cuando hay texto → presionado
  const can = n >= PROMPT.length && !sent ? 1 : 0, p = Math.min(seg(t, T1.send - 0.08, T1.send), 1 - seg(t, T1.send + 0.04, T1.send + 0.16));
  aura(ctx, x + w - 33, by, 34, 34, t, AURA.send);
  if (t < T1.send + 0.05) { ctx.save(); ctx.translate(x + w - 33, by); ctx.scale(press(t, T1.send), press(t, T1.send)); box(ctx, -17, -17, 34, 34, 8, can ? (seg(t, T1.send - 0.5, T1.send - 0.3) > 0 ? C.primaryHover : C.primary) : C.strong); icon(ctx, "arrowUp", -9, -9, 18, can ? C.onPrimary : C.placeholder, 2.2); ctx.restore(); }
  else { box(ctx, x + w - 50, by - 17, 34, 34, 8, C.strong); }
  btnFx(ctx, x + w - 50, by - 17, 34, 34, 8, t, AURA.send);
  // sugerencias y recientes
  const sug = ["Curso de onboarding", "Pitch de ventas", "Explicar un proceso", "Comunicado interno"], sw = sug.map((s) => tw(ctx, s, { size: 14.5 }) + 30);
  let gx = -(sw.reduce((a, b) => a + b) + 30) / 2; sug.forEach((s, i) => { box(ctx, gx, y + h + 18, sw[i], 34, 17, C.card, C.line); T(ctx, s, gx + 15, y + h + 40, { size: 14.5, c: C.body }); gx += sw[i] + 10; });
  T(ctx, "Recientes", x, y + h + 112, { w: 600, size: 14, c: C.muted });
  [["Onboarding de seguridad", "Escenas", "hace 2 h"], ["Pitch del asistente de atención", "Render listo", "ayer"]].forEach((r, i) => { const ry = y + h + 130 + i * 58; box(ctx, x, ry, w, 50, 10, C.card, C.line); T(ctx, r[0], x + 18, ry + 31, { w: 500, size: 15, c: C.ink }); T(ctx, r[1], x + w - 150, ry + 31, { size: 13.5, c: C.muted, align: "right" }); T(ctx, r[2], x + w - 18, ry + 31, { f: MONO, size: 12.5, c: C.muted, align: "right" }); });
  popover(ctx, t);
}
// Popover «Ajustes del video»: se abre hacia arriba desde el botón (fundido, 8 px y escala .96 → 1); Autonomía es un
// control segmentado cuyo indicador se desliza a Automático.
function popover(ctx, t) {
  const k = Math.min(seg(t, T1.set, T1.set + 0.24), 1 - seg(t, T1.close, T1.close + 0.18)); if (k <= 0.003) return;
  const e = E.soft(k), { x, y, w, h } = POP;
  ctx.save(); ctx.globalAlpha *= Math.min(1, k * 1.7); ctx.translate(x, y + h); ctx.scale(0.96 + 0.04 * e, 0.96 + 0.04 * e); ctx.translate(-x, -(y + h) + (1 - e) * 8);
  ctx.save(); ctx.shadowColor = C.shadow; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16; box(ctx, x, y, w, h, 12, C.popover); ctx.restore(); box(ctx, x, y, w, h, 12, null, C.lineStrong);
  T(ctx, "Ajustes del video", x + 18, y + 34, { w: 600, size: 14.5, c: C.ink });
  const field = (label, val, fy, ic) => { T(ctx, label, x + 18, y + fy, { w: 500, size: 12.5, c: C.muted }); box(ctx, x + 18, y + fy + 9, w - 36, 38, 8, C.card, C.line, 1.2);
    let vx = x + 32; if (ic) { icon(ctx, ic, x + 30, y + fy + 21, 14, C.body, 2); vx = x + 52; } T(ctx, val, vx, y + fy + 33.5, { size: 14.5, c: C.ink }); icon(ctx, "chevron", x + w - 46, y + fy + 21, 14, C.muted, 2); };
  field("Voz y tono", "Kore · Enérgico", 64, "wave"); field("Formato", "16:9 · Horizontal", 126, null);
  // Autonomía: segmentado
  const fy = y + 188; T(ctx, "Autonomía", x + 18, fy, { w: 500, size: 12.5, c: C.muted });
  const sx = x + 18, sw = w - 36, half = sw / 2, sk = E.soft(seg(t, T1.auto, T1.auto + 0.26));
  box(ctx, sx, fy + 9, sw, 40, 11, C.strong);
  const thx = sx + 3 + sk * half; box(ctx, thx, fy + 12, half - 6, 34, 9, mix(C.raised, C.brandSoft, sk), sk > 0.5 ? rgba(C.brand, 0.5 * sk) : C.lineStrong, 1);
  T(ctx, "Manual", sx + half / 2, fy + 34, { w: 500, size: 14, c: mix(C.ink, C.muted, sk), align: "center" });
  icon(ctx, "zap", sx + half + 30, fy + 22, 13, sk > 0.5 ? C.brand2 : C.muted, 2); T(ctx, "Automático", sx + half + half / 2 + 10, fy + 34, { w: 500, size: 14, c: mix(C.muted, C.brand2, sk), align: "center" });
  T(ctx, sk > 0.5 ? "Solo te pide aprobar el plan y la entrega." : "El Autor te consulta en cada paso.", x + 18, fy + 70, { size: 12.5, c: C.muted });
  ctx.restore();
}

// ── tarjeta del Autor: pasos, costo y filmstrip ────────────────────────────────────────────────────
const SC = { x: 1200, y: -300, w: 820, h: 600 };
const T2 = { bubble: CF.morph[1] - 0.35, author: CF.morph[1] - 0.05, steps: CF.steps, dur: CF.stepDur, stills: CF.stills, flight: CF.flight };
const STEPS = CFG.copy.steps; const STEPS_V3 = [["Analicé tu video de referencia", "14.2s", 0.06], ["Escribí la Ficha de estilo", "9.8s", 0.04], ["Leí sobre agentes de atención al cliente", "11.3s", 0.05], ["Escribí el guion de 5 escenas", "7.6s", 0.03], ["Rendericé 5 stills", "21.7s", 0.13]];
const stillSlot = (i) => [SC.x + 36 + i * 152, SC.y + 436, 140, 78.75];
const planSlot = (i) => [PC.x + 66 + i * 108, PC.y + 128, 100, 56.25];
function costAt(t) { let c = 0; STEPS.forEach((s, i) => { c += s[2] * E.soft(seg(t, T2.steps[i] + T2.dur, T2.steps[i] + T2.dur + 0.5)); }); return c; }
function stepsCard(ctx, t, a = 1) {
  if (a <= 0.003) return;
  const { x, y, w, h } = SC; ctx.save(); ctx.globalAlpha *= a;
  ctx.save(); ctx.shadowColor = C.shadow; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24; box(ctx, x, y, w, h, 16, C.card); ctx.restore(); box(ctx, x, y, w, h, 16, null, C.line, 1.2);
  const ck = seg(t, CF.fill[1], CF.fill[1] + 0.25); ctx.globalAlpha *= ck;
  logo(ctx, x + 22, y + 16, 28); T(ctx, CFG.copy.project, x + 62, y + 38, { f: SERIF, size: 20, c: C.ink, ls: -0.2 });
  const stage = t < T2.steps[4] ? ["Guion", C.stageScript] : ["Escenas", C.stageScenes], pw = tw(ctx, stage[0], { size: 13 }) + 34, px = x + 62 + tw(ctx, "Agente de atención al cliente", { f: SERIF, size: 20, ls: -0.2 }) + 14;
  box(ctx, px, y + 18, pw, 26, 13, C.card, C.line); ctx.fillStyle = stage[1]; ctx.beginPath(); ctx.arc(px + 14, y + 31, 3.5, 0, TAU); ctx.fill(); T(ctx, stage[0], px + 24, y + 35.5, { size: 13, c: C.body });
  { const gl = STEPS.reduce((m, s, i) => Math.max(m, pulse(t, T2.steps[i] + T2.dur, T2.steps[i] + T2.dur + 0.7, 0.2)), 0); if (gl > 0) { ctx.save(); ctx.globalAlpha *= gl * 0.9; box(ctx, x + w - 120, y + 12, 104, 36, 18, C.brandSoft, rgba(C.brand, 0.45), 1); ctx.restore(); } }
  icon(ctx, "coin", x + w - 110, y + 21, 17, C.body, 1.8); T(ctx, `$${costAt(t).toFixed(2)}`, x + w - 24, y + 36, { f: MONO, w: 500, size: 16, c: C.ink, align: "right", ls: -0.8 });
  ctx.fillStyle = C.line; ctx.fillRect(x, y + 60, w, 1);
  // burbuja del usuario (el texto que se escribió en el compositor)
  { const k = E.soft(seg(t, T2.bubble, T2.bubble + 0.3)); ctx.save(); ctx.globalAlpha *= k; ctx.translate(0, (1 - k) * 6);
    const bw = 470, bx = x + w - 24 - bw, by = y + 80; box(ctx, bx, by, bw, 96, 12, C.raised, C.line);
    box(ctx, bx + 12, by + 12, 170, 30, 7, C.sunken, C.line); icon(ctx, "video", bx + 20, by + 19, 16, C.body, 1.8); T(ctx, "referencia.mp4", bx + 42, by + 32, { w: 500, size: 13, c: C.ink });
    wrap(ctx, PROMPT, bw - 28, { size: 14.5 }).forEach((l, j) => T(ctx, l, bx + 14, by + 64 + j * 21, { size: 14.5, c: C.ink })); ctx.restore(); }
  // el Autor
  const ay = y + 212, ka = E.soft(seg(t, T2.author, T2.author + 0.3));
  if (ka > 0) {
    ctx.save(); ctx.globalAlpha *= ka;
    const done = STEPS.filter((s, i) => t >= T2.steps[i] + T2.dur).length, all = done === STEPS.length;
    logo(ctx, x + 24, ay - 16, 24, { dot: all ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(t * 2.4)) });
    if (all) iconMorph(ctx, "gear", "circleCheck", x + 58, ay - 14, 20, C.success, 2, seg(t, T2.steps[4] + T2.dur, T2.steps[4] + T2.dur + 0.45)); else gearSpin(ctx, x + 58, ay - 14, 20, C.brand, t);
    T(ctx, all ? "5 pasos completados" : `Trabajando · paso ${Math.min(done + 1, 5)} de 5`, x + 86, ay + 2, { size: 15, c: C.muted });
    STEPS.forEach((s, i) => {
      const t0 = T2.steps[i], k = E.enter(seg(t, t0, t0 + 0.5)); if (t < t0) return;
      const ok = t >= t0 + T2.dur, ry = ay + 40 + i * 36;
      ctx.save(); ctx.globalAlpha *= clamp(seg(t, t0, t0 + 0.3)); ctx.translate(0, (1 - k) * 10);
      ctx.fillStyle = C.line; ctx.fillRect(x + 75, ry - 26, 1.2, 36);
      if (ok) { const kk = E.spring(seg(t, t0 + T2.dur, t0 + T2.dur + 0.3)); ctx.save(); ctx.translate(x + 96, ry - 6); ctx.scale(kk, kk); iconTrim(ctx, "check", -9, -9, 18, C.success, 2.6, E.out(seg(t, t0 + T2.dur, t0 + T2.dur + 0.3))); ctx.restore(); }
      else { gearSpin(ctx, x + 87, ry - 15, 18, C.brand, t); const pu = seg(t, t0, t0 + 0.45); if (pu < 1) { ctx.save(); ctx.strokeStyle = rgba(C.brand, 0.6 * (1 - pu)); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x + 96, ry - 6, 8 + pu * 18, 0, TAU); ctx.stroke(); ctx.restore(); } }
      const nO = { size: 17, c: ok ? C.body : C.ink }; T(ctx, s[0], x + 116, ry, nO);
      if (!ok) { const nw = tw(ctx, s[0], nO), sh = ((t - t0) / 1.6) % 1, gx = x + 116 + (sh * 1.6 - 0.3) * nw; ctx.save(); ctx.beginPath(); ctx.rect(gx, ry - 18, nw * 0.3, 24); ctx.clip();
        const g = ctx.createLinearGradient(gx, 0, gx + nw * 0.3, 0); const hi = LIGHT ? "255,255,255" : "255,255,255"; g.addColorStop(0, `rgba(${hi},0)`); g.addColorStop(0.5, `rgba(${hi},${LIGHT ? 0.9 : 0.75})`); g.addColorStop(1, `rgba(${hi},0)`);
        ctx.font = font(nO); ctx.fillStyle = g; ctx.fillText(s[0], x + 116, ry); ctx.restore(); }
      else T(ctx, `${s[1]} · $${s[2].toFixed(2)}`, x + 128 + tw(ctx, s[0], nO), ry, { f: MONO, size: 14, c: C.muted, ls: -0.5, a: E.soft(seg(t, t0 + T2.dur, t0 + T2.dur + 0.3)) });
      ctx.restore();
    });
    ctx.restore();
  }
  // filmstrip: esqueletos que respiran → stills que entran con escala .98 → 1, escalonados
  const fk = seg(t, T2.steps[4], T2.steps[4] + 0.3);
  if (fk > 0) {
    iconMorph(ctx, "file", "video", x + 36, y + 408, 20, C.body, 1.8, seg(t, T2.stills - 0.35, T2.stills + 0.35)); T(ctx, "Escenas", x + 64, y + 424, { w: 500, size: 14, c: C.body, a: fk }); T(ctx, String([0, 1, 2, 3, 4].filter((i) => t >= T2.stills + i * (4 / FPS)).length), x + 126, y + 424, { f: MONO, size: 12.5, c: C.muted, a: fk });
    for (let i = 0; i < 5; i++) {
      const [sx, sy, sw, sh] = stillSlot(i), k = E.soft(seg(t, T2.stills + i * 0.12, T2.stills + i * 0.12 + 0.3));
      if (k < 1) { ctx.save(); ctx.globalAlpha *= fk * (1 - k) * (0.55 + 0.25 * Math.sin(t * 5 + i)); box(ctx, sx, sy, sw, sh, 6, C.strong); ctx.restore(); }
      const flying = t > T2.flight[0] + i * 0.05;
      if (k > 0 && !flying) { const s = 0.98 + 0.02 * k; ctx.save(); ctx.translate(sx + sw / 2, sy + sh / 2); ctx.scale(s, s); still(ctx, SCENE_IMGS[i], -sw / 2, -sh / 2, sw, sh, 6, k); ctx.restore(); }
      if (k > 0) { T(ctx, `E0${i + 1}`, sx + 1, sy + sh + 20, { f: MONO, w: 500, size: 12.5, c: C.ink, a: k }); T(ctx, SCENE_DUR[i], sx + sw - 1, sy + sh + 20, { f: MONO, size: 12.5, c: C.muted, align: "right", a: k }); }
    }
  }
  ctx.restore();
}

// ── Tarjeta del plan (Modo automático) ─────────────────────────────────────────────────────────────
const PC = { x: 1290, y: 520, w: 640, h: 372 };
const T3 = { card: CF.card, cost: CF.cost, approve: CF.approve, loaded: CF.loaded, prod: CFG.t.payoff.prod[0], grow: CFG.t.payoff.grow };
function planCard(ctx, t, a = 1) {
  const k = E.enter(seg(t, T3.card, CF.cardLand)); if (t < T3.card || a <= 0.003) return;
  const { x, y, w, h } = PC, resolved = t >= T3.loaded, loading = t >= T3.approve + 0.05 && !resolved;
  ctx.save(); ctx.globalAlpha *= clamp(seg(t, T3.card, T3.card + 0.25)) * a; ctx.translate(0, (1 - k) * 60);
  ctx.save(); ctx.shadowColor = C.shadow; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24; box(ctx, x, y, w, h, 14, C.card); ctx.restore();
  const bc = resolved ? rgba(C.success, 0.6) : rgba(C.brand, 0.6); { const fg = pulse(t, CF.cardLand, CFG.t.payoff.deck, 0.4); if (fg > 0) { ctx.save(); ctx.shadowColor = rgba(C.brand, 0.45 * fg); ctx.shadowBlur = 26; box(ctx, x, y, w, h, 14, null, rgba(C.brand, 0.5 * fg), 2); ctx.restore(); } } box(ctx, x, y, w, h, 14, null, bc, 1.4);
  box(ctx, x + 18, y + 20, 34, 34, 8, C.sunken, C.line); icon(ctx, "clipboard", x + 26, y + 28, 18, C.body, 1.8);
  T(ctx, CFG.copy.planTitle, x + 66, y + 47, { f: SERIF, size: 26, c: C.ink, ls: -0.25 });
  const cost = CFG.numbers.planCost * E.out(seg(t, T3.cost[0], T3.cost[1]));
  T(ctx, `$${cost.toFixed(2)}`, x + w - 20, y + 43, { f: MONO, w: 500, size: 19, c: C.ink, align: "right", ls: -1 }); T(ctx, "estimado", x + w - 20, y + 64, { size: 13, c: C.muted, align: "right" });
  T(ctx, CFG.copy.planLine1, x + 66, y + 88, { size: 15, c: C.body });
  T(ctx, CFG.copy.planLine2, x + 66, y + 112, { size: 15, c: C.body });
  for (let i = 0; i < 5; i++) { if (t < T2.flight[0] + i * 0.05 + 0.95 + 0.05 && t < T2.flight[1] + 0.3) continue; const [sx, sy, sw, sh] = planSlot(i); if (!(t >= T3.grow[0] && i === 0)) still(ctx, SCENE_IMGS[i], sx, sy, sw, sh, 5); }
  [["sparkles", "Estilo", "Ficha de estilo de tu referencia"], ["music", "Música", "Electrónica suave · con ducking"], ["wave", "Voz", "Kore · Enérgico · subtítulos"]].forEach((r, i) => { const ry = y + 222 + i * 27; T(ctx, r[1], x + 66, ry, { size: 14, c: C.muted }); icon(ctx, r[0], x + 140, ry - 12, 14, C.body, 1.8); T(ctx, r[2], x + 162, ry, { size: 14.5, c: C.ink }); });
  const by = y + h - 52;
  aura(ctx, x + 66 + 48, by + 18, 96, 36, t, AURA.approve);
  if (!resolved) {
    const hov = seg(t, T3.approve - 0.4, T3.approve - 0.2), p = Math.min(seg(t, T3.approve - 0.08, T3.approve), 1 - seg(t, T3.approve + 0.04, T3.approve + 0.14));
    const bw = loading ? lerp(96, 132, E.soft(seg(t, T3.approve + 0.05, T3.approve + 0.25))) : 96;
    ctx.save(); ctx.translate(x + 66 + bw / 2, by + 18); ctx.scale(press(t, T3.approve), press(t, T3.approve));
    box(ctx, -bw / 2, -18, bw, 36, 8, loading ? C.primary : mix(C.primary, C.primaryHover, hov));
    if (loading) { spinner(ctx, -bw / 2 + 20, 0, 6.5, t, C.onPrimary); T(ctx, "Aprobando…", -bw / 2 + 34, 5.5, { w: 500, size: 14.5, c: C.onPrimary }); }
    else T(ctx, "Aprobar", 0, 5.5, { w: 500, size: 15, c: C.onPrimary, align: "center" });
    ctx.restore();
    btnFx(ctx, x + 66, by, bw, 36, 8, t, AURA.approve, true);
    T(ctx, "Pedir cambios", x + 66 + bw + 22, by + 24, { w: 500, size: 15, c: C.body, a: loading ? 0.45 : 1 });
  } else {
    const kk = E.spring(seg(t, T3.loaded, T3.loaded + 0.35));
    ctx.save(); ctx.translate(x + 66 + 14, by + 18); ctx.scale(kk, kk); logo(ctx, -14, -14, 28); ctx.restore();
    icon(ctx, "check", x + 66 + 40, by + 9, 17, C.success, 2.4, kk);
    T(ctx, CFG.copy.approved, x + 66 + 66, by + 24, { w: 500, size: 15, c: C.ink, a: seg(t, T3.loaded + 0.1, T3.loaded + 0.4) });
  }
  ctx.restore();
  const pk = E.soft(seg(t, T3.prod, T3.prod + 0.3)) * a;
  if (pk > 0) { ctx.save(); ctx.globalAlpha *= pk; const py = y + h + 42;
    spinner(ctx, x + 12, py - 5, 7, t, C.brand); T(ctx, t >= CFG.t.payoff.prod[1] ? CFG.copy.rendered : "Produciendo voz, música y render final", x + 32, py, { size: 16, c: C.ink });
    const prog = E.inOut(seg(t, CFG.t.payoff.prod[0], CFG.t.payoff.prod[1])); box(ctx, x + 32, py + 16, w - 120, 4, 2, C.strong); box(ctx, x + 32, py + 16, (w - 120) * prog, 4, 2, C.brand);
    T(ctx, `${Math.round(prog * 100)}%`, x + w - 20, py + 21, { f: MONO, size: 13, c: C.muted, align: "right" }); ctx.restore(); }
}

// match cut 1: el botón Enviar se expande y se vuelve la tarjeta del Autor
function sendMorph(ctx, t) {
  const k = seg(t, CF.morph[0], CF.morph[1]); if (k <= 0 || k >= 1) return;
  const e = E.cam(k), [bx, by] = [COMP.x + COMP.w - 50, COMP.y + 240 - 47];
  const x = lerp(bx, SC.x, e), y = lerp(by, SC.y, e), w = lerp(34, SC.w, e), h = lerp(34, SC.h, e);
  ctx.save(); ctx.globalAlpha *= 1 - seg(k, 0.82, 1);
  ctx.save(); ctx.globalAlpha *= 1 - seg(k, 0.4, 0.75); box(ctx, x, y, w, h, lerp(8, 16, e), mix(C.primary, C.card, E.out(seg(k, 0.1, 0.6)))); ctx.restore();
  box(ctx, x, y, w, h, lerp(8, 16, e), null, rgba(C.brand, 0.6 * (1 - seg(k, 0.6, 1))), 1.5);
  if (k < 0.25) icon(ctx, "arrowUp", x + w / 2 - 9, y + h / 2 - 9, 18, C.onPrimary, 2.2, 1 - k * 4);
  ctx.restore();
}

function sendMorph(ctx, t) {
  const k = seg(t, CF.morph[0], CF.morph[1]); if (k <= 0 || k >= 1) return;
  const e = E.cam(k), [bx, by] = [COMP.x + COMP.w - 50, COMP.y + 240 - 47];
  const x = lerp(bx, SC.x, e), y = lerp(by, SC.y, e), w = lerp(34, SC.w, e), h = lerp(34, SC.h, e);
  ctx.save(); ctx.globalAlpha *= 1 - seg(k, 0.82, 1);
  ctx.save(); ctx.globalAlpha *= 1 - seg(k, 0.4, 0.75); box(ctx, x, y, w, h, lerp(8, 16, e), mix(C.primary, C.card, E.out(seg(k, 0.1, 0.6)))); ctx.restore();
  box(ctx, x, y, w, h, lerp(8, 16, e), null, rgba(C.brand, 0.6 * (1 - seg(k, 0.6, 1))), 1.5);
  if (k < 0.25) icon(ctx, "arrowUp", x + w / 2 - 9, y + h / 2 - 9, 18, C.onPrimary, 2.2, 1 - k * 4);
  ctx.restore();
}

function stillFlight(ctx, t, cam) {
  for (let i = 0; i < 5; i++) {
    const a = T2.flight[0] + i * 0.05, k = seg(t, a, a + 0.95); if (k <= 0 || k >= 1) continue;
    const e = E.cam(k), s0 = stillSlot(i), s1 = planSlot(i);
    const p0 = w2s(cam, s0[0], s0[1]), p1 = w2s(cam, s1[0], s1[1]);
    const x = lerp(s0[0], s1[0], e), y = lerp(s0[1], s1[1], e) - Math.sin(e * PI) * 40, w = lerp(s0[2], s1[2], e), h = lerp(s0[3], s1[3], e);
    const q = w2s(cam, x, y); ctx.save(); ctx.shadowColor = C.shadow; ctx.shadowBlur = 30 * Math.sin(e * PI); ctx.shadowOffsetY = 14 * Math.sin(e * PI); box(ctx, q[0], q[1], w * cam.z, h * cam.z, 6, "#888"); ctx.restore();
    still(ctx, SCENE_IMGS[i], q[0], q[1], w * cam.z, h * cam.z, 6);
  }
}

const CHIP_SPR = {}, CHIP_RES = 1.25;
function chipSprite(ic, label, lvl) {
  const key = label + "|" + lvl; if (CHIP_SPR[key]) return CHIP_SPR[key];
  const o = { w: 500, size: 22 }, m = createCanvas(4, 4).getContext("2d"), w = tw(m, label, o) + 80, h = 58, pad = 24;
  const cv = createCanvas(Math.ceil((w + pad * 2) * CHIP_RES), Math.ceil((h + pad * 2) * CHIP_RES)), c = cv.getContext("2d");
  if (lvl === 0) { c.scale(CHIP_RES, CHIP_RES); c.translate(pad, pad); box(c, 0, 0, w, h, 14, C.chipBg, C.chipLine, 1.2); box(c, 10, 10, 38, 38, 9, C.strong); icon(c, ic, 19, 19, 20, C.ink, 1.9); T(c, label, 60, h / 2 + 8, { ...o, c: C.ink }); }
  else { const base = chipSprite(ic, label, 0); c.filter = `blur(${(lvl * 0.4 * CHIP_RES).toFixed(2)}px)`; c.drawImage(base.cv, 0, 0); }
  return (CHIP_SPR[key] = { cv, w: w + pad * 2, h: h + pad * 2 });
}
function chip(ctx, x, y, ic, label, s, a, blur) { if (a <= 0.003) return; const spr = chipSprite(ic, label, Math.round(blur / 0.4)); ctx.save(); ctx.globalAlpha *= a; ctx.drawImage(spr.cv, x - (spr.w / 2) * s, y - (spr.h / 2) * s, spr.w * s, spr.h * s); ctx.restore(); }

// ════════════════════════════════════════ v5: oficio de After Effects ═══════════════════════════════
const CH = CFG.t.hook, CP = CFG.t.problem, CY = CFG.t.payoff, CL = CFG.t.logo, MO = CFG.motion, TX = CFG.copy;
// un solo gráfico de velocidad: entradas con overshoot (launch-motion), traslados ease-in-out, salidas ease-in
E.enter = bezier(...MO.overshoot);
E.antic = (k) => (k <= 0 ? 0 : k < 0.14 ? -0.05 * Math.sin((k / 0.14) * PI) : E.enter((k - 0.14) / 0.86)); // anticipación + overshoot
const enterK = (t, t0, d = MO.enter) => E.enter(seg(t, t0, t0 + d));
const anticK = (t, t0, d = MO.enter * 1.2) => E.antic(seg(t, t0, t0 + d));
const fadeIn = (t, t0, d = MO.enter) => clamp(seg(t, t0, t0 + d * 0.6));
const exitK = (t, t1, d = MO.enter * MO.exitRatio) => E.in(seg(t, t1, t1 + d));
const CLICK = MO.clickFrames / FPS;
const pulse = (t, a, b, f = 0.3) => clamp(Math.min((t - a) / f, (b - t) / f));
const press = (t, tc) => 1 - 0.04 * Math.sin(PI * clamp((t - (tc - CLICK / 2)) / CLICK));
const count = (t, a, b, from, to) => lerp(from, to, E.out(seg(t, a, b)));

// ── íconos lucide animados (Path2D): trim paths, morph y micro-animaciones ─────────────────────────
ICON.file = ["M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z", "M14 2v4a2 2 0 0 0 2 2h4", "M10 9H8", "M16 13H8", "M16 17H8"];
ICON.play = ["M6 3l14 9-14 9V3z"];
ICON.rec = ["M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18"];
// trazo que se dibuja (dashoffset): k 0..1
function iconTrim(ctx, name, x, y, s, color, lw, k, a = 1) {
  if (k <= 0 || a <= 0.003) return;
  if (!P2D[name]) P2D[name] = ICON[name].map((d) => new Path2D(d));
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(s / 24, s / 24); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.lineJoin = "round";
  const L = 80; ctx.setLineDash([L * clamp(k), L * 2]); for (const p of P2D[name]) ctx.stroke(p); ctx.restore();
}
// morph AE: el primero se recoge (trim inverso, escala .7) mientras el segundo se dibuja con overshoot
function iconMorph(ctx, a, b, x, y, s, color, lw, k) {
  const ka = 1 - clamp(k / 0.55), kb = clamp((k - 0.35) / 0.65);
  if (ka > 0) { ctx.save(); ctx.translate(x + s / 2, y + s / 2); const sc = 0.7 + 0.3 * ka; ctx.scale(sc, sc); iconTrim(ctx, a, -s / 2, -s / 2, s, color, lw, ka, ka); ctx.restore(); }
  if (kb > 0) { ctx.save(); ctx.translate(x + s / 2, y + s / 2); const sc = E.enter(kb); ctx.scale(0.6 + 0.4 * sc, 0.6 + 0.4 * sc); iconTrim(ctx, b, -s / 2, -s / 2, s, color, lw, E.out(kb)); ctx.restore(); }
}
function gearSpin(ctx, x, y, s, color, t, a = 1) { ctx.save(); ctx.globalAlpha *= a; ctx.translate(x + s / 2, y + s / 2); ctx.rotate(t * 3.2); icon(ctx, "gear", -s / 2, -s / 2, s, color, 2); ctx.restore(); }
// tijeras que cortan: dos hojas que se abren y cierran
function scissorsCut(ctx, x, y, s, color, t) {
  const o = 0.32 + 0.28 * Math.sin(t * 9);
  ctx.save(); ctx.translate(x + s / 2, y + s / 2); ctx.strokeStyle = color; ctx.lineWidth = s / 12; ctx.lineCap = "round";
  for (const sg of [1, -1]) { ctx.save(); ctx.rotate(sg * o); ctx.beginPath(); ctx.moveTo(-s * 0.05, 0); ctx.lineTo(s * 0.48, 0); ctx.stroke(); ctx.beginPath(); ctx.arc(-s * 0.26, sg * s * 0.06, s * 0.15, 0, TAU); ctx.stroke(); ctx.restore(); }
  ctx.restore();
}
function waveBars(ctx, x, y, s, color, t, n = 5) { ctx.save(); ctx.fillStyle = color; for (let i = 0; i < n; i++) { const h = s * (0.25 + 0.6 * Math.abs(Math.sin(t * 6 + i * 1.3))); rr(ctx, x + i * (s / n) + s / n * 0.2, y + (s - h) / 2, s / n * 0.6, h, s / n * 0.3); ctx.fill(); } ctx.restore(); }
function recDot(ctx, x, y, r, t) { const p = 0.5 + 0.5 * Math.sin(t * 5.5); ctx.save(); ctx.fillStyle = rgba(C.danger, 0.18 * p); ctx.beginPath(); ctx.arc(x, y, r * (1.6 + 0.5 * p), 0, TAU); ctx.fill(); ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore(); }

// ── aura de color detrás de los botones clave (manchas cacheadas que fluyen; este blur es fondo, no UI) ─
const AURA_COLORS = [C.brand, C.logoDot, "#9fc9a2", "#9fbbe0", "#c0a8dd", "#dfa88f"];
function blob(color) { G.blobs = G.blobs || {}; if (G.blobs[color]) return G.blobs[color]; const S = 256, cv = createCanvas(S, S), c = cv.getContext("2d"), g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, rgba(color, 0.9)); g.addColorStop(0.5, rgba(color, 0.35)); g.addColorStop(1, rgba(color, 0)); c.fillStyle = g; c.fillRect(0, 0, S, S); return (G.blobs[color] = cv); }
const AURA = { send: { near: CFG.t.fix.send - 0.75, click: CFG.t.fix.send }, approve: { near: CFG.t.fix.approve - 0.75, click: CFG.t.fix.approve }, cta: { near: CL.near, click: CL.click } };
function auraK(t, s) { return E.soft(seg(t, s.near, s.near + 0.55)) * (1 - E.inOut(seg(t, s.click + 0.15, s.click + 0.85))); }
function aura(ctx, cx, cy, w, h, t, s) {
  const k = auraK(t, s), cont = E.inOut(seg(t, s.click, s.click + 0.7)); if (k <= 0.01) return;
  const R = Math.max(w, h) * (1.25 + 0.55 * k) * (1 - 0.35 * cont);
  ctx.save(); ctx.globalCompositeOperation = LIGHT ? "multiply" : "screen";
  AURA_COLORS.forEach((c, i) => { const an = t * (0.5 + 0.13 * i) * (i % 2 ? 1 : -1) + i * 1.05, ox = Math.cos(an) * R * 0.42, oy = Math.sin(an * 1.3) * R * 0.22, r = R * (0.62 + 0.18 * Math.sin(t * 0.9 + i)); ctx.globalAlpha = k * (LIGHT ? 0.5 : 0.55); ctx.drawImage(blob(c), cx + ox - r, cy + oy - r, r * 2, r * 2); });
  ctx.restore();
}
// barrido de luz que cruza el botón + anillo expansivo al clic + líneas de acento
function btnFx(ctx, x, y, w, h, r, t, s, burst = false) {
  const sw = seg(t, s.near + 0.25, s.near + 0.85);
  if (sw > 0 && sw < 1) { ctx.save(); rr(ctx, x, y, w, h, r); ctx.clip(); const bx = x - w * 0.6 + sw * w * 2.2; const g = ctx.createLinearGradient(bx - w * 0.3, 0, bx + w * 0.3, 0); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0.55)"); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.translate(bx, y); ctx.transform(1, 0, -0.35, 1, 0, 0); ctx.fillRect(-w * 0.3 - bx, 0, w * 2, h); ctx.restore(); }
  const rk = seg(t, s.click, s.click + 0.55);
  if (rk > 0 && rk < 1) { const e = E.out(rk), g = 6 + e * Math.max(w, h) * 0.55; ctx.save(); ctx.globalAlpha *= 1 - rk; ctx.strokeStyle = C.brand; ctx.lineWidth = 2.5 * (1 - rk) + 0.8; rr(ctx, x - g, y - g, w + g * 2, h + g * 2, r + g); ctx.stroke(); ctx.restore(); }
  if (burst) { const bk = seg(t, s.click + 0.02, s.click + 0.45); if (bk > 0 && bk < 1) { const cx = x + w / 2, cy = y + h / 2, e = E.out(bk); ctx.save(); ctx.strokeStyle = C.brand; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.globalAlpha *= 1 - bk; for (let i = 0; i < 8; i++) { const an = (i / 8) * TAU + 0.2, r0 = Math.max(w, h) * 0.6 + e * 26, r1 = r0 + 12 * (1 - bk) + 4; ctx.beginPath(); ctx.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0 * 0.7); ctx.lineTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1 * 0.7); ctx.stroke(); } ctx.restore(); } }
}

// cursor en arco con anticipación (retrocede apenas antes de salir) y asentamiento
function cursorArc(wp, clicks, t, tShow, tHide) {
  let j = -1; for (let i = 0; i < wp.length; i++) if (wp[i][0] <= t) j = i;
  let x, y;
  const settle = (i) => { const A = wp[i - 1], B = wp[i]; if (!A) return [0, 0]; const dx = B[1] - A[1], dy = B[2] - A[2], d = Math.hypot(dx, dy) || 1, u = seg(t, B[0], B[0] + 0.24); const os = Math.sin(u * PI) * (1 - u) * Math.min(9, d * 0.03); return [(dx / d) * os, (dy / d) * os]; };
  if (j < 0) { x = wp[0][1]; y = wp[0][2]; }
  else {
    const A = wp[j], B = wp[j + 1], go = A[0] + (A[3] || 0);
    if (!B || t < go) { const s = settle(j), h = (A[3] || 0) > 0.2 && t > A[0] + 0.1 ? 1 : 0; x = A[1] + s[0] + Math.sin(t * 11) * 1.6 * h; y = A[2] + s[1] + Math.cos(t * 9) * 1.2 * h; }
    else {
      const u = seg(t, go, B[0]), k = E.inOut(u), dx = B[1] - A[1], dy = B[2] - A[2], d = Math.hypot(dx, dy) || 1, sg = j % 2 ? 1 : -1;
      const back = -Math.sin(clamp(u / 0.18) * PI) * Math.min(10, d * 0.025); // anticipación
      const cx = (A[1] + B[1]) / 2 - (dy / d) * d * MO.arc * sg, cy = (A[2] + B[2]) / 2 + (dx / d) * d * MO.arc * sg, m = 1 - k;
      x = m * m * A[1] + 2 * m * k * cx + k * k * B[1] + (dx / d) * back; y = m * m * A[2] + 2 * m * k * cy + k * k * B[2] + (dy / d) * back;
    }
  }
  let pr = 0, ring = -1; for (const c of clicks) { pr = Math.max(pr, 1 - press(t, c)); if (t >= c && t < c + 0.5) ring = seg(t, c, c + 0.5); }
  const a = Math.min(E.out(seg(t, tShow, tShow + 0.3)), 1 - seg(t, tHide, tHide + 0.3));
  return { x, y, press: pr * 3, ring, a };
}
// titular arriba al centro con acento opcional (línea que se dibuja debajo)
function headline(ctx, t, text, tIn, tOut, o = {}) {
  const size = o.size || 64, f = { f: SERIF, size, c: C.ink, ls: -size * 0.012 }, y = o.y || 132;
  const words = text.split(" "), sp = tw(ctx, " ", f), ws = words.map((w) => tw(ctx, w, f)), tot = ws.reduce((a, b) => a + b) + sp * (words.length - 1);
  let x = W / 2 - tot / 2; const x0 = x;
  words.forEach((w, i) => {
    const t0 = o.times ? o.times[i] : tIn + i * (3 / FPS), k = enterK(t, t0), a0 = fadeIn(t, t0);
    const kx = tOut == null ? 0 : exitK(t, tOut + i * (2 / FPS)), a = a0 * (1 - kx);
    if (a > 0.003) T(ctx, w, x, y + (1 - k) * size * 0.5 - kx * size * 0.3, { ...f, a });
    x += ws[i] + sp;
  });
  if (o.underline != null) { const k = E.inOut(seg(t, o.underline, o.underline + 0.6)), kx = tOut == null ? 0 : exitK(t, tOut); if (k > 0) { ctx.save(); ctx.globalAlpha *= 1 - kx; ctx.strokeStyle = C.brand; ctx.lineWidth = 4; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(W / 2 - (tot / 2) * k, y + 22); ctx.lineTo(W / 2 + (tot / 2) * k, y + 22); ctx.stroke(); ctx.restore(); } }
}
// sombra que reacciona al movimiento: lift 0..1 sube blur y desplazamiento
function liftShadow(ctx, lift) { ctx.shadowColor = C.shadow; ctx.shadowBlur = 24 + lift * 40; ctx.shadowOffsetY = 8 + lift * 22; }

// ── escena 1 · gancho: seis fichas del design system ───────────────────────────────────────────────
const HOOK = { x: -2290, y: 40 };
const toolRect = (i) => [HOOK.x - 190, HOOK.y - 160 + i * 54, 380, 68];
function toolIcon(ctx, ic, x, y, s, t, t0) {
  const k = seg(t, t0 + 0.1, t0 + 0.6);
  if (ic === "scissors" && k >= 1) return scissorsCut(ctx, x, y, s, C.body, t);
  if (ic === "wave" && k >= 1) return waveBars(ctx, x + 1, y + 2, s - 2, C.body, t);
  iconTrim(ctx, ic, x, y, s, C.body, 1.9, E.out(k));
}
function hookWorld(ctx, t) {
  const out = E.in(seg(t, CP.win - 0.05, CP.win + 0.3));
  TX.tools.forEach(([ic, label], i) => {
    const t0 = CH.cards + i * CH.cardStagger, k = anticK(t, t0), a = fadeIn(t, t0) * (1 - out);
    if (a <= 0.003) return;
    const [x, y, w, h] = toolRect(i), wi = Math.floor(i / 2), tx = PWIN[wi][0], ty = PWIN[wi][1];
    const lift = clamp(1 - k) + out * 0.6, cx = x + w / 2 + (1 - k) * 280, cy = y + h / 2 + Math.sin(t * 0.8 + i) * 2 - out * 12; // sale en su lugar: sin encimarse
    ctx.save(); ctx.globalAlpha *= a; ctx.translate(cx, cy); ctx.rotate((hash(i, 5) - 0.5) * 0.05); ctx.scale(1 - out * 0.08, 1 - out * 0.08);
    ctx.save(); liftShadow(ctx, lift); box(ctx, -w / 2, -h / 2, w, h, 12, C.card); ctx.restore();
    box(ctx, -w / 2, -h / 2, w, h, 12, null, C.line, 1); box(ctx, -w / 2 + 12, -h / 2 + 12, 44, 44, 10, C.sunken, C.line, 1);
    toolIcon(ctx, ic, -w / 2 + 22, -h / 2 + 22, 24, t, t0);
    T(ctx, label, -w / 2 + 72, 8, { w: 500, size: 21, c: C.ink }); ctx.restore();
  });
  const n = Math.round(count(t, CH.counter[0], CH.counter[1], 0, CFG.numbers.tools)), ca = fadeIn(t, CH.counter[0] - 0.2) * (1 - out);
  if (ca > 0.003) { ctx.save(); ctx.globalAlpha *= ca; const cx = HOOK.x + 280, k = enterK(t, CH.counter[0] - 0.2);
    T(ctx, String(n), cx, HOOK.y + 34 + (1 - k) * 20, { f: SANS, w: 600, size: 128, c: C.ink, ls: -4 });
    T(ctx, TX.hookCounter, cx + 6, HOOK.y + 78, { w: 500, size: 21, c: C.muted });
    const rk = seg(t, CH.counter[1] - 0.05, CH.counter[1] + 0.5); if (rk > 0 && rk < 1) { ctx.strokeStyle = rgba(C.brand, 1 - rk); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx + 38, HOOK.y - 10, 50 + rk * 50, 0, TAU); ctx.stroke(); }
    ctx.restore(); }
}

// ── escena 2 · problema: tres ventanas con el design system ────────────────────────────────────────
const PWIN = [[-2990, 40], [-2290, 40], [-1590, 40]], PWW = 640, PWH = 440;
function windowFrame(ctx, cx, cy, title, iconFn, body, lift) {
  const x = cx - PWW / 2, y = cy - PWH / 2;
  ctx.save(); liftShadow(ctx, lift); box(ctx, x, y, PWW, PWH, 12, C.card); ctx.restore();
  box(ctx, x, y, PWW, PWH, 12, null, C.line, 1);
  ctx.fillStyle = C.panel; rr(ctx, x + 1, y + 1, PWW - 2, 52, 11); ctx.fill(); ctx.fillStyle = C.line; ctx.fillRect(x, y + 53, PWW, 1);
  box(ctx, x + 14, y + 10, 32, 32, 8, C.card, C.line, 1); iconFn(x + 20, y + 16, 20);
  T(ctx, title, x + 58, y + 34, { w: 500, size: 18, c: C.ink });
  ctx.save(); rr(ctx, x, y + 54, PWW, PWH - 54, 0); ctx.clip(); body(x, y + 54, PWW, PWH - 54); ctx.restore();
}
function toast(ctx, t, t0, x, y, text, ic, prog) {
  const k = anticK(t, t0), a = fadeIn(t, t0) * (1 - exitK(t, t0 + 1.7)); if (a <= 0.003) return;
  const o = { w: 500, size: 18 }, w = tw(ctx, text, o) + 76, h = 52;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y + (1 - k) * 16); ctx.scale(0.92 + 0.08 * k, 0.92 + 0.08 * k);
  ctx.save(); liftShadow(ctx, clamp(1 - k)); box(ctx, -w / 2, -h / 2, w, h, 12, C.card); ctx.restore(); box(ctx, -w / 2, -h / 2, w, h, 12, null, C.line, 1);
  box(ctx, -w / 2 + 10, -16, 32, 32, 8, C.successSoft === "#eef4dc" ? "#fbe9ec" : C.sunken); iconTrim(ctx, ic, -w / 2 + 16, -10, 20, C.danger, 2, E.out(seg(t, t0 + 0.05, t0 + 0.5)));
  T(ctx, text, -w / 2 + 54, 6, { ...o, c: C.ink });
  if (prog != null) { box(ctx, -w / 2 + 54, 14, w - 72, 4, 2, C.strong); box(ctx, -w / 2 + 54, 14, (w - 72) * prog, 4, 2, C.brand); }
  ctx.restore();
}
const SCRIPT = ["Escena 1 · Portada", "Hola, equipo de soporte.", "Hoy les presento a nuestro", "agente de atención al cliente.", "Escena 2 · Cómo responde", "Llega un mensaje por WhatsApp…"];
function problemWorld(ctx, t) {
  const out = (i) => exitK(t, CP.out + i * (3 / FPS));
  PWIN.forEach(([cx, cy], i) => {
    const t0 = CP.winStart + i * CP.winStagger, k = anticK(t, t0), a = fadeIn(t, t0) * (1 - out(i)); if (a <= 0.003) return;
    const lift = clamp(1 - k) + out(i) * 0.5;
    ctx.save(); ctx.globalAlpha *= a; const s = (0.9 + 0.1 * k) * (1 - out(i) * 0.06); ctx.translate(cx, cy + Math.sin(t * 0.7 + i) * 3); ctx.scale(s, s); ctx.translate(-cx, -cy);
    if (i === 0) windowFrame(ctx, cx, cy, "Guion", (x, y, s2) => iconTrim(ctx, "file", x, y, s2, C.body, 1.9, E.out(seg(t, t0 + 0.1, t0 + 0.6))), (x, y, w, h) => {
      ctx.fillStyle = C.sunken; ctx.fillRect(x, y, w, h); box(ctx, x + 28, y + 22, 400, h, 8, C.card, C.line, 1);
      // las líneas del guion se escriben
      SCRIPT.forEach((ln, j) => { const k2 = seg(t, CP.win + 0.4 + j * 0.28, CP.win + 0.7 + j * 0.28), head = ln.startsWith("Escena"), o = { w: head ? 600 : 400, size: head ? 18 : 18, c: head ? C.ink : C.body }; const part = ln.slice(0, Math.round(ln.length * k2)); T(ctx, part, x + 50, y + 66 + j * 34 + (j > 3 ? 14 : 0), o); });
      const hk = seg(t, CP.clicks[0] - 0.05, CP.clicks[0] + 0.3); if (hk > 0) { ctx.fillStyle = rgba("#dfa88f", 0.4 * hk); ctx.fillRect(x + 48, y + 116, 300 * hk, 30); }
      [["JC", "¿Quién aprueba esto?", 30], ["MR", TX.problemToasts[0], 140]].forEach(([av, txt, yy]) => { box(ctx, x + 442, y + yy, 176, 90, 12, C.card, C.line, 1); box(ctx, x + 454, y + yy + 12, 28, 28, 14, C.strong); T(ctx, av, x + 468, y + yy + 31, { w: 600, size: 11, c: C.body, align: "center" }); T(ctx, "comentó", x + 490, y + yy + 31, { size: 13, c: C.muted }); T(ctx, txt.length > 18 ? txt.slice(0, 17) + "…" : txt, x + 454, y + yy + 70, { w: 500, size: 15, c: C.ink }); });
    }, lift);
    if (i === 1) windowFrame(ctx, cx, cy, "grabacion_FINAL", (x, y, s2) => { iconTrim(ctx, "video", x, y, s2, C.body, 1.9, E.out(seg(t, t0 + 0.1, t0 + 0.6))); }, (x, y, w, h) => {
      ctx.fillStyle = C.sunken; ctx.fillRect(x, y, w, h); box(ctx, x + 24, y + 20, w - 48, h - 96, 10, "#eceee6", C.line, 1);
      const px = x + w / 2, py = y + 20 + (h - 96) / 2; ctx.fillStyle = "#d9dcd0"; ctx.beginPath(); ctx.arc(px, py - 18, 46, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(px, py + 120, 120, 90, 0, 0, TAU); ctx.fill();
      box(ctx, x + 40, y + 36, 96, 34, 17, C.card, C.line, 1); recDot(ctx, x + 60, y + 53, 6.5, t); T(ctx, "REC", x + 76, y + 59.5, { w: 600, size: 15, c: C.danger });
      const sec = 47 + Math.floor(Math.max(0, t - CP.win)); box(ctx, x + w - 136, y + 36, 96, 34, 17, C.card, C.line, 1); T(ctx, `00:${String(sec % 60).padStart(2, "0")}`, x + w - 88, y + 59, { f: MONO, w: 500, size: 16, c: C.ink, align: "center" });
      T(ctx, t >= CP.clicks[1] ? "Toma 7" : "Toma 6", x + 26, y + h - 30, { w: 600, size: 19, c: C.ink }); T(ctx, "Cámara · micrófono", x + 108, y + h - 30, { size: 17, c: C.muted });
      waveBars(ctx, x + w - 92, y + h - 50, 64, C.brand, t, 6);
    }, lift);
    if (i === 2) windowFrame(ctx, cx, cy, "Edición — Proyecto 3", (x, y, s2) => scissorsCut(ctx, x, y, s2, C.body, t), (x, y, w, h) => {
      ctx.fillStyle = C.sunken; ctx.fillRect(x, y, w, h);
      box(ctx, x + 24, y + 18, 260, 146, 10, "#eceee6", C.line, 1); still(ctx, "portada", x + 30, y + 24, 248, 134, 7);
      T(ctx, "Exportar", x + w - 150, y + 52, { w: 500, size: 17, c: C.body }); T(ctx, "1080p · H.264", x + w - 150, y + 78, { f: MONO, size: 14, c: C.muted });
      const tracks = [["Video", C.stageScript, [[0, 120], [130, 90], [230, 140]]], ["Títulos", C.stageScenes, [[30, 160], [200, 100]]], ["Audio", "#9fbbe0", [[0, 330]]]];
      tracks.forEach(([nm, c, clips], r) => { T(ctx, nm, x + 24, y + 214 + r * 52, { size: 15, c: C.muted }); clips.forEach(([a0, l]) => box(ctx, x + 100 + a0 * 1.5, y + 190 + r * 52, l * 1.45, 38, 8, rgba(c, 0.85), rgba(c, 1), 1)); });
      const ph = x + 110 + ((t - CP.win) * 80) % (w - 140); ctx.fillStyle = C.brand; ctx.fillRect(ph, y + 178, 2.5, h - 186); ctx.beginPath(); ctx.arc(ph + 1.2, y + 178, 6, 0, TAU); ctx.fill();
      if (t > CP.clicks[2]) { const ck = seg(t, CP.clicks[2], CP.clicks[2] + 0.3); ctx.strokeStyle = rgba(C.danger, ck); ctx.lineWidth = 2; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(x + 100 + 130 * 1.5, y + 184); ctx.lineTo(x + 100 + 130 * 1.5, y + h - 8); ctx.stroke(); ctx.setLineDash([]); }
    }, lift);
    ctx.restore();
  });
  toast(ctx, t, CP.clicks[0] + 0.08, PWIN[0][0] + 150, PWIN[0][1] + 170, TX.problemToasts[0], "pencil");
  toast(ctx, t, CP.clicks[1] + 0.08, PWIN[1][0] + 140, PWIN[1][1] + 170, TX.problemToasts[1], "video");
  toast(ctx, t, CP.clicks[2] + 0.08, PWIN[2][0] + 120, PWIN[2][1] + 170, TX.problemToasts[2], "download", count(t, CP.clicks[2] + 0.1, CP.clicks[2] + 1.1, 0, 0.12));
}

// ── el mundo (escenas 1–3) ─────────────────────────────────────────────────────────────────────────
function drawWorld(ctx, t, cam) {
  ctx.save(); ctx.translate(cam.ax, cam.ay); ctx.scale(cam.z, cam.z); ctx.translate(-cam.x, -cam.y);
  if (t < CP.win + 0.5) hookWorld(ctx, t);
  if (t > CP.win - 0.05 && t < CP.wipe[1]) problemWorld(ctx, t);
  if (t > CF.home - 0.1 && t < CF.fill[1]) homeWindow(ctx, t);
  if (t >= CF.fill[1] - 0.02 && t < CY.pull[1] + 0.1) { ctx.save(); ctx.globalAlpha *= 1 - E.inOut(seg(t, CY.pull[0], CY.pull[1])); stepsCard(ctx, t); ctx.restore(); }
  if (t >= T3.card && t < CY.pull[1] + 0.1) { ctx.save(); ctx.globalAlpha *= 1 - E.inOut(seg(t, CY.deck + 0.1, CY.pull[1])); planCard(ctx, t); ctx.restore(); }
  ctx.restore();
}
const SPOTS = [
  [CF.set + 0.1, CF.close, [POP.x - 18, POP.y - 18, POP.w + 36, POP.h + 36 + 70], 0.9],
  [CF.cardLand, CY.deck - 0.05, [PC.x - 22, PC.y - 22, PC.w + 44, PC.h + 44], 0.8],
];
function spotAt(t) { for (const [a, b, r, i] of SPOTS) { const k = Math.min(E.soft(seg(t, a, a + 0.45)), 1 - E.inOut(seg(t, b, b + 0.3))); if (k > 0) return { r, k: k * i }; } return null; }
// cámara [t, x, y, zoom, ancla x, ancla y, rx°, ry°]; los saltos quedan escondidos bajo una transición
const CAMK = [
  [0.0, -2130, 40, 1.4, 960, 600, 0, 0], [CP.win, -2130, 40, 1.46, 960, 600, 1, -1.5],
  [3.35, -2290, 40, 0.84, 960, 600, 1, -1.5], [4.05 - 0.3, PWIN[0][0], 40, 1.28, 960, 600, 1.5, -2],
  [4.45, PWIN[0][0] + 6, 40, 1.29, 960, 600, 1.5, -2], [5.3 - 0.15, PWIN[1][0], 40, 1.28, 960, 600, 1.5, -2],
  [5.65, PWIN[1][0] + 6, 40, 1.29, 960, 600, 1.5, -2], [6.6 - 0.15, PWIN[2][0], 40, 1.28, 960, 600, 1.5, -2],
  [CF.home - 0.01, PWIN[2][0] + 14, 40, 1.33, 960, 600, 1.5, -2], [CF.home, 0, 10, 1.18, 960, 600, 2, -3],
  [10.5, 6, 4, 1.26, 960, 600, 2, -3], [11.0, 10, -60, 1.55, 960, 600, 1.5, -2], [12.05, 12, -60, 1.58, 960, 600, 1.5, -2],
  [CF.send, 190, 40, 1.45, 960, 600, 2, -3], [CF.fill[1] - 0.01, 300, 70, 1.75, 960, 600, 2, -3],
  [CF.fill[1], 1610, -10, 1.38, 960, 600, 3, 4], [CF.flight[0] - 0.05, 1612, 10, 1.3, 960, 600, 3, 3],
  [CF.flight[1] + 0.1, 1610, 706, 1.45, 960, 600, 1, -1.5], [CY.deck, 1611, 708, 1.48, 960, 600, 0.5, -1],
  [CY.pull[1], 1611, 708, 1.3, 960, 600, 0, 0],
];
function camAt(t) {
  const [x, y, z, ax, ay, rx, ry] = keys(CAMK, t);
  const br = Math.sin(t * 0.55) * 0.5;
  return { x: x + Math.sin(t * 0.37) * 4 / z, y: y + Math.cos(t * 0.31) * 3 / z, z: z * (1 + 0.006 * Math.sin(t * 0.4) + 0.004 * (t % 30) / 30), ax, ay, rx: (rx + br * 0.4) * DEG, ry: (ry + br) * DEG, f: 2300 };
}

// ── transiciones motivadas ─────────────────────────────────────────────────────────────────────────
// barrido diagonal con tres capas de color de los tokens, desfasadas 3 cuadros
function shapeWipe(ctx, t, a, b) {
  if (t < a || t > b) return;
  const mid = CF.home, d = 3 / FPS, cols = [C.brandSoft, "#c0a8dd", C.brand], sk = 420; // borde inclinado
  cols.forEach((c, i) => {
    const kin = E.inOut(seg(t, a + i * d, mid)), kout = E.inOut(seg(t, mid + (2 - i) * d, b));
    if (kin <= 0 || kout >= 1) return;
    const lead = lerp(-sk - 60, W + 60, kin), trail = lerp(-sk - 60, W + 60, kout); // cubre hasta lead; descubre desde trail
    ctx.save(); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(trail + sk, 0); ctx.lineTo(lead + sk, 0); ctx.lineTo(lead, H); ctx.lineTo(trail, H); ctx.closePath(); ctx.fill(); ctx.restore();
  });
}
// zoom a través de Enviar: el botón (con su aura) llena la pantalla; luego revelado radial desde el clic
function sendThrough(ctx, t, camBefore) {
  const [fa, fb] = CF.fill, [ra, rb] = CF.reveal; if (t < fa || t > rb) return;
  const p = S(camBefore, COMP.x + COMP.w - 33, COMP.y + 210), maxR = Math.hypot(W, H) + 200;
  if (t <= fb) { // llena: tres capas que crecen desfasadas
    [["#9fc9a2", 0], [C.logoDot, 2 / FPS], [C.primary, 4 / FPS]].forEach(([c, d]) => { const k = E.in(seg(t, fa + d, fb)); if (k <= 0) return; ctx.save(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(p[0], p[1], 20 + k * maxR, 0, TAU); ctx.fill(); ctx.restore(); });
  } else { // revela: agujero que crece desde el punto del clic, con anillos de color desfasados
    const q = [W / 2 - 40, H / 2 - 30];
    [["#9fc9a2", 4 / FPS], [C.logoDot, 2 / FPS], [C.primary, 0]].forEach(([c, d], i) => { /* abajo el agujero menor */ const k = E.inOut(seg(t, ra + d, rb)); const r = 10 + k * maxR; ctx.save(); ctx.fillStyle = c; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(q[0], q[1], r, 0, TAU, true); ctx.fill(); ctx.restore(); });
  }
}
// la tarjeta aprobada se baraja como mazo y se reparte en los cuatro formatos (pantalla)
const FORMATS = [["16:9", 16 / 9, "Horizontal", "portada-16x9"], ["9:16", 9 / 16, "Vertical", "portada-9x16"], ["4:5", 4 / 5, "Retrato", "portada-4x5"], ["1:1", 1, "Cuadrado", "portada-1x1"]];
const RES = (() => { const hero = [120, 270, 830, 467], hh = 320, ws = [hh * 9 / 16, hh * 4 / 5, hh], gap = 26, tot = ws.reduce((a, b) => a + b) + gap * 2, x0 = 1795 - tot; let x = x0; const small = ws.map((w) => { const r = [x, 270 + (467 - hh) / 2, w, hh]; x += w + gap; return r; }); return [hero, ...small]; })();
function deckAct(ctx, t, cam) {
  if (t < CY.deck || t > CL.out[1]) return;
  const pc = S(cam, PC.x + PC.w / 2, PC.y + PC.h / 2), cw = 300, ch = 190;
  const out = E.inOut(seg(t, CL.out[0], CL.out[1]));
  [3, 2, 1, 0].forEach((i) => {
    const em = anticK(t, CY.deck + 0.05 * i, 0.45), rif = seg(t, CY.riffle[0], CY.riffle[1]), dl = E.inOut(seg(t, CY.deal[0] + i * CY.dealStagger, CY.deal[1] + i * CY.dealStagger - 0.2));
    if (em <= 0 && t < CY.deck + 0.3) return;
    // mazo: apilado en el centro de la tarjeta, se separa (riffle) y se intercala
    const side = i % 2 ? 1 : -1, sp = Math.sin(rif * PI), rot = side * 0.14 * sp + (i - 1.5) * 0.02 * (1 - dl), dx = side * 170 * sp, dy = -i * 6 * (1 - dl) - 40 * sp * (i % 2);
    const base = [pc[0] - cw / 2 + dx, pc[1] - ch / 2 + dy - (1 - E.out(clamp(em))) * 30, cw, ch], tr = RES[i];
    let r = base.map((v, j) => lerp(v, tr[j], dl)); const rr2 = rot * (1 - dl);
    if (out > 0) r = r.map((v, j) => lerp(v, LOGO_RECT[j], out));
    const lift = Math.sin(dl * PI) + sp * 0.6, rad = lerp(lerp(12, 14, dl), 40, out);
    ctx.save(); ctx.globalAlpha *= clamp(em * 3); ctx.translate(r[0] + r[2] / 2, r[1] + r[3] / 2); ctx.rotate(rr2); ctx.translate(-(r[0] + r[2] / 2), -(r[1] + r[3] / 2));
    ctx.save(); liftShadow(ctx, lift); box(ctx, r[0], r[1], r[2], r[3], rad, C.card); ctx.restore();
    still(ctx, FORMATS[i][3], r[0], r[1], r[2], r[3], rad, 1 - seg(out, 0.5, 0.85));
    box(ctx, r[0], r[1], r[2], r[3], rad, null, C.line, 1);
    if (out > 0.5) { ctx.globalAlpha *= seg(out, 0.55, 0.95); const g = ctx.createLinearGradient(r[0], r[1], r[0] + r[2], r[1] + r[3]); g.addColorStop(0, C.logoA); g.addColorStop(1, C.logoB); rr(ctx, r[0], r[1], r[2], r[3], rad); ctx.fillStyle = g; ctx.fill(); }
    ctx.restore();
    // etiquetas legibles bajo cada formato
    const la = fadeIn(t, CY.deal[1] + i * CY.dealStagger - 0.2) * (1 - exitK(t, CL.out[0]));
    if (la > 0.003) { T(ctx, FORMATS[i][0], tr[0] + (i ? tr[2] / 2 : 0), tr[1] + tr[3] + 40, { f: MONO, w: 500, size: i ? 22 : 26, c: C.ink, align: i ? "center" : "left", a: la, ls: -0.5 }); T(ctx, FORMATS[i][2], tr[0] + (i ? tr[2] / 2 : 76), tr[1] + tr[3] + 40, { size: i ? 0.1 : 22, c: C.muted, a: i ? 0 : la }); if (i) T(ctx, FORMATS[i][2], tr[0] + tr[2] / 2, tr[1] + tr[3] + 68, { size: 18, c: C.muted, align: "center", a: la }); }
  });
}
// resultado: chip grande «Render listo» con morph play → check, y contador de formatos
function resultChips(ctx, t) {
  const a = fadeIn(t, CY.counter[0] - 0.2) * (1 - exitK(t, CY.headOut)); if (a <= 0.003) return;
  const n = Math.round(count(t, CY.counter[0], CY.counter[1], 0, CFG.numbers.formats)), y = 900;
  const o = { w: 500, size: 26 }, s1 = `${n} ${TX.payoffCounter}`, w1 = tw(ctx, s1, o) + 56;
  const rk = enterK(t, CY.rendered - 0.5), ra = fadeIn(t, CY.rendered - 0.5), s2 = TX.rendered, w2 = tw(ctx, s2, { ...o, w: 600 }) + 92, gap = 18, tot = w1 + gap + w2;
  let x = W / 2 - tot / 2;
  ctx.save(); ctx.globalAlpha *= a; ctx.save(); liftShadow(ctx, 0); box(ctx, x, y, w1, 60, 30, C.card); ctx.restore(); box(ctx, x, y, w1, 60, 30, null, C.line, 1); T(ctx, s1, x + 28, y + 39, { ...o, c: C.ink }); x += w1 + gap;
  if (ra > 0) { const done = seg(t, CY.rendered, CY.rendered + 0.5); ctx.globalAlpha *= ra; ctx.save(); ctx.translate(x + w2 / 2, y + 30); ctx.scale(0.9 + 0.1 * rk, 0.9 + 0.1 * rk);
    ctx.save(); liftShadow(ctx, 0); box(ctx, -w2 / 2, -30, w2, 60, 30, mix(C.card, C.successSoft, done)); ctx.restore(); box(ctx, -w2 / 2, -30, w2, 60, 30, null, done > 0.5 ? rgba(C.success, 0.5) : C.line, 1.2);
    if (done <= 0) { iconTrim(ctx, "play", -w2 / 2 + 22, -13, 26, C.brand, 2.2, 1); const pr = seg(t, CY.rendered - 0.5, CY.rendered); ctx.strokeStyle = C.brand; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(-w2 / 2 + 35, 0, 22, -PI / 2, -PI / 2 + TAU * pr); ctx.stroke(); }
    else iconMorph(ctx, "play", "check", -w2 / 2 + 22, -13, 26, C.success, 2.6, done);
    T(ctx, s2, -w2 / 2 + 70, 9, { ...o, w: 600, c: C.ink });
    const bk = seg(t, CY.rendered + 0.15, CY.rendered + 0.6); if (bk > 0 && bk < 1) { ctx.strokeStyle = rgba(C.success, 1 - bk); ctx.lineWidth = 2; rr(ctx, -w2 / 2 - bk * 20, -30 - bk * 20, w2 + bk * 40, 60 + bk * 40, 30 + bk * 20); ctx.stroke(); }
    ctx.restore(); }
  ctx.restore();
}

// ── escena 5 · logo y CTA ──────────────────────────────────────────────────────────────────────────
const LOGO_RECT = [W / 2 - 384, 300, 156, 156];
function logoAct(ctx, t) {
  if (t < CL.land - 0.02) return;
  const [lx, ly, ls] = LOGO_RECT, land = enterK(t, CL.land - 0.08, 0.4), drift = 1 + 0.02 * seg(t, CL.land, CFG.duration);
  // acento: anillo y puntos al aterrizar el logo
  const ak = seg(t, CL.land, CL.land + 0.7); if (ak > 0 && ak < 1) { const cx = lx + ls / 2, cy = ly + ls / 2, e = E.out(ak); ctx.save(); ctx.globalAlpha = 1 - ak; ctx.strokeStyle = C.brand; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy, ls * 0.6 + e * 120, 0, TAU); ctx.stroke(); ctx.fillStyle = C.logoDot; for (let i = 0; i < 10; i++) { const an = (i / 10) * TAU, r = ls * 0.7 + e * 170; ctx.beginPath(); ctx.arc(cx + Math.cos(an) * r, cy + Math.sin(an) * r, 4 * (1 - ak) + 1, 0, TAU); ctx.fill(); } ctx.restore(); }
  ctx.save(); ctx.translate(W / 2, 470); ctx.scale(drift, drift); ctx.translate(-W / 2, -470);
  ctx.save(); ctx.translate(lx + ls / 2, ly + ls / 2); const s = 0.94 + 0.06 * land; ctx.scale(s, s);
  logo(ctx, -ls / 2, -ls / 2, ls, { draw: E.soft(seg(t, CL.draw, CL.draw + 0.6)), dot: E.spring(seg(t, CL.draw + 0.55, CL.draw + 0.85)) }); ctx.restore();
  const wk = enterK(t, CL.word, 0.6), wa = fadeIn(t, CL.word, 0.6), wo = { f: SANS, w: 500, size: 104, ls: -4 };
  ctx.save(); ctx.beginPath(); ctx.rect(lx + ls + 8, ly - 40, 760, ls + 80); ctx.clip();
  T(ctx, "AI-Academy", lx + ls + 40 - (1 - wk) * 70, ly + ls / 2 + 37, { ...wo, c: C.ink, a: wa }); ctx.restore();
  headline(ctx, t, TX.tagline, CL.tag, null, { size: 54, y: ly + ls + 116 });
  const ck = anticK(t, CL.cta), ca = fadeIn(t, CL.cta);
  if (ca > 0.003) {
    const lo = { w: 500, size: 28 }, bw = tw(ctx, TX.cta, lo) + 104, bh = 72, by = ly + ls + 176, bx = W / 2 - bw / 2, hov = auraK(t, AURA.cta), ps = press(t, CL.click);
    aura(ctx, W / 2, by + bh / 2, bw, bh, t, AURA.cta);
    ctx.save(); ctx.globalAlpha *= ca; ctx.translate(W / 2, by + bh / 2 + (1 - ck) * 16); ctx.scale((0.92 + 0.08 * ck) * ps, (0.92 + 0.08 * ck) * ps);
    ctx.save(); ctx.shadowColor = rgba(C.primary, 0.28); ctx.shadowBlur = 30 + hov * 16; ctx.shadowOffsetY = 10; box(ctx, -bw / 2, -bh / 2, bw, bh, 14, mix(C.primary, C.primaryHover, hov)); ctx.restore();
    T(ctx, TX.cta, -bw / 2 + 38, 10, { ...lo, c: C.onPrimary }); ctx.save(); ctx.translate(bw / 2 - 44, 0); ctx.rotate(PI / 2); icon(ctx, "arrowUp", -12, -12, 24, C.onPrimary, 2.4); ctx.restore();
    ctx.restore();
    btnFx(ctx, bx, by, bw, bh, 14, t, AURA.cta, true);
    T(ctx, TX.ctaSub, W / 2, by + bh + 46, { size: 21, c: C.muted, align: "center", a: fadeIn(t, CL.cta + 0.15) });
    const c = cursorArc([[CL.cta + 0.6, W / 2 + 430, by + 250], [CL.click - 0.4, W / 2 + 130, by + bh / 2 + 8, 0.4], [CL.click + 0.7, W / 2 + 170, by + bh / 2 + 40]], [CL.click], t, CL.cta + 0.6, CFG.duration - 0.6);
    cursor(ctx, c.x, c.y, c);
  }
  ctx.restore();
}
const FRAGS = [["check", "Escribí la Ficha de estilo", 300, 200, 0.8], ["wave", "Kore · Enérgico", 1620, 240, 0.9], ["clipboard", "Plan aprobado", 270, 850, 0.95], ["zap", "Modo automático", 1640, 840, 0.8], ["image", "5 stills", 150, 520, 0.6], ["captions", "Subtítulos", 1790, 540, 0.6]];
function fragments(ctx, t) { FRAGS.forEach(([ic, l, x, y, d], i) => { const t0 = CL.land + 0.2 + i * (3 / FPS), k = enterK(t, t0), a = fadeIn(t, t0) * (1 - seg(t, CFG.duration - 0.6, CFG.duration)); chip(ctx, x + Math.cos(t * 0.33 + i * 2) * 8, y + Math.sin(t * 0.5 + i) * 6 + (1 - k) * 20, ic, l, (0.8 + 0.3 * d) * (0.9 + 0.1 * k), a * (0.3 + 0.45 * d), 0); }); }

const CALLOUTS = [
  { t0: CF.set + 0.25, t1: CF.close - 0.05, text: TX.callouts.voz, at: [POP.x + POP.w - 18, POP.y + 64 + 28], dx: 70, dy: -44 },
  { t0: CF.auto + 0.1, t1: CF.close, text: TX.callouts.auto, at: [POP.x + POP.w - 18, POP.y + 188 + 29], dx: 60, dy: 40 },
  { t0: CF.steps[1] + 0.2, t1: CF.flight[0] - 0.1, text: TX.callouts.cost, at: [SC.x + SC.w - 6, SC.y + 30], dx: 60, dy: 0 },
];

// ── audio: cada efecto en el cuadro de su acción ───────────────────────────────────────────────────
function cues() {
  const q = [], add = (role, t, extra = 0) => q.push({ role, t: +t.toFixed(4), db: extra });
  TX.tools.forEach((_, i) => add("pop", CH.cards + i * CH.cardStagger + 0.24));
  add("tick.crisp", CH.counter[1], -2);
  add("whoosh.short", CP.win + 0.22);
  CP.clicks.forEach((c) => { add("click", c); add("pop", c + 0.2, -3); });
  add("whoosh.long", (CP.wipe[0] + CP.wipe[1]) / 2 - 0.05);
  add("pop", CF.att + 0.15);
  let last = -1; const P = TX.prompt;
  for (let i = 0; i < P.length; i++) { const tc = lerp(CF.type[0], CF.type[1], TYPE[i + 1]); if (tc - last >= 0.095) { add(P[i] === " " ? "key.space" : "key", tc, -2); last = tc; } }
  add("click", CF.set); add("click", CF.auto); add("snap", CF.auto + 0.24, -2);
  add("swell", AURA.send.near + 0.55, -6); add("click.confirm", CF.send);
  add("whoosh.long", CF.fill[1] - 0.02); add("land.light", CF.reveal[0] + 0.2, -2);
  CF.steps.forEach((s) => add("tick", s + CF.stepDur));
  add("snap", CF.steps[4] - 0.05, -4);
  for (let i = 0; i < 5; i++) add("pop", CF.stills + i * (4 / FPS) + 0.12, -2);
  add("whoosh.short", (CF.flight[0] + CF.flight[1]) / 2, -2);
  add("land", CF.cardLand);
  add("click", CF.approve); add("bell", CF.loaded);
  add("whoosh.short", CY.deck + 0.15, -3); add("tock", CY.riffle[0] + 0.12); add("tock", CY.riffle[0] + 0.3); add("tock", CY.riffle[1] - 0.05);
  add("whoosh.long", (CY.deal[0] + CY.deal[1]) / 2);
  for (let i = 0; i < 4; i++) add("land.light", CY.deal[1] + i * CY.dealStagger - 0.2, -3);
  add("bell", CY.rendered, -1);
  add("whoosh.short", (CL.out[0] + CL.out[1]) / 2);
  add("hit", CL.land);
  add("land.light", CL.cta + 0.15, -3);
  add("swell", AURA.cta.near + 0.55, -8);
  add("click", CL.click);
  return q.sort((a, b) => a.t - b.t);
}

// ══════════════════════ composición del cuadro ══════════════════════════════════════════════════════
function drawFrame(ctx, t) {
  t = clamp(t, 0, DURATION - 1 / FPS);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.filter = "none";
  const cam = camAt(Math.min(t, CY.pull[1]));
  background(ctx, t, cam.x * cam.z * 0.25 + t * 6, cam.y * cam.z * 0.25);
  if (t < CY.pull[1] + 0.1) {
    const U = G.uctx; U.setTransform(1, 0, 0, 1, 0, 0); U.clearRect(0, 0, W, H); drawWorld(U, t, cam);
    let layer = G.ui; const sp = spotAt(t);
    if (sp) {
      const Cc = G.cctx; Cc.setTransform(1, 0, 0, 1, 0, 0); Cc.clearRect(0, 0, W, H); Cc.drawImage(G.ui, 0, 0);
      const [rx, ry, rw, rh] = sp.r, p = w2s(cam, rx, ry);
      Cc.save(); Cc.globalCompositeOperation = "source-atop"; Cc.fillStyle = C.dim + ((LIGHT ? 0.72 : 0.8) * sp.k).toFixed(3) + ")"; Cc.fillRect(0, 0, W, H); Cc.restore();
      const Mk = G.mctx, f6 = 1 / 6; Mk.setTransform(1, 0, 0, 1, 0, 0); Mk.clearRect(0, 0, W / 6, H / 6); Mk.filter = "blur(5px)"; Mk.fillStyle = "#fff";
      rr(Mk, p[0] * f6, p[1] * f6, rw * cam.z * f6, rh * cam.z * f6, 3 * cam.z); Mk.fill(); Mk.filter = "none";
      const X = G.xctx; X.setTransform(1, 0, 0, 1, 0, 0); X.globalCompositeOperation = "source-over"; X.clearRect(0, 0, W, H); X.drawImage(G.ui, 0, 0);
      X.globalCompositeOperation = "destination-in"; X.imageSmoothingEnabled = true; X.drawImage(G.mask, 0, 0, W, H); X.globalCompositeOperation = "source-over";
      Cc.drawImage(G.x, 0, 0); layer = G.comp;
    }
    warp(ctx, layer, cam, fadeIn(t, 0, 0.6));
    stillFlight(ctx, t, cam);
    if (t > 3.5 && t < 7.5) {
      const P0 = PWIN, c = cursorArc([[3.6, P0[0][0] - 200, P0[0][1] + 190], [CP.clicks[0] - 0.14, P0[0][0] - 60, P0[0][1] + 90, 0.14], [CP.clicks[1] - 0.14, P0[1][0] + 40, P0[1][1] + 170, 0.14], [CP.clicks[2] - 0.4, P0[2][0] + 40, P0[2][1] + 70, 0.4], [7.4, P0[2][0] + 160, P0[2][1] + 240]], CP.clicks, t, 3.6, 7.3);
      const q = S(cam, c.x, c.y); cursor(ctx, q[0], q[1], c);
    }
    if (t > CF.att && t < CF.send + 0.12) {
      const g = { set: [COMP.x + 332, COMP.y + 210], auto: [POP.x + 18 + (POP.w - 36) * 0.75, POP.y + 188 + 29], send: [COMP.x + COMP.w - 33, COMP.y + 210] };
      const c = cursorArc([[CF.type[1] - 0.2, 280, 260], [CF.set - 0.05, g.set[0], g.set[1] + 3, 0.15], [CF.auto - 0.05, g.auto[0], g.auto[1] + 3, 0.2], [CF.send - 0.45, g.send[0] + 2, g.send[1] + 3, 0.45], [CF.send + 0.6, g.send[0] + 40, g.send[1] + 50]], [CF.set, CF.auto, CF.send], t, CF.type[1] - 0.2, CF.send + 0.02);
      const q = S(cam, c.x, c.y); cursor(ctx, q[0], q[1], c);
    }
    if (t > CF.cardLand && t < CY.deck) {
      const ap = [PC.x + 66 + 48, PC.y + PC.h - 52 + 18];
      const c = cursorArc([[CF.cardLand + 0.3, PC.x + 540, PC.y + 520], [CF.approve - MO.hesitate - 0.05, ap[0] + 6, ap[1] + 6, MO.hesitate + 0.05], [CF.approve + 0.5, ap[0] + 220, ap[1] + 40]], [CF.approve], t, CF.cardLand + 0.3, CY.deck - 0.25);
      const q = S(cam, c.x, c.y); cursor(ctx, q[0], q[1], c);
    }
    CALLOUTS.forEach((c) => { if (t > c.t0 - 0.05 && t < c.t1 + 0.5) { const q = S(cam, c.at[0], c.at[1]); callout(ctx, t, c, q[0], q[1]); } });
    if (t > CF.cardLand - 0.05 && t < CF.headCOut + 0.5) { const q = S(cam, PC.x + PC.w - 150, PC.y); callout(ctx, t, { t0: CF.cardLand + 0.4, t1: CF.headCOut - 0.2, text: TX.callouts.plan, dx: 90, dy: -64, align: "right" }, q[0], q[1]); }
  }
  deckAct(ctx, t, camAt(CY.deck));
  if (t < CP.win + 0.5) headline(ctx, t, TX.hook, CH.head, CH.headOut);
  if (t > CP.head[0] - 0.1 && t < CP.headOut + 0.6) { const times = []; TX.problem.forEach((ph, i) => ph.split(" ").forEach((_, j) => times.push(CP.head[i] + j * (3 / FPS)))); headline(ctx, t, TX.problem.join(" "), null, CP.headOut, { times }); }
  if (t > CF.headA - 0.1 && t < CF.headAOut + 0.6) headline(ctx, t, TX.fixA, CF.headA, CF.headAOut);
  if (t > CF.headB - 0.1 && t < CF.headBOut + 0.6) headline(ctx, t, TX.fixB, CF.headB, CF.headBOut);
  if (t > CF.headC - 0.1 && t < CF.headCOut + 0.6) headline(ctx, t, TX.fixC, CF.headC, CF.headCOut);
  if (t > CY.head - 0.1 && t < CY.headOut + 0.6) { headline(ctx, t, TX.payoff, CY.head, CY.headOut, { underline: CY.deal[1] }); resultChips(ctx, t); }
  if (t > CL.out[0]) { fragments(ctx, t); logoAct(ctx, t); }
  sendThrough(ctx, t, camAt(CF.fill[0])); shapeWipe(ctx, t, CP.wipe[0], CP.wipe[1]); // las transiciones tapan también los titulares
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(G.vig, 0, 0);
  const fade = Math.max(1 - seg(t, 0, 0.3), seg(t, CL.fade[0], CL.fade[1] - 0.04));
  if (fade > 0) { ctx.globalAlpha = E.inOut(fade); ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}
// motion blur real: en los traslados rápidos se acumulan N subcuadros dentro del obturador
function draw(ctx, t) {
  if (!G.ready) throw new Error("llama a init() antes de draw()");
  const mb = CFG.t.blur.some(([a, b]) => t >= a && t <= b);
  if (!mb) return drawFrame(ctx, t);
  if (!G.acc) { G.acc = createCanvas(W, H); G.accx = G.acc.getContext("2d"); G.sub = createCanvas(W, H); G.subx = G.sub.getContext("2d"); }
  const N = CFG.t.blurN, sh = CFG.t.shutter / FPS;
  for (let k = 0; k < N; k++) { drawFrame(G.subx, t + (k / (N - 1) - 0.5) * sh); G.accx.globalAlpha = 1 / (k + 1); G.accx.drawImage(G.sub, 0, 0); }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(G.acc, 0, 0); ctx.restore();
}
const SCENES = CFG.scenes.map((s) => ({ id: s.id, start: s.start, end: s.end }));
module.exports = { W, H, FPS, DURATION, SCENES, draw, drawFrame, init, createCanvas, cues, CFG };
