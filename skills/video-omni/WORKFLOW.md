# Ruta Omni: «este video, con mi persona y mi producto»

Omni **edita** el video de referencia: recibe el clip y las hojas de identidad, y cambia solo lo que el prompt enumera. Por eso la cámara, los tiempos y la cámara lenta salen idénticos y el audio original encaja sin desplazarlo. Generar desde cero con un timeline solo aproxima la coreografía; úsalo solo cuando no haya video de referencia (ver `references/generacion.md`).

Las reglas de esta skill salen de dos laboratorios internos (un comercial de café y uno de un auto, «car-boy»). Sus hallazgos, cifras y errores están resumidos en `references/`. Los videos y scripts originales no forman parte del repositorio.

Cliente: `scripts/omni.py` (hojas, subida, edición, generación, tomas en paralelo y `manifest.json`). Contrato de la API, errores y costos: `references/api-omni.md`.

## Antes de empezar

Esta ruta **usa APIs de pago** de Google Cloud, a diferencia de la ruta reel del taller. Confirma que la persona lo sabe y tiene:

- Google Cloud CLI con sesión iniciada (`gcloud auth login`) y un proyecto con Vertex AI habilitado y acceso a `gemini-omni-1.2-flash` y `gemini-3-pro-image`;
- un bucket de Cloud Storage donde la cuenta pueda leer y escribir;
- FFmpeg y FFprobe en el PATH (los mismos que usa el harness);
- Python con `skills/video-omni/requirements.txt` instalado (`.venv/Scripts/python.exe -m pip install -r skills/video-omni/requirements.txt`).

Variables de entorno que lee `omni.py`:

| Variable | Obligatoria | Qué es |
|---|---|---|
| `OMNI_PROJECT` | sí | Proyecto de Google Cloud. |
| `OMNI_BUCKET` | sí | Prefijo del laboratorio: `gs://<bucket>/labs/omni-<slug>`. |
| `OMNI_LAB` | no | Carpeta local del laboratorio. En el harness, usa `projects/omni-<slug>` (git la ignora). |
| `OMNI_SA` | no | Cuenta de servicio que se impersona. Sin ella, se usan tus credenciales de `gcloud`. |
| `OMNI_LOCATION` | no | Región de Vertex AI (por defecto `global`). |

## Pasos

1. **Intake.** Antes de gastar, deja por escrito:
   - **derechos**: licencia del video de referencia y de su audio para el uso previsto (laboratorio interno o publicación), y marcas visibles de terceros;
   - **consentimiento** de cada persona real cuya cara se usa;
   - **qué cambia** (persona, ropa, producto, accesorios) y **qué se congela** (todo lo demás, enumerado);
   - **tope de gasto** aprobado por la persona responsable del presupuesto, y el slug del laboratorio.

   *Hecho cuando* las cuatro cosas están escritas en el `README.md` del laboratorio (`projects/omni-<slug>/README.md`). Sin derechos o sin consentimiento, se para aquí y se le pregunta a la persona responsable.

2. **Hojas de referencia** con Nano Banana Pro (`omni.py sheet`), en el aspecto del video: hoja de cara (3–4 ángulos), hoja de cuerpo entero con la ropa nueva, hoja de detalle (calzado, bolso, accesorios) y el producto recortado sobre blanco. Reglas y plantillas de prompt: `references/hojas.md`. La persona aprueba las hojas antes del paso 4, porque son la palanca de la identidad. *Hecho cuando* cada cosa que cambia está en una hoja, ninguna hoja de persona muestra un objeto que luego desaparece (gafas que salen volando) y la persona las aprobó.

3. **Video de entrada**: recortado a un número **entero** de segundos (3–15 s), sin audio:
   ```bash
   ffmpeg -i ref.mp4 -an -vf "trim=end_frame=<seg×fps>,setpts=PTS-STARTPTS" -r <fps> \
     -c:v libx264 -crf 14 -pix_fmt yuv420p refs/in-<N>s.mp4
   ```
   Si la pieza dura más de 15 s, se parte en tramos con un corte en un cuadro estable. *Hecho cuando* `ffprobe` da exactamente N,00 s.

