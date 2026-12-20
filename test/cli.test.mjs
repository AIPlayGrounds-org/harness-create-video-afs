// La CLI (src/cli.mjs): ayuda por etapas y validación de argumentos antes de tocar el proyecto.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const exec = promisify(execFile);
const cli = fileURLToPath(new URL('../src/cli.mjs', import.meta.url));
const run = (...args) => exec(process.execPath, [cli, ...args]);

test('la ayuda lista los comandos agrupados por etapa', async () => {
  const { stdout } = await run('--help');
  for (const heading of ['1. Preparar', '2. Storyboard y revisión', '3. Composición', '4. Verificación y exportación']) {
    assert.ok(stdout.includes(heading), heading);
  }
});

test('un comando desconocido o sin proyecto muestra la ayuda y termina con error', async () => {
  await assert.rejects(run('inventado', 'projects/x'), error => error.code === 1 && /Uso: npm run reel/.test(error.stderr));
  await assert.rejects(run('produce'), error => error.code === 1 && /Uso: npm run reel/.test(error.stderr));
});

test('los argumentos obligatorios y los puertos se validan', async () => {
  await assert.rejects(run('review', 'projects/x', '80'), /Puerto inválido/);
  await assert.rejects(run('variant', 'projects/x'), /directorio de la variante/);
  await assert.rejects(run('voice-import', 'projects/x', 'gancho'), /ruta al WAV/);
});
