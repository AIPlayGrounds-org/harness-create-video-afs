// Configuración de la v5: textos, cifras, tiempos y colores en un solo lugar (una revisión = una línea).
// Los tiempos están en segundos a 30 fps (cuadro = segundo × 30) y siguen storyboard-v4.md (mismo storyboard base) con los ajustes de la v5.
"use strict";
module.exports = {
  fps: 30, duration: 30, theme: "light",
  scenes: [
    { id: "gancho", fn: "hook", start: 0, end: 3 },
    { id: "problema", fn: "problem", start: 3, end: 8 },
    { id: "producto", fn: "fix", start: 8, end: 19 },
    { id: "resultado", fn: "payoff", start: 19, end: 25 },
    { id: "logo", fn: "logo", start: 25, end: 30 },
  ],
  message: "Le cuentas al Autor qué quieres enseñar y tienes un video listo para publicar, sin editar.",

  copy: {
    hook: "Hacer un curso en video hoy",
    hookCounter: "Herramientas abiertas",
    tools: [["pen", "Guion_v7.docx"], ["video", "grabacion_FINAL.mov"], ["scissors", "Línea de tiempo"], ["wave", "Voz en off"], ["music", "Música"], ["clipboard", "Revisión #4"]],
    problem: ["Guion.", "Grabación.", "Edición.", "Otra vez."],
    problemToasts: ["Cambiar la intro", "Toma 7", "Exportando… 12 %"],
    fixA: "Ahora se lo pides al Autor.",
    fixB: "El Autor trabaja solo.",
    fixC: "Nada se gasta sin tu sí.",
    payoff: "Listo para cada pantalla.",
    payoffCounter: "formatos listos",
    tagline: "Tú diriges. El Autor lo produce.",
    cta: "Crea tu primer video",
    ctaSub: "Entra con tu cuenta de Google de Xertica",
    greeting: "¿Qué video creamos hoy?",
    prompt: "Haz un video de 60 s sobre nuestro agente de atención al cliente.",
    project: "Agente de atención al cliente",
    steps: [["Analicé tu video de referencia", "14.2s", 0.06], ["Escribí la Ficha de estilo", "9.8s", 0.04], ["Leí sobre agentes de atención", "11.3s", 0.05], ["Escribí el guion de 5 escenas", "7.6s", 0.03], ["Rendericé 5 stills", "21.7s", 0.13]],
    planTitle: "Revisa el plan",
    planLine1: "5 escenas · 60 s · 16:9 · Modo automático",
    planLine2: "Si apruebas, el Autor produce voz, música y render.",
    planRows: [["sparkles", "Estilo", "Ficha de estilo de tu referencia"], ["music", "Música", "Electrónica suave · con ducking"], ["wave", "Voz", "Kore · Enérgico · subtítulos"]],
    approved: "Plan aprobado · el Autor sigue con la producción",
    rendered: "Render listo · 1:00",
    payoffSub: "Un guion, cuatro formatos, sin editar.",
    callouts: { voz: "Voz + Tono", auto: "Modo automático", cost: "Costo en cada paso", plan: "Tarjeta del plan: nada se gasta sin tu sí" },
  },
  numbers: { tools: 6, planCost: 3.1, formats: 4 },

  // tiempos (s). Cada bloque es su escena del storyboard.
  t: {
    hook: { head: 0.25, headOut: 2.7, cards: 0.6, cardStagger: 4 / 30, counter: [0.65, 1.65] },
    problem: { win: 3.0, winStart: 3.15, winStagger: 3 / 30, head: [3.35, 4.35, 5.35, 5.85], headOut: 7.5, clicks: [4.05, 5.35, 6.65], out: 7.55, wipe: [7.5, 8.35] },
    fix: {
      home: 7.9, headA: 8.45, headAOut: 12.15, att: 8.75, type: [9.05, 10.45], set: 10.65, auto: 11.35, close: 12.05, send: 12.5,
      morph: [12.55, 13.5], fill: [12.55, 12.95], reveal: [12.95, 13.5], headB: 13.5, headBOut: 15.95, steps: [13.65, 14.1, 14.55, 15.0, 15.45], stepDur: 0.38, stills: 15.85,
      flight: [16.45, 17.2], card: 16.55, cardLand: 17.0, cost: [17.0, 18.0], headC: 17.2, headCOut: 18.85, approve: 18.3, loaded: 18.65,
    },
    payoff: { deck: 18.95, riffle: [19.25, 19.75], deal: [19.75, 20.45], dealStagger: 3 / 30, counter: [20.5, 21.5], head: 20.1, headOut: 24.7, prod: [18.9, 21.7], rendered: 21.8, pull: [18.95, 19.4], grow: [19.75, 20.45], frames: 19.75, frameStagger: 3 / 30 },
    logo: { out: [24.95, 25.75], land: 25.75, draw: 25.8, word: 26.4, tag: 26.95, cta: 27.55, near: 28.3, click: 29.0, fade: [29.45, 30.0] },
    blur: [[16.5, 17.15], [19.75, 20.45], [24.95, 25.7]], blurN: 6, shutter: 0.45,
  },
  // movimiento (reglas de la v4)
  motion: { enter: 0.5, exitRatio: 0.6, overshoot: [0.34, 1.56, 0.64, 1], ui: [0.2, 0.7, 0.2, 1], clickFrames: 4, arc: 0.15, hesitate: 0.35 },

  // tokens del design system del producto de ejemplo (paleta Avena)
  colors: {
    light: {
      bg: "#fcfcf8", panel: "#f7f7f2", card: "#ffffff", popover: "#ffffff", raised: "#ffffff", strong: "#eaebe5", sunken: "#f2f2ec",
      line: "#e6e6df", lineStrong: "#d5d5d2", ink: "#292929", body: "#4e4d4b", muted: "#66665f", placeholder: "#8a8a82",
      primary: "#434625", primaryHover: "#313225", onPrimary: "#fcfcf8", brand: "#788c15", brand2: "#4a5a00", brandSoft: "#f2f6e1",
      success: "#3f6b00", successSoft: "#eef4dc", stageScenes: "#9fc9a2", stageScript: "#dfa88f", danger: "#c42b4f",
      logoA: "#434625", logoB: "#5b6f00", logoFg: "#fcfcf8", logoDot: "#d1e043",
      grid: "rgba(41,41,41,0.06)", glow: "#d1e043", glowA: 0.16, shadow: "rgba(60,60,40,.16)", callBg: "rgba(255,255,255,.97)", dim: "rgba(252,252,248,", chipBg: "#ffffff", chipLine: "#e2e2da",
    },
    dark: {
      bg: "#000000", panel: "#0a0a0a", card: "#0a0a0a", popover: "#111111", raised: "#111111", strong: "#1a1a1a", sunken: "#141414",
      line: "#1f1f1f", lineStrong: "#2e2e2e", ink: "#ededed", body: "#d4d4d4", muted: "#a1a1a1", placeholder: "#6e6e6e",
      primary: "#d1e043", primaryHover: "#e0ec6a", onPrimary: "#20210f", brand: "#d1e043", brand2: "#d1e043", brandSoft: "#1d2208",
      success: "#3fd68a", successSoft: "#0b2117", stageScenes: "#9fc9a2", stageScript: "#dfa88f", danger: "#ff6b81",
      logoA: "#d1e043", logoB: "#b2c248", logoFg: "#20210f", logoDot: "#20210f",
      grid: "rgba(255,255,255,0.045)", glow: "#d1e043", glowA: 0.07, shadow: "rgba(0,0,0,.7)", callBg: "rgba(14,14,14,.94)", dim: "rgba(0,0,0,", chipBg: "#0c0c0c", chipLine: "#232323",
    },
  },
  // audio: rol del banco → nivel extra (dB) sobre el del kit, y mezcla
  audio: { kit: "producto", musicDb: -20, duckMs: [40, 260], lufs: -14, truePeak: -1.0, keyEvery: 3 },
};
