# Mantener el harness

Notas para quien cambia el código o la documentación. Para usar el harness, ve al [README](README.md). Para entender cómo está construido, ve a [ARCHITECTURE.md](ARCHITECTURE.md).

## Qué se versiona

Esta carpeta es la raíz del repositorio. Se versionan:

- en la raíz: `package.json`, `package-lock.json`, `README.md`, `ARCHITECTURE.md`, `CLAUDE.md`, `AGENTS.md`, `GLOSSARY.md`, `.nvmrc` y `requirements.txt`;
- las carpetas `src/`, `schemas/`, `test/`, `docs/`, `examples/` y `skills/`;
- las entradas de agente en `.claude/skills/` y `.agents/skills/`.

No se versionan:

- `projects/`: el trabajo local de cada participante, con renders y tomas de voz;
- `models/`, `.venv/` y `node_modules/`;
- los binarios locales del prototipo del tour (`skills/video-tour-de-producto/prototipo/{assets,fonts,sfx,out}/`).

Para distribuir el material de un reel concreto, selecciona los archivos destinados al taller y colócalos en `examples/`. La demo compartida vive en `examples/pulso/`.

## Skill de diseño Taste

La copia de Taste vive en `.agents/skills/design-taste-frontend/` y su origen está fijado en `skills-lock.json`. En Windows, el instalador crea en `.claude/skills/design-taste-frontend` un acceso que apunta al disco de cada persona, por eso git lo ignora. Para tener ese acceso en Claude después de clonar:

```sh
npx skills add Leonxlnx/taste-skill --skill design-taste-frontend --agent claude-code
```

## Convenciones del código

- **Una carpeta por etapa** en `src/` (ver el mapa en [ARCHITECTURE.md](ARCHITECTURE.md#mapa-de-src)). Un módulo nuevo va en la carpeta de la etapa que implementa; lo que usan varias etapas va en `src/core/`.
- **Cabecera de una línea** al inicio de cada archivo: dónde corre (Node, Navegador, Composición, Python) y qué hace.
- **Sufijo `.browser.js`** para los scripts que se incrustan en la vista de revisión. Los archivos de `src/composition/runtime/` se copian dentro de cada reel.
- **Archivos generados con `.generated.`** en el nombre. `src/storyboard/desk.generated.css` sale de `npm run build:desk`: regenéralo si cambias clases de Tailwind en `page.mjs`, `storyboard.browser.js` o `voice-panel.html`.
- **El contrato de `storyboard.json`** está en `schemas/storyboard.schema.json`. Si lo cambias, actualiza [docs/storyboard.md](docs/storyboard.md) y `examples/pulso/storyboard.json`.
- **Términos del glosario.** Usa en nombres y textos los términos de [GLOSSARY.md](GLOSSARY.md). Si aparece un concepto nuevo, agrégalo.
- **La CLI no tiene lógica.** Un comando nuevo es una línea en la tabla `commands` de `src/cli.mjs` que llama a una función exportada por el módulo de su etapa.
- **Una prueba por comportamiento** en el archivo de su etapa (`test/<etapa>.test.mjs`), con un nombre que diga qué garantiza. Los proyectos de prueba se crean con `withProject` de `test/helpers.mjs`.
- **Decisiones de arquitectura** en [docs/adr/](docs/adr/README.md), con la plantilla.
- **Sin datos internos.** Nada de cuentas de servicio, buckets, rutas personales ni nombres de personas en el código o las skills: pídelos por variables de entorno.

## Comprobar un cambio

```sh
npm run reel -- doctor     # Node ≥ .nvmrc, FFmpeg, FFprobe, Chrome, HyperFrames
npm test                   # pruebas por etapa en test/*.test.mjs (unos 10 s, sin render)
```

Si tocas `src/`, recorre también la demo completa en un proyecto descartable:

```sh
npm run reel -- init projects/prueba
npm run reel -- approve projects/prueba <revisión que imprime init>
npm run reel -- produce projects/prueba
npm run reel -- check projects/prueba
npm run reel -- render projects/prueba
```

Si tocas el prototipo del tour, renderiza unos cuadros (`FILM=film-v5.cjs node render.cjs still 2 10 22 28` desde `skills/video-tour-de-producto/prototipo/`) y míralos.