4. **Edición, 3 tomas en paralelo.** Desde la raíz del harness, en PowerShell:
   ```powershell
   $env:OMNI_PROJECT = "<proyecto>"; $env:OMNI_BUCKET = "gs://<bucket>/labs/omni-<slug>"; $env:OMNI_LAB = "projects/omni-<slug>"
   .venv/Scripts/python.exe skills/video-omni/scripts/omni.py edit --video refs/in-10s.mp4 `
     --refs refs/face.png refs/sheet.png refs/detail.png refs/product.png --prompt prompts/edit.txt --name E1
   ```
   En macOS o Linux, exporta las mismas variables y usa `.venv/bin/python`. El prompt tiene tres bloques, en este orden: **qué se conserva** (enumerado: cámara, tiempos, gestos, cada objeto y evento), **qué cambia** (lista numerada, cada punto atado a «la primera/segunda… imagen») y **reglas de continuidad** explícitas («only one cup», «after they fly off she wears no glasses»). Plantilla en `references/hojas.md` § Prompt de edición. Lo normal es que 2 de 3 tomas caigan por `recitation`, y esos fallos no se cobran. *Hecho cuando* hay al menos una toma `completed` o tres rondas sin éxito. En ese caso se para y se revisa el plan de cambios con la persona (ver `recitation` en `references/api-omni.md`).

5. **Revisión** de cada toma contra el original:
   ```bash
   ffmpeg -i takes/E1-1/take.mp4 -vf "fps=2,scale=320:-1,tile=10x2" -frames:v 1 takes/E1-1/contact.jpg
   ```
   Añade cuadros lado a lado del original y de la toma en los momentos clave del guion, y recortes de la cara y del producto. Comprueba: identidad = hoja **en todo el clip** (la cara tiende a volver a la del original en la segunda mitad), ropa y producto = hojas, marca legible, ningún objeto duplicado, ningún accesorio que vuelve. Puntúa de 1 a 5 por criterio en el `README.md`. *Hecho cuando* cada toma tiene puntaje y hay una candidata, o una lista de defectos con su tramo en segundos.

6. **Reparación**, solo si la candidata tiene defectos por tramo: empalme de dos tomas, cola regenerada con primer y último cuadro, re-edición de una pasada para unificar la cara. Recetas: `references/reparaciones.md`. *Hecho cuando* la revisión del paso 5 pasa sobre la versión reparada.

7. **Acabado**:
   - **color**: si la toma sale más plana que el original, `scripts/color_match.py ORIGINAL TOMA SALIDA --box <zona de la persona>`;
   - **audio**: el original, con un fundido final. Omni descarta el audio de entrada.
     ```bash
     ffmpeg -i toma.mp4 -i ref.mp4 -map 0:v -map 1:a -c:v libx264 -crf 18 -pix_fmt yuv420p \
       -af "afade=t=out:st=<dur-0.33>:d=0.33" -c:a aac -b:a 160k -t <dur> -movflags +faststart final.mp4
     ```
   - **1080p**: si hace falta, reescala al final con `scale=…:flags=lanczos,unsharp`. Omni entrega 720p nativo.

   Genera también una comparación lado a lado original/final. *Hecho cuando* existen `final.mp4` y `comparison-original-vs-final.mp4`.

8. **Registro.** En el `README.md` del laboratorio: pasos, tomas, ganadora, costo total (Nano Banana + tomas cobradas), hallazgos nuevos y pendientes (veredicto, derechos, consentimiento) y los comandos `gcloud` que hicieron falta. Si un hallazgo contradice esta skill, actualízala. *Hecho cuando* el costo del `README.md` cuadra con `manifest.json` y la persona tiene el enlace a la final y a la comparación.

## Conexión con la ruta reel

Una toma final de Omni puede entrar a un reel como plano generativo: cópiala a `assets/` del proyecto reel y declárala en la escena con `visual.kind: "video"` y `visual.path`, documentando su procedencia (ver [docs/storyboard.md](../../docs/storyboard.md)). El reel sigue su propio flujo de aprobación.

## Guardarraíles

- Un rechazo por `prohibited_content` (p. ej. «photorealistic videos of minors» sobre la foto de una persona adulta) **se acepta**: no se reintenta ni se reformula para pasarlo. Se usa solo la hoja generada que ya pasó, o se le pide otra foto a la persona.
- `recitation` protege contra salidas casi idénticas a una obra existente. La salida legítima es un cambio real y planificado (ropa, producto, accesorios), acordado en el intake, nunca un retoque mínimo pensado solo para pasar el filtro.
- Toda edición o retoque del producto reenvía la imagen del producto. Sin ella, Omni inventa otra marca.
- Sin derechos sobre el video de referencia o sin consentimiento de las personas que aparecen, no se produce.
