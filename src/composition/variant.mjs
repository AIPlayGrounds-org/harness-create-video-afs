// Node · Duplica un proyecto para crear una variante sin tocar el original.
import { cp, mkdir, readdir } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { exists } from '../core/project.mjs';

export async function variant(project, target) {
  const name = relative(project, target);
  if (!name || (!isAbsolute(name) && name !== '..' && !name.startsWith('..' + sep))) {
    throw new Error('La variante debe estar fuera del proyecto original.');
  }
  if (await exists(target)) throw new Error('La carpeta de destino ya existe: ' + target);
  await mkdir(dirname(target), { recursive: true });
  await mkdir(target);
  for (const entry of await readdir(project)) {
    if (entry === 'renders' || entry === 'qa.json') continue;
    await cp(join(project, entry), join(target, entry), { recursive: true, errorOnExist: true, force: false });
  }
  return target;
}
