# Harness de video de AI Playgrounds

El taller de AI for Software produce un reel de una demo de software y una variante para comparar sus ganchos.

## Lenguaje

**Harness**
Conjunto de instrucciones, comandos y recursos que convierte un **brief** aprobado en un reel editable y exportable.

**Brief**
Encargo que define a quién se dirige el reel, qué demuestra y qué acción propone.

**Storyboard**
Plan visual que el agente presenta para aprobación antes de producir el reel. Contiene la dirección de marca, el formato, el guion de **narración**, la línea de tiempo y una vista de cada **escena**.

**Escena**
Tramo del reel con una función narrativa. En la demo del taller, las funciones son gancho, prueba visual y llamada a la acción.

**Gancho**
Apertura del reel que presenta el problema o muestra el resultado de la demo.

**Variante**
Versión del reel que cambia el **gancho** y conserva la prueba visual y la llamada a la acción para hacer comparable la apertura.

**Composición**
Representación editable de cómo se organizan las **escenas** y sus medios en el tiempo.

**Editor visual**
Interfaz de navegador para previsualizar, cambiar y guardar una **composición**.

**Narración**
Pista de voz del reel. Puede proceder de una voz sintetizada o de una grabación importada.

**Línea de tiempo**
Distribución temporal de las **escenas** y las capas de imagen, voz, subtítulos y efectos.

**Zona segura**
Región de la imagen donde los textos y elementos críticos deben permanecer visibles para el formato de publicación elegido.

**Referencia de video**
Pieza aportada como ejemplo de composición, ritmo o movimiento para orientar un nuevo **storyboard**.

**Revisión**
Versión concreta de un **storyboard**, identificada por el hash de `storyboard.json`. Cualquier cambio en el archivo crea una revisión nueva.

**Aprobación**
Conformidad explícita de la persona con una **revisión**. Se guarda en `approval.json` y es requisito para producir la **composición**.

**Vista de revisión**
Página local que levanta `review-start` para revisar el **storyboard**, escuchar la **narración** y aprobar. Incluye la mesa de revisión (las tarjetas de cada **escena**; en el código, `desk`) y el **panel de locución**.

**Panel de locución**
Parte de la **vista de revisión** que graba o sube una muestra de voz, genera tomas con VoiceStudio por **escena** y aplica la elegida.

**Ruta**
Forma de producir un video con el harness: **reel**, **tour de producto** u **Omni**. Cada ruta es una skill con su propio flujo y su propio punto de **aprobación**.

**Reel**
Video vertical corto (720 × 1280) producido con la CLI del harness y editable en el **editor visual**. Es la ruta base del taller.

**Tour de producto**
Video horizontal de lanzamiento o recorrido de un producto de software, en el que la interfaz animada cuenta la historia. Se dibuja cuadro a cuadro en Canvas.

**Omni**
Ruta que edita un **video de referencia** con Gemini Omni para cambiar la persona, la ropa o el producto, y conserva la cámara y los tiempos del original.

**Hoja de referencia**
Imagen generada que fija la identidad de una persona, su ropa, sus accesorios o un producto, para que la **ruta** Omni los reproduzca igual en todas las tomas.
