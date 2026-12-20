// Node · Comprueba el entorno (`doctor`): versión de Node frente a package.json, Chrome, FFmpeg, FFprobe e HyperFrames.
import { resolve } from 'node:path';
import { home, readJson } from './project.mjs';
import { hyperframes, run } from './process.mjs';
import { browserPath, renderBrowserPath } from '../composition/qa.mjs';

// true si `version` (p. ej. v22.12.0) es igual o posterior a `minimum` (p. ej. 22.19.0).
export function atLeast(version, minimum) {
  const [a, b] = [version, minimum].map(v => v.replace(/^[^\d]*/, '').split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return true;
}

export async function doctor() {
  const required = (await readJson(resolve(home, 'package.json'))).engines.node.replace(/^>=\s*/, '');
  const nodeOk = atLeast(process.version, required);
  if (!nodeOk) console.warn(`Aviso: Node ${process.version} es anterior a la versión requerida ${required}. Actualízalo (ver .nvmrc).`);
  return {
    node: process.version,
    nodeRequired: '>=' + required,
    nodeOk,
    chrome: await browserPath(),
    chromeRender: await renderBrowserPath(),
    ffmpeg: (await run('ffmpeg', ['-version'])).split('\n')[0],
    ffprobe: (await run('ffprobe', ['-version'])).split('\n')[0],
    hyperframes: (await hyperframes(['--version'])).trim(),
  };
}
