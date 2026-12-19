# Dirección de un video

## 0. Elige la ruta

Este flujo es la puerta de entrada del harness. Antes de la entrevista, decide con la persona qué tipo de video necesita. Si el pedido ya lo deja claro, declara la ruta elegida y sigue.

| Si pide… | Ruta | Sigue en |
|---|---|---|
| Un reel vertical corto (redes, demo de software, variante de gancho) con locución y edición en Studio | **Reel** | Este flujo, desde el paso 1 |
| Un video de lanzamiento, product tour o explainer de SaaS en horizontal, con la interfaz animada como protagonista | **Tour de producto** | [`skills/video-tour-de-producto/WORKFLOW.md`](../video-tour-de-producto/WORKFLOW.md) |
| «Este video/comercial, pero con mi persona o mi producto»: rehacer un video de referencia conservando su cámara y su ritmo | **Omni** | [`skills/video-omni/WORKFLOW.md`](../video-omni/WORKFLOW.md) |

Ten en cuenta al decidir:

- **Reel** es la ruta base del taller: local, sin APIs de pago.
- **Tour de producto** también es local, pero se programa cuadro a cuadro y pide los tokens de diseño del producto.
- **Omni** usa APIs de pago de Google Cloud y exige derechos sobre la referencia y el consentimiento de las personas. Confirma el costo antes de empezar.
- Las rutas se combinan. Una toma de Omni puede entrar a un reel como plano (`visual.kind: "video"`). Un recorte del tour también puede entrar a un reel como medio de una escena.

Comparación completa en [`skills/README.md`](../README.md).

## 1. Entrevista creativa

Lee el brief, el storyboard existente y los medios locales que la persona señaló. Recupera las respuestas que ya estén claras. Si falta una decisión de alto impacto, ofrece una recomendación concreta que se pueda aceptar con un sí.

- **Rápido** es el modo del taller. Haz una ronda con las decisiones pendientes. Declara los supuestos reversibles y deja que la persona los corrija.
- **Dirigido** usa rondas al estilo de grill-me. Agrupa las decisiones independientes, espera las respuestas y vuelve a calcular qué preguntas ya tienen sus requisitos decididos. Pide la conformidad explícita antes de generar el storyboard.

Cierra objetivo, público, plataforma, gancho, prueba, CTA, duración, marca, estilo, guion hablado, origen de voz, subtítulos, recursos disponibles y presupuesto. Usa el preset vertical del taller. En la ruta base, trabaja con medios locales y sin cargos de API multimedia.

### Video de referencia

Pide el archivo o enlace, el tramo y los rasgos que le interesan a la persona. Pregunta si el material es propio, autorizado o se usa como inspiración. Para inspiración, traslada el ritmo, mecanismo de movimiento y estructura a un guion, marca y recursos propios. Para material propio o autorizado, acuerda la fidelidad deseada. Distingue observaciones de hipótesis y atribuye la referencia.

Usa la skill reanimate cuando esté disponible y el entorno la soporte. Solicita análisis y comparación del movimiento del tramo, con hitos y tiempos observables. Lleva solo los hallazgos aplicables al storyboard. Con archivos locales, `npm run reel -- reference <proyecto>` genera una hoja de cuadros para el recorrido base en Windows. Ante un enlace, usa los medios que la persona pueda aportar legítimamente.

## 2. Storyboard visible

Inicializa una carpeta nueva con `npm run reel -- init <proyecto>`. Usa [el ejemplo Pulso](../../examples/pulso/storyboard.json) como contrato para reemplazar los detalles de la demo. Mantén la voz `demo` solo para el guion exacto de Pulso. Usa `kokoro` para un guion nuevo, `wav` para voz propia o VoiceStudio y `none` para una escena sin narración.

Cada escena tiene ID, propósito, duración, texto visible, texto hablado, movimiento, transición, sonido y medios. Distingue los medios disponibles de los pendientes. En referencias, llena `brief.reference` y añade a las escenas los rasgos concretos que se van a reproducir. Si hay un plano generativo preparado, úsalo como un video local con procedencia documentada.

Traduce la dirección visual a colores y tipografía en `brand`, y a encuadres y medios por escena. Usa `visual.framing: "media-first"` si conviene mostrar el producto antes del titular. Para recursos dibujados, elige `visual.treatment: "typographic"` si la idea es verbal, o `"chart"` solo cuando la escena requiera una gráfica ilustrativa. Prioriza referencias y medios propios cuando el estilo dependa de fotografía, recortes o capturas de producto.

Ejecuta `npm run reel -- review-start <proyecto>`. El comando genera el storyboard, levanta o reutiliza la vista web local y devuelve su URL. Comparte esa URL en el chat. Indica que la persona puede aprobar la revisión desde la vista. Cambios de guion, marca, orden o duración global vuelven al storyboard. Si la vista sigue abierta después de editar el plan, ejecuta `storyboard` para actualizarla.

## 3. Produce y abre el editor

Si la persona eligió VoiceStudio, dirige la revisión al panel de locución del mismo enlace para grabar o subir una muestra propia o autorizada, generar tomas y elegirlas por escena. La vista muestra la nueva revisión al aceptar una toma. Si prefieren importar un WAV ya preparado, confirma qué guion lee el archivo y usa `npm run reel -- voice-import <proyecto> <escena> "<ruta al WAV>"`. Puede acompañarlo un SRT.

Cuando la persona aprueba desde la web, el harness prepara la composición e inicia HyperFrames Studio. Si aprobó expresamente en el chat, registra el hash con `approve`, ejecuta `produce` y ejecuta `studio-start` para compartir la URL del editor. La composición HTML guarda el montaje.

## 4. Verifica y entrega

Ejecuta `check`. Corrige tiempos inválidos, archivos faltantes y textos fuera de zona segura. Revisa posibles solapes y escucha el pase de audio. Ejecuta `render` y comprueba que existe el MP4 con su SRT. Con `variant`, duplica la carpeta y edita el gancho. Mantén comparables las demás escenas. Entrega enlaces al storyboard, HTML editable, MP4 y SRT. Indica qué parte del flujo quedó verificada.
