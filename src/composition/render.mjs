// Node · Etapa 4 (Verificación y exportación): `check` imprime el informe de qa.mjs y frena si hay problemas;
// `render` exporta con HyperFrames y comprueba que el MP4 cumpla el preset del taller antes de entregarlo.
import { mkdir, rename } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { file, writeAtomic } from '../core/project.mjs';
import { hyperframes, probe } from '../core/process.mjs';
import { writeSrt } from '../voice/narration.mjs';
import { check, renderBrowserPath } from './qa.mjs';

export async function verify(project) {
  const result = await check(project);
  console.log(JSON.stringify(result.report, null, 2));
  if (result.report.problems.length) throw new Error('Corrige los problemas de qa.json antes de exportar.');
  return result;
}

export async function render(project) {
  const { cues, duration } = await verify(project);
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
