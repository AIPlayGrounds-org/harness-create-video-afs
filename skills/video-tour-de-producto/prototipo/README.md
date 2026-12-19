# Prototipo v5 (implementación de referencia)

Código del video de lanzamiento v5 del producto de ejemplo: 30 s, 1920 × 1080, tema claro Avena, con sonido. Es un prototipo con posiciones fijas y datos de ejemplo. Sirve como fuente de patrones y helpers para un video nuevo, no como componente reutilizable.

| Archivo | Qué hace |
|---|---|
| `film-v5.cjs` | Motor y escenas: `draw(ctx, t)` dibuja cualquier cuadro sin estado entre cuadros. Índice de helpers en `../references/render.md`. |
| `config-v5.cjs` | Textos, cifras, tiempos, colores, ventanas de motion blur y audio. Es lo primero que se toca en una revisión. |
| `render.cjs` | Stills, hoja de contacto, benchmark y video por procesos hijos. |
| `audio/mix-v5.cjs` | Ubica los efectos en su cuadro, mezcla con la cama, normaliza a −14 LUFS y une el audio al video. |
| `audio/music-v4.cjs` | Cama musical sintetizada por código. |
| `tools/gen-stills.cjs` | Genera los stills de `assets/` con el runtime Canvas del producto de ejemplo (requiere `CANVAS_RUNTIME`). |

## Ejecutarlo desde el harness

Usa el `@napi-rs/canvas` del harness (`npm ci` en la raíz) y el FFmpeg del PATH. Desde esta carpeta:

```sh
FILM=film-v5.cjs node render.cjs still 2 10 22 28          # cuadros sueltos → out/stills/
FILM=film-v5.cjs node render.cjs sheet --n 4               # hoja de contacto → out/sheet.jpg
FILM=film-v5.cjs node --expose-gc render.cjs video --workers 3 --out out/v5.mp4
node audio/mix-v5.cjs out/v5.mp4 out/v5-final.mp4          # requiere el banco de efectos
```

En PowerShell, define antes la variable con `$env:FILM = "film-v5.cjs"`. En Linux, antepone `prlimit --as=6000000000` al render de video para limitar la memoria.

## Binarios que no están en el repo

Git ignora estas carpetas (ver `.gitignore`). Sin ellas el prototipo **igual renderiza**, con estos sustitutos:

| Carpeta o variable | Contenido | Si falta |
|---|---|---|
| `assets/` | Stills `rt-<escena>-<formato>.png` del producto | Se dibuja un marcador con el nombre del archivo esperado. |
| `fonts/` o `TOUR_FONTS` | `Geist-{Regular,Medium,SemiBold,Bold}.ttf`, `GeistMono-*.ttf` y `YoungSerif-Regular.ttf` (todas OFL) | Se usa una fuente de respaldo y se avisa por consola. No entregues un video así. |
| `sfx/` o `TOUR_SFX` | Banco de efectos: `sfx-bank.json` y `v1/` | `audio/mix-v5.cjs` no puede mezclar. |
| `FFMPEG` | Ruta a FFmpeg | Se usa el del PATH. |
| `CANVAS_FILM_DEPS` | Carpeta alternativa con su propio `node_modules/@napi-rs/canvas` (y `geist`) | Se usa el del harness. |

Para otro producto, reemplaza `assets/` por capturas o stills propios con los mismos nombres, y `config-v5.cjs` por los textos y tokens de ese producto.
