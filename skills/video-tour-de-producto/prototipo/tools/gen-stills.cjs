// Stills del video de ejemplo generados con el runtime Canvas del producto de ejemplo (catálogo y documento de
// muestra), en los cuatro formatos. Salida: assets/rt-<escena>-<formato>.png
// Requiere CANVAS_RUNTIME: la carpeta del paquete canvas-runtime de ese producto (no incluido en este repo).
// Para otro producto, reemplaza este script por capturas o stills propios con los mismos nombres.
const path = require("path"), fs = require("fs");
const PKG = process.env.CANVAS_RUNTIME;
if (!PKG) { console.error("Falta CANVAS_RUNTIME: ruta al paquete canvas-runtime del producto."); process.exit(1); }
const rt = require(path.join(PKG, "src", "index.cjs"));
const OUT = path.join(__dirname, "..", "assets");
const FMT = { "16x9": [1920, 1080], "9x16": [1080, 1920], "4x5": [1080, 1350], "1x1": [1080, 1080] };
(async () => {
  const docs0 = JSON.parse(fs.readFileSync(path.join(PKG, "fixtures/xertica-ai/muestra.json"), "utf8"));
  const brand = JSON.parse(fs.readFileSync(path.join(PKG, "fixtures/v1/brand.json"), "utf8"));
  const dir = rt.baseCatalogDir("xertica-ai");
  const components = Object.fromEntries(fs.readdirSync(dir).filter((f) => f.endsWith(".cjs")).map((f) => { const c = rt.loadComponentFile(path.join(dir, f)); return [c.name, c]; }));
  const clean = (o) => JSON.parse(JSON.stringify(o).replace(/Cifras de EJEMPLO: mide las tuyas en el piloto./g, "Cifras del piloto: mide las tuyas.").replace(/EJEMPLO · /g, "").replace(/EJEMPLO: /g, ""));
  for (const [fk, [w, h]] of Object.entries(FMT)) {
    const docs = clean(docs0).map((d) => ({ ...d, canvas: { ...d.canvas, width: w, height: h } }));
    const only = fk === "16x9" ? docs : docs.slice(0, 1);
    const r = await rt.createRenderer(only, { components, brand, assets: { [brand.logo]: fs.readFileSync(path.join(PKG, "fixtures/xertica-wordmark.png")) } });
    r.scenes.forEach((s, i) => { r.draw(i, 0.92 * s.duration); const f = path.join(OUT, `rt-${s.component}-${fk}.png`); fs.writeFileSync(f, r.canvas.encodeSync("png")); console.log(f); });
  }
})().catch((e) => { console.error(e); process.exit(1); });
