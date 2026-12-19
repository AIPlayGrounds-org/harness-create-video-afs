// Node · Abre HyperFrames Studio sobre la composición aprobada (`studio-start`).
import { approved, digest, file, readJson } from '../core/project.mjs';
import { hyperframes } from '../core/process.mjs';

export async function startStudio(project) {
  const storyboard = await approved(project);
  const production = await readJson(file(project, '.harness/production.json'));
  if (production.revision !== digest(storyboard)) throw new Error('Prepara la revisión aprobada antes de abrir Studio.');
  process.env.HYPERFRAMES_TELEMETRY_DISABLED = '1';
  const output = await hyperframes(['preview', project, '--background', '--no-open', '--json'], { cwd: project });
  const result = JSON.parse(output.trim()).result;
  const studioUrl = result?.studioUrl;
  if (typeof studioUrl !== 'string' || !/^http:\/\/127\.0\.0\.1:\d{2,5}\//.test(studioUrl)) {
    throw new Error('HyperFrames no devolvió una URL local de Studio.');
  }
  return studioUrl;
}
