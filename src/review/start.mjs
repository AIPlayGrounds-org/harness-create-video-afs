// Node · Levanta o reutiliza el servidor de revisión en segundo plano y devuelve su URL (`review-start`).
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { closeSync, openSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { file, readJson } from '../core/project.mjs';
import { writeStoryboard } from '../storyboard/page.mjs';

async function running(project, id) {
  try {
    const state = await readJson(file(project, '.harness/review-server.json'));
    if ((id && state.id !== id) || !/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(state.url)) return null;
    const reply = await fetch(state.url + '/_status', { signal: AbortSignal.timeout(850), redirect: 'error' });
    return reply.ok && (await reply.json()).id === state.id ? state : null;
  } catch { return null; }
}

export async function startReview(project, port = '0') {
  const existing = await running(project);
  if (existing) {
    await writeStoryboard(project);
    return existing;
  }
  const id = randomUUID();
  await mkdir(file(project, '.harness'), { recursive: true });
  const log = file(project, '.harness/review-server.log');
  const fd = openSync(log, 'a');
  let child;
  try {
    child = spawn(process.execPath, [process.argv[1], 'review', project, port], {
      detached: true, windowsHide: true, stdio: ['ignore', fd, fd],
      env: { ...process.env, REEL_REVIEW_ID: id },
    });
  } finally { closeSync(fd); }
  let failed;
  child.once('error', error => { failed = error.message; });
  child.once('exit', code => { failed = 'El servidor terminó con código ' + code; });
  child.unref();
  for (let i = 0; i < 90 && !failed; i += 1) {
    const state = await running(project, id);
    if (state) return state;
    await sleep(350);
  }
  throw new Error((failed || 'El servidor local todavía no está disponible.') + ' Revisa ' + log);
}
