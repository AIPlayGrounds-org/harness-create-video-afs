// Node · Ejecuta procesos externos (FFmpeg, FFprobe, HyperFrames) y devuelve su salida.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { home } from './project.mjs';

export function run(command, args, { cwd, input, interactive = false } = {}) {
  return new Promise((accept, reject) => {
    const child = spawn(command, args, {
      cwd, windowsHide: !interactive,
      stdio: interactive ? 'inherit' : ['pipe', 'pipe', 'pipe'],
    });
    let out = '', err = '';
    child.once('error', error => reject(new Error(command + ': ' + error.message)));
    if (!interactive) {
      child.stdout.setEncoding('utf8').on('data', chunk => { out += chunk; });
      child.stderr.setEncoding('utf8').on('data', chunk => { err += chunk; });
      child.stdin.on('error', () => {});
      child.stdin.end(input);
    }
    child.once('close', (code, signal) => {
      if (code === 0 || (interactive && signal === 'SIGINT')) accept(out);
      else reject(new Error(command + ' terminó (' + (code ?? signal) + ')\n' + (err || out).slice(-6500)));
    });
  });
}

export async function hyperframes(args, options) {
  const folder = resolve(home, 'node_modules', 'hyperframes');
  const pkg = JSON.parse(await readFile(resolve(folder, 'package.json'), 'utf8'));
  return run(process.execPath, [resolve(folder, typeof pkg.bin === 'string' ? pkg.bin : pkg.bin.hyperframes), ...args], options);
}

export async function probe(filename) {
  return JSON.parse(await run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', filename]));
}
