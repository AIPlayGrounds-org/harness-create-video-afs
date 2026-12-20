# Cómo funciona el harness

Este documento es el mapa para quien llega al repositorio. El [README](README.md) explica cómo usarlo; aquí se explica cómo está construido.

## Tres rutas, una puerta de entrada

El agente (Claude Code o Codex) siempre empieza con la skill `reel-director`. Su paso 0 elige una de tres rutas:

```mermaid
flowchart LR
  P[Pedido de la persona] --> D{reel-director<br/>paso 0}
  D -->|reel vertical| R[Ruta reel<br/>CLI npm run reel + HyperFrames]
  D -->|lanzamiento / tour de SaaS| T[Ruta tour de producto<br/>Canvas 2D cuadro a cuadro]
  D -->|este video con mi persona o producto| O[Ruta Omni<br/>edición en Vertex AI]
  O -. toma final como plano .-> R
  T -. recorte como medio .-> R
```

| Ruta | Dónde vive | Motor |
|---|---|---|
| Reel | `src/` (CLI) + [`skills/reel-director/`](skills/reel-director/WORKFLOW.md) | HyperFrames, GSAP, @napi-rs/canvas para recursos |
| Tour de producto | [`skills/video-tour-de-producto/`](skills/video-tour-de-producto/WORKFLOW.md) | @napi-rs/canvas + FFmpeg |
| Omni | [`skills/video-omni/`](skills/video-omni/WORKFLOW.md) | Gemini Omni y Nano Banana en Vertex AI + FFmpeg |

La comparación completa y cómo agregar una ruta están en [`skills/README.md`](skills/README.md). Por qué las rutas son skills y no comandos: [ADR-0005](docs/adr/0005-rutas-de-video-como-skills.md).

## La ruta reel, etapa por etapa

```mermaid
flowchart LR
  J[storyboard.json] -->|storyboard / review-start| H[storyboard.html<br/>+ vista de revisión]
  H -->|approve| A[approval.json]
  A -->|produce| C[index.html<br/>composición HyperFrames]
  C -->|studio| C
  C -->|check| Q[qa.json]
  Q -->|render| M[renders/reel.mp4<br/>+ reel.srt]
```

Son las mismas cuatro etapas que agrupa `npm run reel -- --help` y que nombra la cabecera de cada módulo.

1. **Preparar.** `init` crea un proyecto de práctica desde Pulso. `reference` extrae una hoja de fotogramas si hay video de referencia.
2. **Storyboard y revisión.** El agente escribe `storyboard.json` siguiendo [el contrato](docs/storyboard.md). `storyboard` lo valida y genera `storyboard.html`, con los recursos dibujados en Canvas. `review-start` levanta un servidor local con el storyboard y el panel de locución. La aprobación guarda el hash del storyboard ([ADR-0004](docs/adr/0004-storyboard-aprobado-antes-de-producir.md)).
3. **Composición.** `produce` crea o actualiza `index.html` y copia a `assets/` los archivos del runtime (CSS, GSAP, `motion.js`). Desde ahí, la composición es la fuente del montaje y los cambios hechos en Studio se conservan ([ADR-0003](docs/adr/0003-html-como-fuente-de-la-composicion.md)).
4. **Verificación y exportación.** `check` abre la composición en Chrome y mide la zona segura, los tiempos y los recursos. `render` exporta con HyperFrames.

## Mapa de `src/`

Cada archivo empieza con una línea que dice qué hace y dónde corre: **Node** (CLI y servidor), **Navegador** (se incrusta en la vista de revisión), **Composición** (se copia junto al reel) o **Python**.

| Carpeta | Etapa | Archivos |
|---|---|---|
| `src/cli.mjs` | Todas | Punto de entrada de `npm run reel`: una tabla de comandos que valida los argumentos y llama al módulo de cada etapa. No contiene lógica propia. |
| `src/core/` | Compartido | `project.mjs` (rutas, escritura atómica, `readStoryboard` con validación, `approved`), `process.mjs` (FFmpeg, HyperFrames), `palette.mjs` (contraste), `doctor.mjs` (comprobación del entorno). |
| `src/prepare/` | 1 | `init.mjs` (proyecto de práctica desde Pulso), `reference.mjs` (hoja de fotogramas del video de referencia). |
| `src/storyboard/` | 2 | `page.mjs` (`writeStoryboard`: genera `storyboard.html`), `approval.mjs` (`approveRevision`), `visuals.mjs` (recursos en Canvas), `storyboard.browser.js` y CSS de la vista. `desk.*` son los estilos de la mesa de revisión; `desk.generated.css` sale de `npm run build:desk`: no lo edites a mano. |
| `src/review/` | 2 | `server.mjs` (servidor local), `start.mjs` (lo levanta en segundo plano), `voice-panel.*` (panel de locución: API, marcado y script de navegador). |
| `src/composition/` | 3–4 | `produce.mjs` (crea `index.html`), `studio.mjs` (abre Studio), `variant.mjs`, `qa.mjs` (mediciones en Chrome) y `render.mjs` (`check` y `render`). `runtime/` se copia dentro de cada reel. |
| `src/voice/` | Transversal | `narration.mjs` (demo, Kokoro, WAV, VoiceStudio y SRT), `voicestudio.mjs` (cliente de VoiceStudio), `kokoro.py` (síntesis local). |
| `schemas/` | 2 | `storyboard.schema.json`: el contrato formal de `storyboard.json`. |
| `test/` | Todas | Una prueba por etapa (`core`, `storyboard`, `composition`, `voice`, `cli`). Cada prueba describe en su nombre el comportamiento que garantiza; leerlas es una forma rápida de entender qué promete cada módulo. |

## Qué hay en un proyecto de reel

`projects/<nombre>/` no se versiona. Después de un recorrido completo contiene:

| Archivo | Lo crea | Qué es |
|---|---|---|
| `storyboard.json` | El agente o `init` | El plan. Su hash identifica la revisión. |
| `storyboard.html`, `review/` | `storyboard` | La vista que se revisa y sus recursos por revisión. |
| `approval.json` | `approve` o la vista | La revisión aprobada y cuándo. |
| `index.html`, `assets/` | `produce` | La composición editable y sus medios. |
| `qa.json` | `check` | Problemas y avisos de la verificación. |
| `renders/reel.mp4`, `renders/reel.srt` | `render` | La exportación final. |
| `.harness/`, `.hyperframes/` | El harness y HyperFrames | Estado interno (servidores, historial). No se edita. |

## Dónde está cada cosa

| Necesitas… | Mira |
|---|---|
| Usar el harness | [README.md](README.md) |
| El vocabulario (escena, gancho, variante, revisión…) | [GLOSSARY.md](GLOSSARY.md) |
| Los campos de `storyboard.json` | [docs/storyboard.md](docs/storyboard.md) |
| Por qué está construido así | [docs/adr/](docs/adr/README.md) |
| Las rutas de video y cómo agregar una | [skills/README.md](skills/README.md) |
| Contribuir o mantener el repo | [CONTRIBUTING.md](CONTRIBUTING.md) |
