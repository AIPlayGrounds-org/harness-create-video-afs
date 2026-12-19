// Node · Punto de entrada de `npm run reel`: interpreta el comando y llama a la etapa que corresponde.
import { cp, mkdir, rename } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { approveBoard, writeBoard } from './storyboard/board.mjs';
import { produce } from './composition/produce.mjs';
import { approved, digest, exists, file, home, localFile, plan, readJson, saveJson, writeAtomic } from './core/project.mjs';
import { hyperframes, probe, run } from './core/process.mjs';
import { browserPath, check, renderBrowserPath } from './composition/qa.mjs';
import { importVoice, voiceStudio, writeSrt } from './voice/narration.mjs';
import { serveReview } from './review/server.mjs';
import { variant } from './composition/variant.mjs';
import { startReview } from './review/start.mjs';
import { startStudio } from './composition/studio.mjs';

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

const atLeast = (version, minimum) => {
  const [a, b] = [version, minimum].map(v => v.replace(/^[^\d]*/, '').split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return true;
};

async function fresh(path) {
  if (await exists(path)) throw new Error('La carpeta de destino ya existe: ' + path);
  await mkdir(dirname(path), { recursive: true });
}

async function init(project) {
  await fresh(project);
  await mkdir(project);
  const demo = resolve(home, 'examples/pulso');
  await cp(resolve(demo, 'storyboard.json'), file(project, 'storyboard.json'), { errorOnExist: true, force: false });
  await mkdir(file(project, 'assets'));
  await cp(resolve(demo, 'audio/cama.wav'), file(project, 'assets/cama.wav'), { errorOnExist: true, force: false });
  return writeBoard(project);
}

async function geometry(project) {
  const result = await check(project);
  console.log(JSON.stringify(result.report, null, 2));
  if (result.report.problems.length) throw new Error('Corrige los problemas de qa.json antes de exportar.');
  return result;
}

async function render(project) {
  const { cues, duration } = await geometry(project);
  const path = file(project, 'renders');
  await mkdir(path, { recursive: true });
  process.env.PUPPETEER_EXECUTABLE_PATH = await renderBrowserPath();
  process.env.HYPERFRAMES_TELEMETRY_DISABLED = '1';
  const tmp = file(path, '.reel-' + randomUUID() + '.mp4');
  await hyperframes(['render', project, '--output', tmp, '--format', 'mp4', '--fps', '30',
    '--quality', 'looks', '--workers', '1'], { cwd: project, interactive: true });
  const probeInfo = await probe(tmp);
  const video = probeInfo.streams.find(s => s.codec_type === 'video');
  const audio = probeInfo.streams.find(s => s.codec_type === 'audio');
  const fps = video?.avg_frame_rate?.split('/').map(Number) || [0,1];
  if (video?.width !== 720 || video?.height !== 1280 || video?.codec_name !== 'h264' ||
      fps[0] / fps[1] !== 30 || audio && audio.codec_name !== 'aac' ||
      Math.abs(Number(probeInfo.format.duration) - duration) > 0.12) {
    throw new Error('El MP4 de prueba no cumple el preset del taller.');
  }
  const output = file(path, 'reel.mp4');
  await rename(tmp, output);
  await writeAtomic(file(path, 'reel.srt'), writeSrt(cues));
  return { video: output, captions: file(path, 'reel.srt') };
}

async function reference(project) {
  const board = await plan(project);
  const ref = board.brief.reference;
  if (!ref) throw new Error('Declara primero el tramo en brief.reference.');
  const source = await localFile(project, ref.path);
  const info = await probe(source);
  if (!info.streams.some(stream => stream.codec_type === 'video') || ref.end > Number(info.format.duration) + 0.04) {
    throw new Error('El tramo debe caber en el video de referencia.');
  }
  const filename = 'review/referencia-' + digest([ref.path, ref.start, ref.end]).slice(0, 10) + '.jpg';
  await mkdir(file(project, 'review'), { recursive: true });
  await run('ffmpeg', ['-hide_banner','-loglevel','error','-y','-ss',String(ref.start),'-t',String(ref.end-ref.start),'-i',source,
    '-vf','fps=' + (12 / (ref.end - ref.start)) + ',scale=200:320:force_original_aspect_ratio=decrease,pad=200:320:(ow-iw)/2:(oh-ih)/2:color=black,tile=4x3:padding=4',
    '-frames:v','1',file(project,filename)]);
  ref.sheet = filename;
  await saveJson(file(project, 'storyboard.json'), board);
  return writeBoard(project);
}

async function main() {
  const [command, path, arg, source, captions] = process.argv.slice(2);
  if (!command || command === '--help') return console.log(usage);
  if (command === 'doctor') {
    const required = (await readJson(resolve(home, 'package.json'))).engines.node.replace(/^>=\s*/, '');
    const nodeOk = atLeast(process.version, required);
    if (!nodeOk) console.warn(`Aviso: Node ${process.version} es anterior a la versión requerida ${required}. Actualízalo (ver .nvmrc).`);
    console.log(JSON.stringify({
      node: process.version,
      nodeRequired: '>=' + required,
      nodeOk,
      chrome: await browserPath(),
      chromeRender: await renderBrowserPath(),
      ffmpeg: (await run('ffmpeg',['-version'])).split('\n')[0],
      ffprobe: (await run('ffprobe',['-version'])).split('\n')[0],
      hyperframes: (await hyperframes(['--version'])).trim(),
    }, null, 2));
    return;
  }
  if (!path) throw new Error(usage);
  const project = resolve(path);
  let result;
  switch (command) {
    case 'init': result = await init(project); break;
    case 'storyboard': result = await writeBoard(project); break;
    case 'review': {
      const port = arg ?? '3004';
      if (port !== '0' && (!/^\d{2,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535)) throw new Error('Puerto inválido.');
      await serveReview(project, port);
      break;
    }
    case 'review-start': result = await startReview(project, arg); break;
    case 'approve': result = await approveBoard(project, arg); break;
    case 'produce': result = await produce(project); break;
    case 'voice-import': {
      if (!arg || !source) throw new Error('Indica el ID de escena y la ruta al WAV que lee su guion.');
      result = {
        ...await importVoice(project, arg, resolve(source), captions ? resolve(captions) : undefined),
        storyboard: await writeBoard(project),
      };
      break;
    }
    case 'voice-voicestudio': {
      if (!arg) throw new Error('Indica el ID de escena que VoiceStudio debe narrar.');
      result = { ...await voiceStudio(project, arg, source), storyboard: await writeBoard(project) };
      break;
    }
    case 'studio': {
      const board = await approved(project);
      const current = await readJson(file(project, '.harness/production.json'));
      if (current.revision !== digest(board)) throw new Error('Ejecuta produce para abrir la revisión aprobada.');
      const port = arg ?? '3002';
      if (!/^\d{2,5}$/.test(port) || Number(port) < 1024 || Number(port) > 65535) throw new Error('Puerto inválido.');
      process.env.HYPERFRAMES_TELEMETRY_DISABLED = '1';
      await hyperframes(['preview', project, '--foreground', '--port', port], { cwd: project, interactive: true });
      break;
    }
    case 'studio-start': result = { url: await startStudio(project) }; break;
    case 'check': await geometry(project); break;
    case 'render': result = await render(project); break;
    case 'variant': {
      if (!arg) throw new Error('Indica el directorio de la variante.');
      result = await variant(project, resolve(arg));
      break;
    }
    case 'reference': result = await reference(project); break;
    default: throw new Error(usage);
  }
  if (result) console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
