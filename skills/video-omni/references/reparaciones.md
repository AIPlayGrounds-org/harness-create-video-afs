# Reparaciones por tramo (caso car-boy)

Para cuando la mejor toma tiene defectos localizados en el tiempo. Primero, ubicá cada defecto en segundos con las hojas de contacto. Cada receta cuesta una o más tomas: sumá el costo antes de lanzarla.

## Empalme de dos tomas

Cada toma conserva bien un tramo distinto (CB-F3 copió bien hasta ~6 s; CB-F4, desde ~4,75 s).

1. Buscá el cuadro donde las dos coinciden mejor con el original (diferencia media ≈ 3 % en car-boy, 5,21–5,38 s).
2. Uní con un fundido cruzado corto (4 cuadros): `xfade=transition=fade:duration=0.17:offset=<t>`.
3. El empalme suele dejar un salto de cara. Se borra con la re-edición de una pasada (abajo).

## Re-edición de una pasada para unificar la identidad

Volvé a editar el montaje completo (12 s) con la hoja de identidad + un cuadro del propio video con la cara buena, y pedí «ONE consistent identity in every frame, from the first to the last». Ese pedido solo, sin otro cambio, cae en `recitation`, porque la salida queda casi igual a la entrada (CB-U1/U2). Funcionó cuando la misma pasada incluyó un cambio real del look acordado (en car-boy, audífonos negro mate, que ya estaban en el look pedido): CB-V3 quedó con una sola cara en los 12 s. El prompt de V3 es corto: el cambio, la identidad «with no change at any moment», y «keep everything else exactly the same: camera, framing, timing, …».

## Cola regenerada (cuando la edición no puede quitar un rasgo)

Una edición conserva barba y pelo si el video de entrada los muestra con fuerza (CB-G2/G3/H1). Ese tramo se regenera:

1. **Primer cuadro**: el último cuadro bueno de la toma (CB-T1: cuadro 96 de G2).
2. **Último cuadro**: el cuadro final de la toma corregido con Nano Banana Pro («same frame, clean-shaven…»).
3. **Video de referencia**: el tramo del original para ese tiempo (4,5–7,5 s), como guía de movimiento, junto con la hoja del look.
4. `omni.py gen --first-frame … --last-frame … --ref-video … --refs look.png --duration 8 --aspect 9:16`.
5. Ajustá los tiempos: T1 aterrizaba ~0,5 s antes. Se estiraron sus primeros 1,5 s a 2,0 s (`setpts`) y se recortó el final quieto, para que el golpe cayera en el mismo segundo que en el audio original.
6. Montá la toma buena hasta el corte + la cola, y después la re-edición de una pasada para borrar la costura.

## Color y detalle en local (gratis)

- **Solo color** (`scripts/color_match.py`): iguala media y contraste LAB al original, medidos fuera de la persona, al 90 %. Fue la final elegida en car-boy: recupera el atardecer y las sombras sin artefactos.
- **Compuesto** (fondo del original + persona de Omni recortada con `rembg` `u2net_human_seg`): recupera el detalle del fondo si la toma está alineada (≤ 3 px). Deja un borde «de vidrio» que molestó en la revisión. Re-editar el compuesto con Omni («integrate him, no halo») borra el borde (CB-B1b), pero en la revisión se prefirió el solo color. Probá el compuesto solo si el solo color no alcanza.

## Lo que no funcionó

- Cambiar la luz o el cielo en una edición: pasa `recitation`, pero Omni rehace la escena entera (CB-E7).
- Generación nueva con el original como referencia (CB-R1): cara estable, pero cambia la escena.
- Último cuadro fijo tipo packshot: fuerza una composición de foto fija. El packshot va mejor como referencia.
