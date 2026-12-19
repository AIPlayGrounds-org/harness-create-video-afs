# El contrato de `storyboard.json`

`storyboard.json` es la fuente del plan de un reel: el agente lo escribe, la vista de revisión lo muestra y la aprobación queda atada a su hash. El esquema formal está en [`schemas/storyboard.schema.json`](../schemas/storyboard.schema.json) y lo valida `src/core/project.mjs` cada vez que un comando lo lee. Un ejemplo completo y válido es [`examples/pulso/storyboard.json`](../examples/pulso/storyboard.json).

Esta página explica qué significa cada campo. Si cambias el esquema, actualiza también esta tabla.

## Raíz

| Campo | Obligatorio | Qué es |
|---|---|---|
| `version` | sí | Siempre `1`. |
| `title` | sí | Título del reel, visible en la revisión. |
| `brief` | sí | El encargo: a quién va y qué propone (ver abajo). |
| `brand` | sí | Paleta y tipografía que usan el storyboard y la composición. |
| `format` | sí | Fijo en el taller: `720 × 1280` a `30` fps (vertical). |
| `scenes` | sí | Entre 1 y 12 escenas, en orden. |
| `music` | no | Descripción de la cama musical. |

## `brief`

| Campo | Obligatorio | Qué es |
|---|---|---|
| `audience` | sí | Público del reel. |
| `goal` | sí | Qué demuestra o consigue. |
| `platform` | sí | Dónde se publica. |
| `cta` | sí | Acción que se le pide al espectador. |
| `assumptions` | no | Supuestos reversibles que el agente declaró en la entrevista. |
| `reference` | no | Video de referencia: `path`, `start`, `end` (segundos), `traits` (qué se toma de él) y `rights` (`propio`, `autorizado` o `inspiracion`). `sheet` lo rellena `npm run reel -- reference` con la hoja de fotogramas. |

## `brand`

| Campo | Qué es |
|---|---|
| `name` | Nombre de la marca. |
| `style` | Dirección visual en una frase. |
| `typeface` | Familia tipográfica de los titulares. Usa una fuente instalada para que la previsualización sea fiel. |
| `background`, `foreground`, `accent` | Colores `#rrggbb`. `src/core/palette.mjs` corrige el contraste si hace falta. |

Todos los campos de `brand` son obligatorios.

## `scenes[]`

| Campo | Obligatorio | Qué es |
|---|---|---|
| `id` | sí | Identificador en minúsculas (`gancho`, `prueba`, `cta`). Lo usan `voice-import` y los nombres de recursos. |
| `role` | sí | Función narrativa (gancho, prueba visual, llamada a la acción…). |
| `duration` | sí | Segundos, de 1 a 30. |
| `headline` | sí | Texto en pantalla, hasta 96 caracteres. |
| `narration` | sí | Texto hablado, hasta 350 caracteres. Puede estar vacío si `voice.mode` es `none`. |
| `intent`, `motion`, `transition`, `sound` | sí | Dirección de la escena en lenguaje natural. Se muestran en la revisión. |
| `visual` | sí | Medio de la escena (ver abajo). |
| `voice` | sí | Origen de la narración (ver abajo). |

### `visual`

| Campo | Qué es |
|---|---|
| `kind` | `graphic` (lo dibuja el harness), `image` o `video` (archivo local). |
| `label` | Descripción del medio; en `graphic` tipográfico es el texto que se compone. |
| `path` | Ruta local del medio para `image` y `video`, relativa al proyecto. |
| `treatment` | Solo `graphic`: `typographic` (idea verbal) o `chart` (datos ilustrativos). |
| `framing` | `headline-first` (por defecto), `media-first` (el medio antes del titular) o `full-bleed`. |

### `voice`

| `mode` | Cuándo se usa | Campos extra |
|---|---|---|
| `demo` | Solo con el guion exacto de Pulso: usa los WAV de `examples/pulso/audio/`. | — |
| `kokoro` | Guion nuevo sintetizado en local con Kokoro ONNX. | `speaker` (por defecto `ef_dora`). |
| `wav` | Voz propia o de VoiceStudio importada con `voice-import` o desde el panel de locución. | `path`, `transcript`, `captions` (SRT opcional). |
| `none` | Escena sin narración. | — |

## Qué invalida una aprobación

La aprobación (`approval.json`) guarda el hash SHA-256 de `storyboard.json` completo. Cualquier cambio en el archivo (guion, marca, orden, duraciones, medios, voz) produce otra revisión, y `produce` exige aprobarla de nuevo. Los ajustes visuales hechos después en HyperFrames Studio viven en `index.html` y no tocan el storyboard ([ADR-0003](adr/0003-html-como-fuente-de-la-composicion.md), [ADR-0004](adr/0004-storyboard-aprobado-antes-de-producir.md)).
