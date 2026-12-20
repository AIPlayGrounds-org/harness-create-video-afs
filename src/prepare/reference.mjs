// Node · Etapa 1 (Preparar): extrae una hoja de 12 fotogramas del tramo declarado en brief.reference (`reference`).
import { mkdir } from 'node:fs/promises';
import { digest, file, localFile, readStoryboard, saveJson } from '../core/project.mjs';
import { probe, run } from '../core/process.mjs';
import { writeStoryboard } from '../storyboard/page.mjs';

export async function reference(project) {
  const board = await readStoryboard(project);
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
  return writeStoryboard(project);
}
