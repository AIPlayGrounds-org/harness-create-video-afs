// Etapa 3 (src/composition): la composición nace de la revisión aprobada y conserva lo editado en Studio (ADR-0003).
import assert from 'node:assert/strict';
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { load } from 'cheerio';
import { produce } from '../src/composition/produce.mjs';
import { variant } from '../src/composition/variant.mjs';
import { readStoryboardFile, reviewAndApprove, withProject, writeStoryboardFile } from './helpers.mjs';

test('produce crea index.html con una capa de titular por escena y copia el runtime', async () => {
  await withProject(async ({ project }) => {
    await reviewAndApprove(project);
    const $ = load(await readFile(await produce(project), 'utf8'));
    const plan = await readStoryboardFile(project);
    for (const scene of plan.scenes) assert.equal($('#' + scene.id + '-headline').text(), scene.headline);
    const assets = await readdir(join(project, 'assets'));
    for (const name of ['reel.css', 'framing.css', 'motion.js', 'gsap.min.js']) assert.ok(assets.includes(name), name);
  });
});

test('un cambio hecho en Studio sobrevive a una nueva revisión que no toca ese campo', async () => {
  await withProject(async ({ project }) => {
    await reviewAndApprove(project);
    const index = await produce(project);

    // La persona cambia el titular del gancho en Studio.
    const $ = load(await readFile(index, 'utf8'));
    $('#gancho-headline').text('Titular editado en Studio');
    await writeFile(index, $.html());

    // El agente cambia otra escena del storyboard y se aprueba la nueva revisión.
    const plan = await readStoryboardFile(project);
    plan.scenes[1].headline = 'Titular nuevo del storyboard';
    await writeStoryboardFile(project, plan);
    await reviewAndApprove(project);
    const after = load(await readFile(await produce(project), 'utf8'));

    assert.equal(after('#gancho-headline').text(), 'Titular editado en Studio');
    assert.equal(after('#' + plan.scenes[1].id + '-headline').text(), 'Titular nuevo del storyboard');
  });
});

test('una variante copia el proyecto sin sus renders y no se puede crear dentro del original', async () => {
  await withProject(async ({ project, temp }) => {
    await mkdir(join(project, 'renders'));
    await writeFile(join(project, 'renders', 'reel.mp4'), '');
    const copy = await variant(project, join(temp, 'reel-b'));
    const entries = await readdir(copy);
    assert.ok(entries.includes('storyboard.json'));
    assert.ok(!entries.includes('renders'));
    await assert.rejects(variant(project, join(project, 'dentro')), /fuera del proyecto original/);
  });
});
