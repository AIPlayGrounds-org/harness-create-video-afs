// Utilidades compartidas (src/core): versión de Node, hash de revisión, contrato del storyboard y contraste.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { atLeast } from '../src/core/doctor.mjs';
import { digest, readStoryboard, timeline } from '../src/core/project.mjs';
import { readable } from '../src/core/palette.mjs';
import { readStoryboardFile, withProject, writeStoryboardFile } from './helpers.mjs';

test('doctor compara versiones de Node por número, no como texto', () => {
  assert.equal(atLeast('v22.19.0', '22.19.0'), true);
  assert.equal(atLeast('v22.12.0', '22.19.0'), false);
  assert.equal(atLeast('v23.0.0', '22.19.0'), true);
  assert.equal(atLeast('v22.100.0', '22.19.0'), true);
});

test('el hash de la revisión depende de todo el contenido del storyboard', () => {
  const plan = { title: 'Pulso', scenes: [{ id: 'gancho' }] };
  assert.equal(digest(plan), digest(structuredClone(plan)));
  assert.notEqual(digest(plan), digest({ ...plan, title: 'Pulso 2' }));
});

test('el storyboard de Pulso cumple el contrato y uno inválido se rechaza con la ruta del campo', async () => {
  await withProject(async ({ project }) => {
    const storyboard = await readStoryboard(project);
    assert.equal(storyboard.format.width, 720);

    const broken = await readStoryboardFile(project);
    broken.scenes[0].voice.mode = 'robot';
    await writeStoryboardFile(project, broken);
    await assert.rejects(readStoryboard(project), /\/scenes\/0\/voice\/mode/);
  });
});

test('las escenas duplicadas o que no caen en un fotograma exacto se rechazan', async () => {
  await withProject(async ({ project }) => {
    const plan = await readStoryboardFile(project);
    await writeStoryboardFile(project, { ...plan, scenes: [plan.scenes[0], plan.scenes[0]] });
    await assert.rejects(readStoryboard(project), /ID de escena duplicado/);

    plan.scenes[0].duration = 2.01;
    await writeStoryboardFile(project, plan);
    await assert.rejects(readStoryboard(project), /fotograma exacto/);
  });
});

test('la línea de tiempo encadena las escenas sin huecos', async () => {
  await withProject(async ({ project }) => {
    const scenes = timeline(await readStoryboard(project));
    assert.equal(scenes[0].start, 0);
    for (let i = 1; i < scenes.length; i++) assert.equal(scenes[i].start, scenes[i - 1].end);
  });
});

test('readable conserva el color de marca si contrasta y, si no, usa blanco o negro', () => {
  assert.equal(readable('#000000', '#ffffff'), '#ffffff');
  assert.equal(readable('#ffffff', '#eeeeee'), '#000000');
  assert.equal(readable('#101010', '#f4f4f4'), '#f4f4f4');
});
