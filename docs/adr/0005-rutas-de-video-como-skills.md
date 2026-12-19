# ADR-0005 · Las rutas de video distintas del reel viven como skills

- **Estado:** aceptada
- **Fecha:** 2026-12-19

## Contexto

Al harness se suman dos formas de producir video que no encajan en el reel vertical de HyperFrames:

- **Tour de producto:** anima la interfaz en Canvas 2D cuadro a cuadro, a 1920 × 1080.
- **Omni:** edita un video de referencia con Gemini Omni en Vertex AI, con costo por segundo.

Las dos llegan como skills maduras, con su flujo, sus reglas y su código. Integrarlas en la CLI (`npm run reel`) exigiría generalizar el esquema de `storyboard.json`, la vista de revisión y la verificación a tres motores distintos.

## Decisión

Cada ruta vive como una skill con su propio flujo (`skills/<skill>/WORKFLOW.md`) y su propio código, registrada para Claude Code y Codex igual que `reel-director`. `reel-director` es la puerta de entrada: su paso 0 elige la ruta y deriva. La CLI del harness sigue cubriendo solo la ruta reel. Los datos de infraestructura (proyecto de Google Cloud, bucket, cuenta de servicio, bancos de efectos, fuentes) se piden por variables de entorno y no se versionan.

## Consecuencias

- Las rutas nuevas se usan desde el primer día sin tocar el código de la ruta reel, que sigue siendo la base local y sin costo del taller.
- Cada ruta conserva su principio de aprobación (ADR-0004) con su propio artefacto: el storyboard del tour, o el intake y las hojas de Omni.
- La verificación de esas rutas depende de sus checklists, no de `check`. Si una ruta se vuelve frecuente, el siguiente paso es darle comandos en la CLI y un campo de ruta en el storyboard.
- El prototipo del tour reutiliza el `@napi-rs/canvas` que el harness ya instala ([ADR-0001](0001-hyperframes-y-recursos-canvas.md)), así que no suma dependencias.
