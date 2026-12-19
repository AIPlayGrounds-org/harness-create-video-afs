# ADR-0003 · La composición HTML guarda el montaje

- **Estado:** aceptada
- **Fecha:** 2026-11-29

## Contexto

Después de producir, la persona ajusta textos, colores, posiciones y tiempos en HyperFrames Studio. Si el harness regenerara la composición desde el storyboard en cada paso, esos ajustes se perderían.

## Decisión

La composición HTML (`index.html` del proyecto), que comparten el agente y el editor visual, es la fuente del montaje después de producirlo. El brief y la marca sirven para preparar el proyecto.

## Consecuencias

- Los cambios guardados en Studio se conservan al reabrir y aparecen en la exportación.
- `produce` actualiza una composición existente en lugar de reescribirla. Solo aplica el valor nuevo si el storyboard aprobado cambia ese mismo campo (`src/composition/produce.mjs`).
- Una variante se duplica (`variant`) para ajustar su apertura sin sobrescribir el original.
