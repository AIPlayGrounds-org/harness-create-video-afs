# ADR-0001 · HyperFrames compone el reel y Canvas genera recursos

- **Estado:** aceptada
- **Fecha:** 2026-11-29

## Contexto

El taller necesita previsualizar, editar a mano y exportar un reel desde Windows sin servicios de pago. Mantener dos motores de render (uno para previsualizar y otro para exportar) obliga a garantizar que ambos se vean igual.

## Decisión

HyperFrames controla la composición HTML, la previsualización en Studio y la exportación del reel. @napi-rs/canvas solo genera recursos visuales estáticos (gráficas, fondos, portadas) que la composición usa como imágenes.

## Consecuencias

- Hay una sola representación del montaje, así que lo que se ve en Studio es lo que se exporta.
- Las animaciones del reel se escriben con GSAP dentro de la composición (`src/composition/runtime/`), no en Canvas.
- Las rutas que no son reels de este formato usan otros motores. Por ejemplo, el tour de producto anima en Canvas cuadro a cuadro. Esas rutas viven como skills aparte ([ADR-0005](0005-rutas-de-video-como-skills.md)).
