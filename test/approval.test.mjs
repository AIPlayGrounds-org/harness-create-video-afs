import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { digest } from '../src/core/project.mjs';

const exec = promisify(execFile);
const cli = fileURLToPath(new URL('../src/cli.mjs', import.meta.url));

test('la aprobación corresponde al storyboard que ya se generó', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'harness-approval-'));
  const project = join(temp, 'reel');
  const run = (command, ...args) => exec(process.execPath, [cli, command, project, ...args]);
  try {
    const initial = JSON.parse((await run('init')).stdout);
    await assert.rejects(run('produce'), /aprueba la revisión/);
    const path = join(project, 'storyboard.json');
    const updated = JSON.parse(await readFile(path, 'utf8'));
    updated.title = 'Un nuevo título';
    await writeFile(path, JSON.stringify(updated));
    await assert.rejects(run('approve', digest(updated)), /Genera y revisa storyboard.html/);
    await assert.rejects(run('approve', initial.revision), /revisión que viste/);
    const fresh = JSON.parse((await run('storyboard')).stdout);
    await run('approve', fresh.revision.slice(0, 12));
    const receipt = JSON.parse(await readFile(join(project, 'approval.json'), 'utf8'));
    assert.equal(receipt.revision, fresh.revision);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
