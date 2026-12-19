# ADR-0004 · La aprobación pertenece a una revisión del storyboard

- **Estado:** aceptada
- **Fecha:** 2026-11-29

## Contexto

El agente puede reescribir el plan en cualquier momento. Sin un punto de control explícito, el reel podría producirse con un guion o una marca que la persona nunca vio.

## Decisión

El agente presenta un storyboard visual con la marca, el guion por escena y la línea de tiempo. La producción requiere la aprobación de esa revisión concreta, identificada por el hash de `storyboard.json` y guardada en `approval.json`.

## Consecuencias

- Cambiar el guion, la marca, el orden o la duración global vuelve a revisión, porque cualquier cambio en `storyboard.json` produce otro hash.
- Los ajustes visuales dentro de la dirección acordada se guardan directamente en HyperFrames Studio, sin volver a aprobar ([ADR-0003](0003-html-como-fuente-de-la-composicion.md)).
- Las otras rutas de video aplican el mismo principio con su propio punto de aprobación: el storyboard del tour o el intake y las hojas de Omni ([ADR-0005](0005-rutas-de-video-como-skills.md)).
