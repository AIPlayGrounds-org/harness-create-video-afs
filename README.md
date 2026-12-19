# Harness de video de AI Playgrounds

Taller de AI for Software para crear videos desde un guion con Claude Code o Codex. El agente prepara un storyboard web con escenas, tiempos y locución. Al aprobarlo puedes editar la composición en HyperFrames Studio y exportar el MP4 con sus subtítulos. La demo Pulso dura 23 segundos y trae los recursos para probar el flujo en Windows.

## Tres rutas de video

| Ruta | Para qué | Cómo se ejecuta |
|---|---|---|
| **Reel** | Reel vertical corto con locución, editable en HyperFrames Studio. Es la ruta base del taller: local y sin APIs de pago. | `npm run reel -- …` (esta guía) |
| **Tour de producto** | Video de lanzamiento o tour de un producto de software en horizontal, con la interfaz animada como protagonista. | Skill [`video-tour-de-producto`](skills/video-tour-de-producto/WORKFLOW.md) |
| **Omni** | Rehacer un video de referencia con otra persona, ropa o producto, conservando su cámara y su ritmo. Usa APIs de pago de Google Cloud. | Skill [`video-omni`](skills/video-omni/WORKFLOW.md) |

No hace falta elegir de antemano: `/reel-director` pregunta qué necesitas y deriva a la ruta que corresponde. Comparación completa en [skills/README.md](skills/README.md).

## Mapa del repositorio

| Necesitas… | Mira |
|---|---|
| Cómo está construido (etapas, módulos, archivos de un proyecto) | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Los campos de `storyboard.json` | [docs/storyboard.md](docs/storyboard.md) |
| El vocabulario del taller | [GLOSSARY.md](GLOSSARY.md) |
| Por qué se decidió cada cosa | [docs/adr/](docs/adr/README.md) |
| Cambiar el código o mantener el repo | [CONTRIBUTING.md](CONTRIBUTING.md) |

## Preparación

Usa Node.js 22.19 o posterior (la versión exacta está en `.nvmrc`), Chrome o Chromium, y FFmpeg con FFprobe en el PATH. Instala las dependencias desde esta carpeta.

```sh
npm ci
npm run reel -- doctor
```

`doctor` avisa si tu Node es anterior al requerido. Los ejemplos usan `npm`. En PowerShell, si la política de ejecución bloquea `npm.ps1`, escribe `npm.cmd` en su lugar: el agente lo hace así en Windows.

Si el navegador vive en otra ruta, define `REEL_CHROME` con la ruta al ejecutable. Chrome necesita poder iniciar un proceso local y crear un perfil temporal para la comprobación visual y el render.

En Windows el harness da prioridad al Chrome Headless Shell que HyperFrames ya tiene en su caché para renderizar. `npm run reel -- doctor` indica el ejecutable elegido. Puedes fijar otro con `REEL_RENDER_CHROME`.

## Demo Pulso

```sh
npm run reel -- init projects/pulso
npm run reel -- review-start projects/pulso
```

Abre la URL local que imprime `review-start`. Elige una escena, revisa el encuadre y escucha la locución. El botón **Aprobar storyboard y preparar montaje** prepara el HTML y abre el acceso a Studio. Si prefieres hacer ese paso desde la terminal, usa la revisión que muestra la página.

```sh
npm run reel -- approve projects/pulso <revision-del-storyboard>
npm run reel -- produce projects/pulso
npm run reel -- studio projects/pulso
```

En Studio, selecciona una capa para cambiar texto, color, posición o medio. Ajusta el tiempo del clip en la línea de tiempo. Los cambios se guardan en `index.html`. Desde otra terminal, comprueba y exporta.

```sh
npm run reel -- check projects/pulso
npm run reel -- render projects/pulso
npm run reel -- variant projects/pulso projects/pulso-b
npm run reel -- studio projects/pulso-b 3003
```

Edita el gancho de la variante y exporta con `render projects/pulso-b`. El resultado se guarda en `renders/reel.mp4` y `renders/reel.srt` dentro de cada proyecto. La demo incluye voz, una cama y efectos creados para el ejemplo. Los datos que aparecen en pantalla son ficticios.

También puedes abrir la dirección que imprime `npm run reel -- review projects/pulso` y pulsar **Duplicar como variante** después de producir. La vista indica dónde quedó la copia.

La skill del agente ejecuta `npm.cmd run reel -- review-start projects/pulso` para levantarte una URL local automáticamente. Desde esa vista puedes elegir locuciones y pulsar **Aprobar storyboard y preparar montaje**. El harness prepara el HTML e inicia HyperFrames Studio.

