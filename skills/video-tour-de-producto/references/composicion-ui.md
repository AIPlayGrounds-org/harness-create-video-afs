# Composición y UI

## La UI es la protagonista

- Mostrá **recortes de la interfaz a gran tamaño**, no el producto entero en un panel chico: el compositor, un popover, la fila de pasos del agente, una tarjeta de decisión, el filmstrip. Ocupan **55–75 % del cuadro** cuando son el foco.
- Texto de interfaz **≥ 22 px efectivos** en pantalla a 1080p (contando el zoom de cámara). Si una vista general no permite leer, comunicá el estado con una ficha grande ("4 formatos listos") y volvé a acercarte.
- La UI se **redibuja en vector** (Canvas, paths), no con capturas: al hacer zoom sigue nítida y se puede animar entera (tecleo, spinners, estados). Si el material es una captura, el zoom tiene tope según su resolución.

## Mundo y cámara

- Toda la UI vive en un **mundo** con coordenadas propias; una **cámara** (centro x, y y zoom) viaja por dentro con keyframes y easy ease. Las escenas son tramos de un mismo plano continuo: eso es lo que hace posibles los match cuts.
- Inclinación 3D suave (≤ ~9°) con una malla de perspectiva de 16×9 celdas de dos triángulos afines sobre la capa de la UI (a la resolución del cuadro en la v5; la v1 usaba el doble, más nítido y más caro). Más ángulo ablanda el texto.
- Posicioná todo **desde el centro**: el elemento clave de cada plano dentro del cuadrado central de 1080×1080 y los titulares a más del 5 % de cada borde. Así la misma pieza se puede recomponer a 9:16 y 1:1.

## Design system, sin excepciones

- Colores, tipografías, radios, borde de 1 px, sombras, easing e íconos salen de los tokens del producto, para **toda** pieza del video: también las ventanas del problema (documento, grabación, editor), fichas, avisos, chips y callouts. Nada de placeholders grises genéricos.
- Datos verosímiles y coherentes con el producto real (nombres de pasos, costos, voces). Las interacciones copian las del producto; si se simplifica una (p. ej. un menú mostrado como control segmentado), anotalo como limitación.
- Ejemplo del prototipo (paleta Avena del producto de ejemplo):
  - **Claro** (por defecto para lanzamientos): lienzo crema/avena, tarjetas blancas, primario **oliva** `#788c15`, scrim avena.
  - **Oscuro:** negro real, card `#0a0a0a`, líneas `#1f1f1f`/`#2e2e2e`, tinta `#ededed`, primario **lima** `#d1e043`, éxito `#3fd68a`.
  - Tipografías: **Young Serif** en titulares y títulos de tarjeta, **Geist** 400/500/600 en la UI, **Geist Mono** en costos y duraciones.
  - Logo: la geometría del SVG oficial con los colores del tema.

## Fondo con presencia

Sin negro o crema vacíos: rejilla sutil que se desplaza con la cámara, halos lentos del color de marca y, en el cierre, fragmentos de la UI flotando con escala y opacidad baja. Nunca ruido que compita con la UI.

## Callouts

Etiqueta corta + punto pulsante + línea guía que se dibuja, justo cuando la UI hace la acción que nombra ("Voz + Tono", "Modo automático", "Nada se gasta sin tu sí"). Nunca encima del titular ni de un dato.

## Cierre

Logo que se construye (forma, letra, punto), tagline con offset, **CTA** claro que el cursor cliquea, deriva lenta hasta el final y fundido al color de fondo en los últimos 0,5 s.
