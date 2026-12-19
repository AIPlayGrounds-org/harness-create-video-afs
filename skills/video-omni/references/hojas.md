# Hojas de referencia y prompt de edición

Las hojas son la palanca: con la foto cruda, Omni arrastra accesorios (gafas de receta en 3 de 3 tomas, vasos duplicados). Con hojas limpias, la identidad, la ropa y la marca salen en todas las tomas.

## Juego de hojas

| Hoja | Contenido | Entradas |
|---|---|---|
| Cara | 3–4 ángulos (frente, ¾, perfil), fondo gris neutro, luz pareja | Las fotos reales de la persona |
| Cuerpo entero | La persona con la ropa nueva, 3 vistas | La hoja de cara + la de detalle (sin fotos viejas, para que no arrastre la complexión) |
| Detalle | Calzado, bolso, cinturón, pulseras, cada uno en su recuadro | Fotos del producto o recortes de la referencia **sin la cara** de la modelo |
| Producto | El producto recortado sobre blanco, texto exacto | La foto del producto |
| Objetos sueltos | Lo que entra o sale de escena (gafas que vuelan) | Nano Banana 2 alcanza |

Todas en el aspecto del video (16:9 o 9:16), en 2K.

## Reglas que salieron de errores

- **Fuera de las hojas de persona, todo lo que desaparece en el video.** Si la hoja la muestra con gafas, Omni las trata como parte de la cara y siguen ahí después de que las gafas salen volando. Ese objeto va en su propia imagen.
- **Para conservar una cara real, editar la hoja fiel. Para cambiar complexión o rasgos, generar de nuevo.** En car-boy, generar desde cero alejaba la cara de las fotos: el look aprobado salió de editar `face_sheet` («mismo rostro, peinado X, sin barba»). En el café, pedir «cara más delgada, tez más clara» sobre una hoja existente casi no cambió nada, y hubo que generarla de nuevo sin la versión vieja como entrada.
- **Ninguna marca de terceros que no esté licenciada.** Vigilá franjas de zapatillas, logos y textos en los recortes de la referencia.
- Si Nano Banana o Omni rechazan la foto real (filtro de menores sobre una adulta), se sigue solo con la hoja que pasó. No se reintenta.

## Plantillas de prompt de hoja

Cara:
> Create a {aspect} identity reference sheet of the exact person shown in all of these photos (they are all the same person). Reproduce the face with perfect fidelity: face shape, eyes, eyebrows, nose, lips, facial hair, skin tone and hair. Show front, three-quarter and profile views on a plain neutral grey studio background with soft even light. No eyewear, no hats, no text.

Cuerpo entero:
> Create a {aspect} character reference sheet, photorealistic, plain neutral grey studio background, soft even light. The person is exactly the one in the first image (identity sheet). Outfit, exactly as in the following images: {prenda por prenda, con color, material y detalle}. Full body, front, side and back views. No eyewear unless listed. No text, no logos except the ones shown.

Las plantillas de esta página son la versión condensada de los prompts que funcionaron en los laboratorios internos.

## Prompt de edición

```
Edit this video. Keep EVERYTHING exactly as in the original video: the camera movement and framing, the timing of
every moment, {cada movimiento de la persona}, {cada objeto y evento: quién entra, qué cae, qué vuela, cambios de foco},
the {lugar} and the light.

Change only these things:
1. The {persona} becomes the {persona} in the first {two} reference images: {rasgos clave en palabras}.
2. {Su ropa} becomes the one in the {second and third} reference images: {prenda por prenda}.
3. {El producto} becomes the exact {producto} in the {fourth} reference image — {descripción y texto exacto},
   held, dropped and moving exactly where and how the original one does. At the end the label faces the camera,
   sharp and readable. There is only one {producto}.
4. {Objeto que sale de escena} … They are her only {eyewear}: after they {fly off} she wears none.

No text overlays, no watermark.
```

- Cada punto de «Change» nombra su imagen por posición. El orden de `--refs` es el orden de las imágenes.
- Lo que se conserva va enumerado y concreto. «Everything else» solo no alcanza para conservar la escena.
- La identidad en palabras («slim oval face, small mole on her left cheek») refuerza la hoja.
