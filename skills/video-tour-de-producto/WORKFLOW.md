# Ruta tour de producto

Un video de 20–40 s donde **la interfaz del producto cuenta la historia**: tipografía cinética pocos segundos, la UI redibujada y viva el resto, transiciones motivadas, sonido en el cuadro exacto. La **vara** es el prototipo v5 del producto de ejemplo (`prototipo/`, ver `references/lecciones.md`): todo lo que entregues se compara contra ese nivel.

A diferencia de la ruta reel, aquí no hay HyperFrames ni `npm run reel`: el video se anima en Canvas 2D cuadro a cuadro con el `@napi-rs/canvas` del harness y se exporta con FFmpeg. Trabaja en `projects/tour-<slug>/` (git la ignora), copiando ahí `prototipo/` como punto de partida. Cómo ejecutarlo: `prototipo/README.md`.

Cada cuadro es una función pura del tiempo: `draw(ctx, t)` sin estado entre cuadros. Ese determinismo es lo que permite renderizar en paralelo y revisar con stills.

## Pasos

1. **Brief.** Escribí en 6 líneas: producto (qué es y a quién le saca qué de encima), audiencia, destino (Product Hunt, web, redes), **mensaje único** (la frase que el espectador recuerda), duración y formato. Los datos visibles (textos, cifras, tiempos, colores) van desde ya a un `config.cjs`. *Hecho cuando* el mensaje único entra en una oración y el config existe.

2. **Storyboard y aprobación.** Cinco funciones en este orden: **gancho → problema → producto → resultado → logo + CTA**; una escena que no sirve a una función se corta. Por escena: qué se ve, movimiento, cámara y rango de cuadros. Formato y ejemplo completo en `references/storyboard-ejemplo.md`. El storyboard manda: al animar no se reordena, agrega ni quita escenas. Guárdalo como `storyboard.md` en la carpeta del proyecto y pide la aprobación explícita de la persona antes de animar, igual que en la ruta reel ([ADR-0004](../../docs/adr/0004-storyboard-aprobado-antes-de-producir.md)). *Hecho cuando* los rangos suman exacto el total (30 s a 30 fps = 900 cuadros), cada escena tiene cámara y la persona aprobó.

3. **Design system.** Leé los tokens del producto (colores, tipografías, radios, bordes, sombras, easing, íconos): su `DESIGN.md` o guía de marca, el CSS global con las variables de color, los componentes y el set de íconos. Pide a la persona el repositorio o las capturas si no los tienes. **Toda pieza** que entra al video —también las ajenas al producto, como las ventanas del problema— se dibuja con ese sistema. Reglas de composición y legibilidad: `references/composicion-ui.md`. *Hecho cuando* tenés la tabla de tokens de los dos temas y las fuentes registradas con `GlobalFonts` antes del primer cuadro (el prototipo avisa si falta alguna).

4. **Animación.** Construí el "mundo" de la UI y la cámara que viaja por dentro, escena por escena, aplicando **todas** las reglas de `references/movimiento.md` (números de entrada y salida, cursor en arco, regla de oro, oficio AE, aura en botones, transiciones, íconos con trim paths, foco con scrim). Reutilizá los helpers del prototipo (`prototipo/film-v5.cjs`, índice en `references/render.md`). *Hecho cuando* cada escena del storyboard tiene su código y el checklist del paso 6 no tiene pendientes.

5. **Sonido.** Música de fondo + efectos de un banco con licencia (ver `TOUR_SFX` en `prototipo/README.md`), cada efecto causado por algo en pantalla y en su cuadro exacto; mezcla y loudness según `references/sonido.md`. Sin voz salvo pedido. *Hecho cuando* tenés `placements.json` (efecto → cuadro → evento) y la mezcla mide −14 LUFS ±0,5 con true peak ≤ −1 dBTP.

6. **Checklist pre-render**, sobre stills en **cada límite de escena** y una hoja de contacto (4 cuadros por escena), mirados de verdad contra la vara:
   - ningún texto encimado en ningún cuadro;
   - nada sale del cuadro salvo una salida a propósito;
   - texto de UI ≥ 22 px efectivos en pantalla; la UI ocupa 55–75 % del cuadro cuando es protagonista;
   - todo lo importante ≥ 1,5 s en pantalla; contadores ~1 s sin saltos;
   - repetidos (pasos, tarjetas, checks) siempre escalonados;
   - ninguna interfaz tapa a otra con desenfoque (se separa con scrim, escala, sombra o recorte);
   - cada transición tiene un motivo visual.
   *Hecho cuando* dos vueltas seguidas no encuentran nada que corregir.

7. **Render** con procesos hijos por tramo y concat, según `references/render.md`; después unís el audio. Entregá el MP4, los stills, la hoja de contacto y un reporte con rendimiento y limitaciones honestas. *Hecho cuando* el MP4 final reproduce, mide la duración del storyboard y su loudness está medido sobre el archivo final.

8. **Revisión.** Un pedido de cambio toca lo mínimo: primero el `config.cjs` (una línea), después la escena. Guardá cada versión sin pisar las anteriores (`-v2`, `-v3`…).

## Referencias

- `references/movimiento.md` — reglas de movimiento con números, oficio AE, aura, transiciones, íconos, foco, cursor.
- `references/composicion-ui.md` — UI protagonista, legibilidad, design system, mundo y cámara, temas, zonas seguras.
- `references/sonido.md` — banco de efectos, mapa rol → evento, música, ducking, loudness.
- `references/render.md` — pipeline de render, memoria, costos y trampas de `@napi-rs/canvas`; índice de helpers del prototipo.
- `references/storyboard-ejemplo.md` — el storyboard de la v4/v5, formato a copiar.
- `references/lecciones.md` — qué se rechazó y por qué de v1 a v5: la vara de calidad.
- `prototipo/` — implementación de referencia de la v5 (código; los binarios están fuera del repo y el prototipo los sustituye con marcadores, ver `prototipo/README.md`).
