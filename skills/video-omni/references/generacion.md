# Generar desde cero (sin video de referencia editable)

Para un comercial original, o cuando no hay derechos para editar la referencia. Sale de las versiones v1–v3 del laboratorio interno del café. La coreografía queda aproximada y la variación entre tomas es grande (B1 33/35 contra B2 27/35, con el mismo prompt).

- **Prompt con timeline** por momentos («0–1.5 s: …, 1.5–2.5 s: crane up…»). Omni sigue hasta 9 momentos en una toma. Física explícita: «exactly one cup», arco bajo gravedad, la tapa salta, cinta de café que se rompe en gotas.
- **Hojas igual que en la edición** (`hojas.md`). Son la diferencia entre 23/35 y 33/35.
- **Planos de ≤ 7 s unidos por el último cuadro**: el plano 2 arranca con el último cuadro del plano 1 como `--first-frame`. Elimina objetos duplicados (cuando un objeto sale de cuadro, Omni «repone» otro) y no deja costura.
- **Un clip de 3 s con licencia como `--ref-video`** es la palanca de la cámara lenta, del rack focus y del plano a través de un objeto. Sin él, solo se aproxima (S2-REF-2 ganó a FLF y EXT).
- **Primer cuadro fijo** solo si el arranque exacto importa: le quita fuerza a la cámara lenta.
- **Último cuadro fijo, mejor no**: fuerza la composición. El packshot va como referencia.
- **Sincronía con audio**: los eventos llegan ≈ 0,5 s tarde. Pedí el plano algo más largo, detectá el golpe del audio (envolvente de energía, ventanas de 50 ms) y cortá el video en el evento.
- El enfoque selectivo extremo no sale por prompt, solo con un clip de referencia que lo tenga.
- Presupuestá 2–3 tomas por plano y elegí con puntaje (identidad, ropa, producto, coreografía, rampa, artefactos).
