# Skills de video

El harness ofrece tres rutas de producción. Cada una es una skill que el agente sigue paso a paso. La puerta de entrada siempre es `reel-director`: su paso 0 elige la ruta con la persona y deriva a las otras dos cuando corresponde.

| | Reel | Tour de producto | Omni |
|---|---|---|---|
| Skill | [`reel-director`](reel-director/WORKFLOW.md) | [`video-tour-de-producto`](video-tour-de-producto/WORKFLOW.md) | [`video-omni`](video-omni/WORKFLOW.md) |
| Para qué | Reel vertical corto con locución, variante de gancho | Lanzamiento o tour de un producto de software con la UI animada | Rehacer un video de referencia con otra persona, ropa o producto |
| Formato | 720 × 1280, 30 fps, ~20–40 s | 1920 × 1080, 30 fps, 20–40 s | El del video de referencia, 720p, 3–15 s por tramo |
| Motor | HyperFrames (HTML + GSAP), editable en Studio | Canvas 2D (`@napi-rs/canvas`) cuadro a cuadro + FFmpeg | Gemini Omni 1.2 Flash y Nano Banana Pro en Vertex AI + FFmpeg |
| Cómo se ejecuta | `npm run reel -- …` (CLI del harness) | `node render.cjs …` desde una copia de `prototipo/` | `python skills/video-omni/scripts/omni.py …` |
| Punto de aprobación | Revisión del storyboard (`approval.json`) | `storyboard.md` aprobado antes de animar | Intake escrito y hojas de referencia aprobadas antes de editar |
| Costo | Local, sin APIs de pago | Local, sin APIs de pago | APIs de pago (≈ US$0,07 por segundo de video + hojas) |
| Carpeta de trabajo | `projects/<reel>/` | `projects/tour-<slug>/` | `projects/omni-<slug>/` (`OMNI_LAB`) |
| Requisitos extra | Los de `npm run reel -- doctor` | Fuentes y banco de efectos con licencia | `gcloud`, proyecto de Vertex AI, bucket, `requirements.txt` de la skill |

Las rutas se combinan. Una toma final de Omni o un recorte del tour pueden entrar a un reel como medio de una escena (`visual.kind: "video"`, ver [docs/storyboard.md](../docs/storyboard.md)).

## Cómo está organizada una skill

```
skills/<skill>/WORKFLOW.md          flujo completo, compartido por los dos agentes
skills/<skill>/references/          detalle que el flujo cita (reglas, recetas, contratos)
skills/<skill>/scripts|prototipo/   código propio de la ruta, si no usa la CLI del harness
.claude/skills/<skill>/SKILL.md     entrada para Claude Code: nombre, descripción y enlace al flujo
.agents/skills/<skill>/SKILL.md     entrada para Codex: idéntica a la de Claude
```

Los dos `SKILL.md` de cada skill deben ser idénticos ([ADR-0002](../docs/adr/0002-skill-y-comandos-compartidos.md)). La descripción del `SKILL.md` es lo que el agente lee para decidir cuándo usar la skill: escríbela con los pedidos concretos que la activan.

## Agregar una ruta nueva

1. Crea `skills/<skill>/WORKFLOW.md` con pasos numerados, cada uno con su condición de «hecho cuando», y un punto de aprobación antes de gastar o producir.
2. Crea los dos `SKILL.md` con el mismo contenido.
3. Agrega la ruta a la tabla del paso 0 de [`reel-director/WORKFLOW.md`](reel-director/WORKFLOW.md) y a la tabla de arriba.
4. Nada de datos internos en el repo (cuentas, buckets, rutas personales): pídelos por variables de entorno y documéntalas en el flujo.
5. Si la ruta cambia una decisión de arquitectura, regístrala en [`docs/adr/`](../docs/adr/README.md).
