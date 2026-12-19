# Render

## Pila

- `@napi-rs/canvas` del harness (`node_modules` de la raíz) + FFmpeg del PATH (o `FFMPEG`). Las fuentes van en `prototipo/fonts/` o en `TOUR_FONTS`. Registrá las fuentes con `GlobalFonts.registerFromPath` antes del primer cuadro: una fuente de respaldo es un bug.
- 1920×1080, **30 fps** (60 fps duplica el render; solo vale para piezas ≤ 30 s si se pide), H.264 crf 16–17, yuv420p; audio AAC 192 kbps.

## Pipeline (`prototipo/render.cjs`)

1. Cada **proceso hijo** renderiza un tramo de cuadros y lo codifica con su propio ffmpeg de un hilo; al final, concat sin recodificar. Tres procesos en una máquina compartida.
2. **Contrapresión:** no escribas al stdin de ffmpeg hasta que drene (`drain`).
3. `setImmediate` cada 10 cuadros y `gc()` (`node --expose-gc`): los buffers de `data()`/`getImageData()` se liberan solo al ceder el event loop.
4. En Linux, corré con `prlimit --as=6000000000`: una máquina compartida se cayó por memoria antes. En Windows, vigilá la memoria con 3 procesos.
5. Audio aparte (`prototipo/audio/mix-v5.cjs`) y unión final.

## Trampas medidas

- **`worker_threads` pierde ~8 MB por cuadro** con `@napi-rs/canvas` (ni `gc()` ni ceder el loop lo libera): usá procesos hijos, nunca workers.
- **`filter: blur()` de Skia cuesta ~100 ms por elemento:** pintá cada nivel de desenfoque una vez y reutilizá el sprite (de 1,5 s a 40 ms por cuadro en la escena del arco).
- **`clip("evenodd")` no funciona** en napi: para recortar un foco, usá una máscara (canvas aparte con `destination-in`).
- Desenfoque barato de fondo: reducir a 1/6 y ampliar (se ve algo pixelado en bordes de alto contraste).
- Perspectiva: malla de 16×9 celdas sobre la capa de la UI a resolución del cuadro (al doble es más nítido y más caro); por encima de ~9° el texto se ablanda.
- Foco con scrim: el scrim se pinta con `source-atop` sobre la capa de UI y el elemento enfocado se recorta con una máscara suave (`destination-in`) en un canvas aparte.

## Costos de referencia (v5, una máquina compartida)

| Cuadro | ms |
|---|---|
| UI con perspectiva y foco | ~93 |
| Con motion blur ×6 | ~390 |
| Tipografía y logo | ~22–30 |
| Render total de 30 s con 3 procesos | ~59 s + ~11 s de audio |

## Índice de helpers en `prototipo/film-v5.cjs`

| Helper | Qué hace |
|---|---|
| `bezier`, `E`, `keys` | curvas CSS por Newton y keyframes con easing |
| `kinetic`, `headline`, `leftBlock` | tipografía cinética |
| `ICON`, `icon`, `iconTrim`, `iconMorph`, `gearSpin`, `scissorsCut`, `waveBars`, `recDot` | íconos lucide como Path2D y sus animaciones |
| `cursor`, `cursorArc` | cursor en arco con dudas y clics |
| `blob`, `aura`, `auraK`, `btnFx` | aura de color y coreografía del botón |
| `warp`, `tri`, `tiltPt` | malla de perspectiva |
| `camAt`, `CAMK`, `spotAt`, `SPOTS` | cámara por keyframes y foco con scrim |
| `shapeWipe`, `sendThrough`, `sendMorph`, `stillFlight`, `deckAct`, `logoAct` | transiciones |
| `callout`, `toast`, `chip`, `chipSprite` | etiquetas, avisos y fichas cacheadas |
| `homeWindow`, `popover`, `stepsCard`, `planCard`, `windowFrame`, `problemWorld`, `hookWorld` | piezas de UI de ia-academy |
| `cues` | eventos con su cuadro, para el sonido |

Para un video nuevo, partí de `film-v5.cjs` y `config-v5.cjs` directamente: `film-v5.cjs` es autónomo (en el proyecto original se ensamblaba desde versiones previas que no forman parte de este repo).
