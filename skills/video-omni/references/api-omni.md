# API de Omni 1.2 Flash en Vertex AI (al 2026-12)

`scripts/omni.py` ya implementa todo esto. Esta página sirve para depurar o para escribir un script propio.

## Identidad y almacenamiento

- La autenticación sale de `gcloud`: tus credenciales de `gcloud auth login` o, si defines `OMNI_SA`, la cuenta de servicio que impersonas. No se usan llaves JSON. La cuenta necesita permiso para usar Vertex AI y para leer y escribir en el bucket.
- Entradas y salidas viven en `$OMNI_BUCKET/{refs,takes}/` (p. ej. `gs://<bucket>/labs/omni-<slug>/`). Omni lee las entradas por URI `gs://` y escribe la toma en `gcs_uri`.
- Proyecto `$OMNI_PROJECT`, región `$OMNI_LOCATION` (por defecto `global`).

## Modelos

| Uso | Modelo | Endpoint |
|---|---|---|
| Video (edición y generación) | `gemini-omni-1.2-flash` | `POST v1beta1/projects/$OMNI_PROJECT/locations/global/interactions` (asíncrono) |
| Hojas, cuadros corregidos | `gemini-3-pro-image` (Nano Banana Pro), 2K | `v1/.../publishers/google/models/<m>:generateContent` |
| Objetos simples (gafas) | `gemini-3.1-flash-image` (Nano Banana 2) | ídem |

## Edición (el modo principal)

```jsonc
{
  "model": "gemini-omni-1.2-flash", "store": true, "background": true,
  "input": [
    {"type": "image", "uri": "gs://…/face.png", "mime_type": "image/png"},   // hojas: el orden = «primera imagen…»
    {"type": "image", "uri": "gs://…/sheet.png", "mime_type": "image/png"},
    {"type": "video", "uri": "gs://…/in-10s.mp4", "mime_type": "video/mp4"},
    {"type": "text",  "text": "<prompt de edición>"}
  ],
  "response_format": [{"type": "video", "delivery": "uri", "gcs_uri": "gs://…/takes/E1-1/",
                       "resolution": "720p", "duration": "10s"}]
  // sin aspect_ratio y sin generation_config
}
```

Después se consulta `GET …/interactions/{id}` cada 15 s hasta que el estado deja de ser `in_progress`/`queued`. El video está en el paso con `content[].type == "video"`. Tarda unos 2,5 min para 10–12 s.

**Retoque conversacional:** `previous_interaction_id` + una instrucción de texto sobre una toma con `store: true`. Cuesta lo mismo que una toma nueva y casi no cambia nada (B1_edit1/2). Rinde más volver a editar con las referencias completas.

## Errores conocidos

| Error | Causa | Qué hacer |
|---|---|---|
| `Editing video duration 10.2s does not match requested duration 10s` | La duración del video no es exacta | Recortar a un entero de segundos (3–15) |
| `Aspect ratio cannot be set in response format for edit task` | `aspect_ratio` en una edición | Quitarlo. El aspecto sale del video |
| `recitation` | La salida se parece demasiado al video de entrada o a una obra conocida (café: 2 de 3; car-boy: 9 de 13) | Lanzar 3 en paralelo (los fallos no cobran). Si una edición **solo** cambia la cara, falla siempre (5 de 5 en car-boy): el plan de cambios tiene que incluir algo real sobre la persona, como la ropa, y se acuerda en el intake |
| `prohibited_content` «photorealistic videos of minors» | El clasificador leyó como menor la foto real de una persona adulta | No se reintenta ni se esquiva. Se usa la hoja generada que ya pasó, o se pide otra foto |
| Imagen sin salida en Nano Banana (`finishReason`) | Filtro o prompt ambiguo | Mirar `finish` en `manifest.json` y reformular el pedido (no el filtro) |

## Límites

- 720p nativo; 1080p y 4K son reescalados. Mejor reescalar en local al final.
- Duraciones de 3 a 15 s por llamada. Para más, se parte en tramos.
- Omni descarta el audio de entrada y genera uno propio, que se reemplaza en el montaje.
- Editar videos subidos no está disponible en el EEE, Suiza ni Reino Unido.
- Una edición conserva barba, pelo y rasgos que el video de entrada contradice con fuerza. Ver `reparaciones.md` § Cola regenerada.
- Los eventos pedidos «a los X s» llegan ≈ 0,5 s tarde al generar. Al editar, salen en el tiempo del original.

## Costo

- Omni: US$12 por millón de tokens de salida ≈ **US$0,07 por segundo a 720p** (10 s ≈ US$0,70; 12 s ≈ US$0,83). Hay que sumar la entrada del video (~68 mil tokens). Los rechazos no cobran salida.
- Nano Banana Pro 2K ≈ US$0,13 por imagen.
- Referencias reales: café v5 ≈ US$1,65 (hojas + 1 edición cobrada); car-boy ≈ US$14,8 (15 tomas cobradas por las reparaciones).
- `omni.py` anota `est_usd` por toma en `manifest.json`. Sumalo antes de cada ronda y frená al llegar al tope.
