# Sonido

Sin voz por defecto: **música + efectos**. Cada efecto lo causa algo en pantalla; una sola paleta; moderación.

## Banco de efectos

Un banco con licencia y su índice `sfx-bank.json` (rol, onset, pico, fin, nivel frente a la música `bed_db`, intervalo mínimo), en `prototipo/sfx/` o en la carpeta que indique `TOUR_SFX`. El de la v5 tenía 110 archivos renderizados con earshot y es interno del equipo: pide a la persona la ruta o el banco que vaya a usar. Alineá cada toma por su **onset** (golpes) o por su **pico** (whoosh, riser), con el offset del rol, respetá el intervalo mínimo y rotá las tomas para que no suene repetido.

## Mapa rol → evento (v5: 65 efectos en 30 s)

| Rol | Evento en pantalla |
|---|---|
| `pop` | entra una ficha, un aviso, un adjunto, un still |
| `key` / `key.space` | cada tecla del tecleo |
| `click` | clic del cursor |
| `click.confirm` | el botón que dispara la acción principal (Enviar) |
| `snap` | un toggle o selector que se desliza; un morph de ícono |
| `tick` / `tick.crisp` | cada check de la cascada; un contador que sube |
| `tock` | el riffle de un mazo |
| `whoosh.short` | match cut, vuelo de elementos, reparto |
| `whoosh.long` | paneo grande, barrido de formas, zoom a través de un botón |
| `swell` | aura que florece; antes del resultado |
| `land` / `land.light` | aterriza una tarjeta, llega un formato, aparece el CTA |
| `bell` | estado logrado ("plan aprobado", "render listo") |
| `hit` | el logo |

Guardá `placements.json` con efecto → cuadro → evento: es lo que permite revisar la sincronía sin escuchar.

## Música

- Una cama sintetizada por código (pad, arpegio, bajo y percusión suave; p. ej. 100 BPM en La menor) que **sigue la forma del storyboard**: tensión en el problema, apertura en el producto, resolución en el resultado y un acorde que queda en el logo. Sin samples ni pistas de terceros sin licencia.
- Una música generada (p. ej. con Lyria) suena más producida que la cama sintetizada, pero es un servicio de pago: acuérdalo antes.
- **Ducking**: la música baja con cada efecto fuerte según su `bed_db`, ataque ~40 ms y relevo ~260 ms; fade de entrada y salida.

## Mezcla y loudness

- Sumá el **bus de efectos en Node** a la muestra exacta de cada efecto y mezclá en ffmpeg solo dos entradas (`amix normalize=0`): con decenas de entradas ffmpeg abre un hilo por cada una y choca con los límites de memoria.
- `loudnorm` en dos pasadas: **−14 LUFS integrados, true peak ≤ −1 dBTP** (estándar de redes). Medí con `ebur128` sobre el MP4 final e informá LUFS, true peak y LRA.
- Niveles de partida que funcionaron: música −7 dB, bus de efectos −5 dB (se ajustan en una línea).
- Un agente no puede escuchar: verificá por cuadro y por métricas, y pedí una escucha humana para el balance.
