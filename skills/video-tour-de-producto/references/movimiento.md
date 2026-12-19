# Movimiento

Reglas con números. Un motion designer las aplica sin pensarlas; acá se escriben para que salgan iguales en cada video.

## Curvas (un solo gráfico de velocidad en todo el video)

| Uso | Curva | Duración |
|---|---|---|
| Entrada | `cubic-bezier(0.34, 1.56, 0.64, 1)` (overshoot leve) o spring con damping ~14 | ~0,5 s |
| Salida | ease-in | ~60 % de la entrada |
| Traslado y cámara | ease-in-out (easy ease) | paneo de ancho completo ≥ 0,8 s |
| Micro-interacción de UI | el easing del design system (en ia-academy, `cubic-bezier(.2,.7,.2,1)`) | 150–300 ms |

Nada se mueve en línea recta ni a velocidad constante.

## Regla de oro: nada se detiene

- Lo que está quieto deriva: escala 1 → 1,02 o ±2–4 px, lento.
- La cámara siempre tiene un micro-empuje.
- El siguiente movimiento empieza durante el 20 % final del anterior (**solape**).

## Oficio After Effects

- **Parenting:** agrupá lo relacionado bajo un padre y animá el grupo.
- **Offset:** cada elemento de un grupo arranca 2–4 cuadros después del anterior. Repetidos (pasos, stills, tarjetas, checks) **siempre** escalonados; checks en **cascada**.
- **Anticipación:** un retroceso mínimo antes de moverse (fichas, tarjetas, mazo, salida del cursor).
- **Follow-through:** asentamiento con overshoot al llegar.
- **Animación secundaria:** la sombra crece con la elevación (`shadowBlur` 24 → 64 px al levantar), brillo de borde en la tarjeta en foco.
- **Acentos de shape layers:** anillos, líneas y puntos que subrayan un momento (contador, aprobar, logo). Pocos y breves.
- **Motion blur real** solo en traslados rápidos: acumulación de 6 subcuadros con obturador de 0,45 cuadro. Cuesta ~4× ese cuadro; con 6 muestras el texto rápido todavía escalona un poco.

## Tiempos de lectura

- Titulares, cifras y estados clave: **≥ 1,5 s** en pantalla.
- Contadores: **~1 s** con ease-out, de a uno, nunca saltan al valor final.
- La tarjeta "aterriza" antes de que aparezca su check.
- En el resultado, la cámara **se aleja** para mostrar todo resuelto y se mantiene ≥ 1,5 s.

## Cursor

- Viaja en **arco**: bezier cuadrática con el punto de control desviado ~15 % de la distancia; ease-in-out; se asienta con un overshoot mínimo.
- **Duda** 0,35–0,4 s antes de un clic importante (Enviar, Aprobar, CTA).
- Clic: el botón hace **press** 1 → 0,96 → 1 en ~8 cuadros a 60 fps (~4 a 30 fps), con ripple o anillo desde el punto del clic.
- Hover y estado presionado del design system en cada botón que toca.

## Aura en botones clave

Detrás de los botones que importan (Enviar, Aprobar, CTA), una aura de color hecha con los tokens (marca, punto del logo y los pasteles de etapa), con manchas difuminadas que fluyen lento:

1. florece al acercarse el cursor (~0,55 s);
2. un **barrido de luz** cruza el botón;
3. al clic, **anillo expansivo** (y estallido de líneas en los momentos grandes);
4. se contrae y se disipa (~0,7 s).

Las manchas son sprites cacheados (256 px, desenfocados una sola vez). En tema claro la mezcla `multiply` sobre crema la apaga: subí la intensidad. El desenfoque acá está bien porque es **fondo de color**, no una interfaz.

## Transiciones motivadas

Ninguna escena corta en seco ni pasa por negro. Cada transición nace de un elemento:

| Transición | Cuándo |
|---|---|
| **Zoom a través del botón**: la cámara entra en el botón, que llena la pantalla y se vuelve la escena siguiente | El clic que dispara la acción (Enviar → el agente trabajando) |
| **Revelado radial** desde el punto del clic, con anillos de color desfasados | Descubrir el resultado de un clic |
| **Barrido de formas** de color de los tokens, 2–3 capas desfasadas 2–4 cuadros, que cubren toda la pantalla mientras la cámara cambia | Cambio de "mundo" (problema → producto) |
| **Match cut**: un elemento se transforma en el de la escena siguiente (un still crece y es el cuadro de formatos; los formatos se juntan y son el logo) | Continuidad entre escenas |
| **Mazo**: la tarjeta aparece con anticipación, se abre en riffle y se reparte | Una cosa se vuelve varias |
| **Morph del botón**: el botón se expande y se vuelve la tarjeta siguiente | Botón → contenido |

Cada transición lleva su whoosh (`references/sonido.md`). Los círculos concéntricos de tres colores llenando la pantalla se leen como una diana: preferí una sola forma que crece.

## Íconos SVG animados

Los paths reales del set del producto (lucide en ia-academy) como `Path2D`:

- **Trim paths:** el trazo se dibuja con `setLineDash` + `lineDashOffset` al entrar.
- **Morph:** trim inverso del primero + trim con overshoot del segundo (engranaje → check, documento → video, play → check).
- **Micro-animación propia** de cada ícono: líneas de documento que se escriben, punto REC que late, tijeras que cortan, onda de audio que se mueve, engranaje que gira mientras trabaja, check que se dibuja.

## Foco selectivo (spotlight)

Para guiar la mirada a un elemento:

- la capa de atrás queda **nítida pero bajo un scrim** de la paleta (negro ~80 % en oscuro, avena ~72 % en claro), escalado por la intensidad del foco;
- el elemento enfocado queda intacto, recortado con una máscara de borde suave (~30 px), con su sombra y su borde de 1 px;
- objetivo medido: el texto de atrás baja de ~237 a ~77 de brillo, así ya no compiten dos UIs legibles.

Nunca desenfoques una interfaz para esconderla detrás de otra (`references/lecciones.md`).

## Tipografía cinética

- Pocos titulares, cortos y grandes. Entrada palabra por palabra (subida de 6–12 px + fundido, desaceleración expo, sin rebote); el desenfoque de entrada solo en tipografía.
- Alterná la composición entre escenas: izquierda, derecha, arriba al centro, centrado.
- Una palabra en el color de acento como máximo por titular.
