// Utilidades de las pruebas: proyectos descartables creados desde la demo Pulso.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { init } from '../src/prepare/init.mjs';
import { approveRevision } from '../src/storyboard/approval.mjs';
import { writeStoryboard } from '../src/storyboard/page.mjs';

// Crea una carpeta temporal con un proyecto `reel` inicializado. Borra la carpeta al terminar `body`.
export async function withProject(body) {
  const temp = await mkdtemp(join(tmpdir(), 'harness-test-'));
  const project = join(temp, 'reel');
  try {
    const first = await init(project);
    return await body({ project, temp, revision: first.revision });
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

export const readStoryboardFile = async project => JSON.parse(await readFile(join(project, 'storyboard.json'), 'utf8'));
export const writeStoryboardFile = (project, value) => writeFile(join(project, 'storyboard.json'), JSON.stringify(value, null, 2));

// Regenera la vista y aprueba la revisión resultante, como haría la persona desde la web.
export async function reviewAndApprove(project) {
  const { revision } = await writeStoryboard(project);
  await approveRevision(project, revision);
  return revision;
}