## Iniciar un video con un agente

Abre esta carpeta como proyecto. En Claude Code usa `/reel-director`. En Codex menciona `$reel-director`. El agente primero confirma la ruta (reel, tour de producto u Omni) y luego sigue el flujo de esa ruta. También puedes pedir «usa la skill reel-director para crear un reel en modo rápido» o elegir el modo dirigido para revisar las decisiones en varias rondas.

Para personalizar la demo a mano, edita `storyboard.json` (campos explicados en [docs/storyboard.md](docs/storyboard.md)). Ejecuta `storyboard` y vuelve a aprobar si cambian la marca, el guion, el orden o los tiempos del plan. El HTML conserva los cambios visuales hechos durante la edición. Si un cambio del storyboard modifica el mismo campo, aplica el nuevo valor aprobado.

El storyboard toma su paleta y la tipografía de los titulares de `brand`. Cada escena puede usar `visual.framing: "media-first"` para mostrar el medio antes del titular o conservar el encuadre habitual. En gráficos generados, `visual.treatment: "typographic"` compone el texto de `visual.label` con la marca. `"chart"` muestra datos ilustrativos. Usa una fuente instalada en Windows para previsualizarla fielmente.

## Narración

La voz de la demo ya está incluida. Para generar guiones nuevos, crea el entorno Python y usa el modo `kokoro`.

```powershell
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
```

En macOS o Linux usa `.venv/bin/python`. Coloca `kokoro-v1.0.onnx` y `voices-v1.0.bin` de la [publicación oficial de Kokoro ONNX](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) en `models/`. El guion se sintetiza en español con `ef_dora` por defecto. Las variables `REEL_PYTHON` y `REEL_MODELS` permiten usar otros directorios locales.

Para importar voz grabada o creada en [VoiceStudio](https://github.com/debpalash/VoiceStudio), usa el texto de narración de la escena y exporta un WAV por escena. Confirma que la pista lee ese guion y ejecuta el comando con el ID de la escena.

```powershell
npm.cmd run reel -- voice-import projects/mi-reel gancho "C:\ruta\gancho.wav"
```

Puedes pasar un SRT como último argumento. Sus tiempos empiezan desde cero en esa escena. El harness verifica que el WAV cabe, copia los recursos, actualiza el storyboard y permite escuchar la pista importada. Aprueba la revisión nueva antes de ejecutar `produce`. Las marcas de tiempo inferidas son orientativas. Revisa la sincronía antes de entregar.

Con VoiceStudio abierto y un motor compatible con español seleccionado, también puedes generar una locución desde el harness. El comando usa la [API de escritorio](https://voicestudio.sh/docs/api-reference/audio) en el puerto local 3900. El último argumento es opcional y acepta el ID de un perfil de VoiceStudio.

```powershell
npm.cmd run reel -- voice-voicestudio projects/mi-reel gancho
```

La ruta por archivo sigue disponible para elegir o retocar la toma en VoiceStudio antes de importarla.

El panel de locución de la vista local permite grabar o subir una muestra, guardarla como perfil de VoiceStudio, generar y comparar tomas por escena y usar la elegida. Se conecta al puerto 3900. Al abrir la vista, el harness intenta arrancar VoiceStudio si encuentra su ejecutable. Define `REEL_VOICESTUDIO_EXE` si la aplicación está en una ruta distinta. Con un contenedor ya creado, puedes usar `REEL_VOICESTUDIO_CONTAINER` y `REEL_VOICESTUDIO_API_KEY` para arrancarlo y conectarte a su API publicada en loopback.

## Video de referencia y planos generativos

Copia un MP4 a `assets/` y declara `brief.reference` con `path`, `start`, `end`, `traits` y `rights`. `npm run reel -- reference <proyecto>` añade al storyboard una muestra de 12 fotogramas del tramo. [reanimate](https://github.com/NiazMorshed2007/reanimate) amplía el análisis de movimiento cuando está disponible. Su repositorio documenta Windows como plataforma sin probar.

Para componer un plano propio, configura `visual.kind` como `video` e indica su ruta local en `visual.path`. Puedes usar una toma final de la [ruta Omni](skills/video-omni/WORKFLOW.md), un recorte del [tour de producto](skills/video-tour-de-producto/WORKFLOW.md) o un plano creado en una sesión externa de ComfyUI con [Open Higgsfield Skills](https://github.com/mojomast/open-higgsfield-skills) y describir su procedencia. El recorrido base funciona en CPU con los recursos de Pulso.
