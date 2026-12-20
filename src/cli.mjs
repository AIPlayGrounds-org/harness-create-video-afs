// Node · Punto de entrada de `npm run reel`: valida los argumentos de cada comando y llama al módulo de su etapa.
// La lógica vive en los módulos; este archivo solo traduce la línea de comandos.
import { resolve } from 'node:path';
import { doctor } from './core/doctor.mjs';
import { init } from './prepare/init.mjs';
import { reference } from './prepare/reference.mjs';
import { writeStoryboard } from './storyboard/page.mjs';
import { approveRevision } from './storyboard/approval.mjs';
import { serveReview } from './review/server.mjs';
import { startReview } from './review/start.mjs';
import { produce } from './composition/produce.mjs';
import { openStudio, startStudio } from './composition/studio.mjs';
import { variant } from './composition/variant.mjs';
import { render, verify } from './composition/render.mjs';
import { importVoice, voiceStudio } from './voice/narration.mjs';

const usage = `Uso: npm run reel -- <comando> <proyecto> [argumento]

1. Preparar
  init                                 Crea un proyecto de práctica desde Pulso
  reference                            Extrae fotogramas del tramo declarado en el brief
2. Storyboard y revisión
  storyboard                           Crea la vista HTML de revisión
  review-start                         Levanta la revisión en segundo plano y devuelve la URL
  review [puerto]                      Sirve la revisión en primer plano
  approve <revisión>                   Registra la aprobación explícita de una revisión
3. Composición
  produce                              Crea o actualiza la composición de la revisión aprobada
  studio-start                         Levanta HyperFrames Studio en segundo plano y devuelve la URL
  studio [puerto]                      Abre HyperFrames Studio en primer plano
  variant <nuevo-proyecto>             Duplica el proyecto y conserva el original
4. Verificación y exportación
  check                                Verifica geometría, tiempos y recursos
  render                               Exporta MP4 y SRT en renders/
Voz
  voice-import <escena> <WAV> [SRT]    Importa una locución y actualiza el storyboard
  voice-voicestudio <escena> [perfil]  Genera e importa voz desde VoiceStudio local
Utilidades
  doctor                               Verifica Node, FFmpeg, FFprobe, Chrome e HyperFrames

Este CLI cubre la ruta «reel». Las rutas «tour de producto» y «Omni» se ejecutan con sus skills:
ver skills/README.md.`;

// Puerto local válido (1024–65535). `allowAny` acepta 0 para que el sistema elija uno libre.
function port(value, fallback, { allowAny = false } = {}) {
  const chosen = value ?? fallback;
  if (allowAny && chosen === '0') return chosen;
  if (!/^\d{2,5}$/.test(chosen) || Number(chosen) < 1024 || Number(chosen) > 65535) throw new Error('Puerto inválido.');
  return chosen;
}

function required(value, message) {
  if (!value) throw new Error(message);
  return value;
}

// Cada comando recibe la ruta absoluta del proyecto y los argumentos restantes. Lo que devuelve se imprime.
const commands = {
  // 1. Preparar
  init: project => init(project),
  reference: project => reference(project),
  // 2. Storyboard y revisión
  storyboard: project => writeStoryboard(project),
  'review-start': (project, [chosen]) => startReview(project, chosen),
  review: (project, [chosen]) => serveReview(project, port(chosen, '3004', { allowAny: true })),
  approve: (project, [revision]) => approveRevision(project, revision),
  // 3. Composición
  produce: project => produce(project),
  'studio-start': async project => ({ url: await startStudio(project) }),
  studio: (project, [chosen]) => openStudio(project, port(chosen, '3002')),
  variant: (project, [target]) => variant(project, resolve(required(target, 'Indica el directorio de la variante.'))),
  // 4. Verificación y exportación
  check: async project => { await verify(project); },
  render: project => render(project),
  // Voz
  'voice-import': async (project, [scene, wav, srt]) => {
    if (!scene || !wav) throw new Error('Indica el ID de escena y la ruta al WAV que lee su guion.');
    return { ...await importVoice(project, scene, resolve(wav), srt ? resolve(srt) : undefined), storyboard: await writeStoryboard(project) };
  },
  'voice-voicestudio': async (project, [scene, profile]) => {
    required(scene, 'Indica el ID de escena que VoiceStudio debe narrar.');
    return { ...await voiceStudio(project, scene, profile), storyboard: await writeStoryboard(project) };
  },
};

async function main() {
  const [command, path, ...args] = process.argv.slice(2);
  if (!command || command === '--help') return console.log(usage);
  if (command === 'doctor') return console.log(JSON.stringify(await doctor(), null, 2));
  const handler = Object.hasOwn(commands, command) ? commands[command] : null;
  if (!handler || !path) throw new Error(usage);
  const result = await handler(resolve(path), args);
  if (result) console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
