# Lecciones (v1 → v5)

El prototipo de lanzamiento del producto de ejemplo pasó por cinco versiones el 2026-11-08 hasta que la persona responsable lo aceptó como vara de calidad. Cada fila es un rechazo concreto y lo que lo resolvió: el estándar a superar.

| Versión | Qué no convenció | Qué lo resolvió |
|---|---|---|
| v1 | La interfaz chica y apagada: todo el Studio dentro de un panel, texto ilegible; mucho negro vacío en la cifra y el cierre | v2: recortes de UI a gran tamaño (55–75 % del cuadro, texto ≥ 22 px), cámara que viaja dentro de la UI, fondo con profundidad |
| v2 | El **desenfoque para medio ocultar una captura de UI detrás de otra** | v3: scrim de la paleta + escala + sombra + recorte; desenfoque solo en tipografía y fondos de color |
| v3 | Falta oficio de lanzamiento: sin escena de problema, sin reglas de tiempo, mudo | v4: estructura de cinco funciones, storyboard primero, reglas de movimiento con números, efectos de sonido + música, tema claro |
| v4 | Las ventanas del problema eran placeholders grises; transiciones planas; íconos estáticos; el resultado era un tablero chico ilegible | v5: todo con el design system del producto, aura en botones, transiciones motivadas con motion blur, íconos SVG animados, resultado con un 16:9 protagonista |

## Pendientes conocidos de la v5

- El aura se ve sutil en tema claro.
- El relleno concéntrico de Enviar puede leerse como diana (~0,3 s).
- Motion blur de 6 muestras escalona un poco el texto rápido.
- Un instante en el reparto del mazo con una tarjeta chica sola.
- Música sintetizada simple; con Lyria sonaría más producida.

## Fuentes

- Referencias visuales: capturas de un producto SaaS de referencia (internas, no incluidas).
- Patrones de proceso: el blog «How to Make SaaS Launch Videos With Claude: Motion Skill + Prompts» (@sanjii, Higgsfield) y su skill launch-motion: estructura de cinco funciones, storyboard como fuente de verdad, reglas de movimiento con números, checklist pre-render, revisiones por config. Tomados como patrones, redactados acá con nuestras palabras.
- El código de la v5 está en `prototipo/`. Los assets, fuentes, banco de efectos y salidas v1–v5 originales son internos y no forman parte del repo.
