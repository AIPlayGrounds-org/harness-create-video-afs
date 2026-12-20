// Node · Etapa 1 (Preparar): crea un proyecto de práctica copiando el storyboard y la cama musical de Pulso (`init`).
import { cp, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { exists, file, home } from '../core/project.mjs';
import { writeStoryboard } from '../storyboard/page.mjs';

async function fresh(path) {
  if (await exists(path)) throw new Error('La carpeta de destino ya existe: ' + path);
  await mkdir(dirname(path), { recursive: true });
}

export async function init(project) {
  await fresh(project);
  await mkdir(project);
  const demo = resolve(home, 'examples/pulso');
  await cp(resolve(demo, 'storyboard.json'), file(project, 'storyboard.json'), { errorOnExist: true, force: false });
  await mkdir(file(project, 'assets'));
  await cp(resolve(demo, 'audio/cama.wav'), file(project, 'assets/cama.wav'), { errorOnExist: true, force: false });
  return writeStoryboard(project);
}
