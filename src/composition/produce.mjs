// Node · Etapa 3 (Composición): crea o actualiza index.html de HyperFrames desde la revisión aprobada,
// conservando los cambios hechos en Studio.
import { load } from 'cheerio';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { approved, digest, escapeHtml as e, exists, file, home, localFile, readJson, saveJson, timeline, urlPath, writeAtomic } from '../core/project.mjs';
import { graphic } from '../storyboard/visuals.mjs';
import { sceneVoice } from '../voice/narration.mjs';

const seconds = value => Number(value.toFixed(6));
const layer = (id, at, span, track) => ' id="' + id + '" data-hf-id="' + id + '" data-start="' +
  seconds(at) + '" data-duration="' + seconds(span) + '" data-track-index="' + track + '"';
const components = ['brand', 'headline', 'visual'];

function theme(brand) {
  return '--bg:' + brand.background + ';--fg:' + brand.foreground + ';--accent:' + brand.accent + ';--type:' + brand.typeface;
}

function markup(scene, brand, visual, voice, effects) {
  const { id, start, duration } = scene;
  let media;
  const framing = scene.visual.framing || 'headline-first';
  const frame = ' data-vh-framing="' + framing + '"';
  const mediaAttrs = ' class="clip vh-media"' + frame + layer(id + '-visual', start, duration, 3) + ' src="' + e(urlPath(visual)) + '"';
  if (scene.visual.kind === 'video') media = '<video' + mediaAttrs + ' muted playsinline></video>';
  else media = '<img' + mediaAttrs + ' alt="' + e(scene.visual.label) + '">';
  return '<div class="clip vh-brand"' + layer(id + '-brand', start, duration, 1) + '>' + e(brand.name) + '</div>' +
    '<div class="clip vh-headline" data-vh-critical="true"' + frame + layer(id + '-headline', start, duration, 2) + '>' + e(scene.headline) + '</div>' + media +
    voice.cues.map((cue, i) => '<div class="clip vh-caption" data-vh-critical="true"' +
      layer(id + '-cue-' + (i + 1), cue.start, cue.end - cue.start, 4) + '>' + e(cue.text) + '</div>').join('') +
    (voice.path ? '<audio class="clip"' + layer(id + '-voice', start, voice.duration, 5) +
      ' src="' + e(urlPath(voice.path)) + '" data-volume="1"></audio>' : '') +
    (effects ? '<audio class="clip"' + layer(id + '-sfx', start, 0.3, 7) +
      ' src="assets/acento.wav" data-volume="0.30"></audio>' : '');
}

function freshHtml(storyboard, duration, layers) {
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + e(storyboard.title) + '</title><link rel="stylesheet" href="assets/reel.css"><link rel="stylesheet" href="assets/framing.css"></head><body>' +
    '<main id="reel" data-composition-id="reel" data-start="0" data-duration="' + seconds(duration) +
    '" data-width="720" data-height="1280" style="' + theme(storyboard.brand) + '">' + layers + '</main>' +
    '<script src="assets/gsap.min.js"></script><script src="assets/motion.js"></script></body></html>';
}

function updateExisting(html, previous, storyboard, newLayers, duration) {
  const $ = load(html);
  const root = $('#reel');
  if (!$('link[href="assets/framing.css"]').length) $('head').append('<link rel="stylesheet" href="assets/framing.css">');
  root.attr('data-duration', String(seconds(duration)));
  if (digest(previous.brand) !== digest(storyboard.brand)) root.attr('style', theme(storyboard.brand));
  const old = new Map(timeline(previous).map(s => [s.id, s]));
  const seen = new Set();
  for (const scene of timeline(storyboard)) {
    const before = old.get(scene.id);
    const next = load(newLayers.get(scene.id), null, false);
    seen.add(scene.id);
    if (!before) { root.append(newLayers.get(scene.id)); continue; }
    for (const part of components) {
      const selector = '#' + scene.id + '-' + part;
      const current = $(selector);
      const target = next(selector);
      if (current.length !== 1) throw new Error('Falta la capa ' + selector + ' en el HTML editable.');
      if (part === 'brand' && previous.brand.name !== storyboard.brand.name) current.text(storyboard.brand.name);
      if (part === 'headline' && before.headline !== scene.headline) current.text(scene.headline);
      if (part !== 'brand' && before.visual.framing !== scene.visual.framing) current.attr('data-vh-framing', target.attr('data-vh-framing'));
      if (part === 'visual' && (digest(before.visual) !== digest(scene.visual) || current.attr('src') !== target.attr('src') && scene.visual.kind === 'graphic' && digest(previous.brand) !== digest(storyboard.brand))) {
        if (current[0].tagName !== target[0].tagName) {
          const inline = current.attr('style');
          if (inline) target.attr('style', inline);
          current.replaceWith(next.html(target));
        } else {
          current.attr('src', target.attr('src'));
          if (target.attr('alt')) current.attr('alt', target.attr('alt'));
        }
      }
      if (before.start !== scene.start || before.duration !== scene.duration) {
        $(selector).attr('data-start', target.attr('data-start')).attr('data-duration', target.attr('data-duration'));
      }
    }
    if (digest(before.voice) !== digest(scene.voice) || before.narration !== scene.narration || before.start !== scene.start) {
      root.find('[id^="' + scene.id + '-cue-"],#' + scene.id + '-voice').remove();
      next('[id^="' + scene.id + '-cue-"],#' + scene.id + '-voice').each((_i, n) => root.append(next.html(n)));
    }
    if (before.start !== scene.start) $('#' + scene.id + '-sfx').attr('data-start', String(seconds(scene.start)));
  }
  for (const id of old.keys()) {
    if (!seen.has(id)) {
      root.find(components.map(part => '#' + id + '-' + part).join(',') +
        ',[id^="' + id + '-cue-"],#' + id + '-voice,#' + id + '-sfx').remove();
    }
  }
  if (previous.music !== storyboard.music) {
    $('#bed').remove();
    if (storyboard.music) root.append(musicMarkup(storyboard.music, duration));
  } else $('#bed').attr('data-duration', String(seconds(duration)));
  $('title').text(storyboard.title);
  return $.html();
}

function musicMarkup(path, duration) {
  return '<audio class="clip"' + layer('bed', 0, duration, 6) + ' src="' + e(urlPath(path)) + '" data-volume="0.13"></audio>';
}

export async function produce(project) {
  const storyboard = await approved(project);
  const index = file(project, 'index.html');
  const snapshot = file(project, '.harness/production.json');
  const previous = await exists(snapshot) ? await readJson(snapshot) : null;
  const revision = digest(storyboard);
  if (previous?.revision === revision && await exists(index)) return index;
  if (await exists(index) && !previous) throw new Error('El index.html existente no tiene un storyboard de origen registrado.');
  const scenes = timeline(storyboard);
  const duration = scenes.at(-1).end;
  const assets = file(project, 'assets');
  await mkdir(assets, { recursive: true });
  const effects = await exists(join(home, 'examples/pulso/audio/acento.wav'));
  if (storyboard.music) await localFile(project, storyboard.music);
  const layers = new Map();
  const existing = previous && await exists(index);
  const oldScenes = new Map((previous?.storyboard.scenes || []).map(scene => [scene.id, scene]));
  for (const [i, scene] of scenes.entries()) {
    let visual = scene.visual.path;
    if (scene.visual.kind === 'graphic') {
      const key = digest({ brand: storyboard.brand, i, visual: scene.visual }).slice(0, 12);
      visual = 'assets/' + scene.id + '-' + key + '.png';
      if (!(await exists(file(project, visual)))) await writeAtomic(file(project, visual), graphic(storyboard.brand, i, scene.visual));
    } else if (!visual) throw new Error(scene.id + ': importa el medio que aprobaste en el storyboard.');
    const oldScene = oldScenes.get(scene.id);
    // Existing media replacements belong to the HTML when the plan still describes the same resource.
    if (!existing || !oldScene || digest(oldScene.visual) !== digest(scene.visual)) await localFile(project, visual);
    const voice = await sceneVoice(project, scene, scene.start, { allowDemo: true });
    layers.set(scene.id, markup(scene, storyboard.brand, visual, voice, effects));
  }
  const staticAssets = {
    'gsap.min.js': join(home, 'node_modules/gsap/dist/gsap.min.js'),
    'reel.css': join(home, 'src/composition/runtime/reel.css'),
    'framing.css': join(home, 'src/composition/runtime/framing.css'),
    'motion.js': join(home, 'src/composition/runtime/motion.js'),
  };
  if (effects) staticAssets['acento.wav'] = join(home, 'examples/pulso/audio/acento.wav');
  for (const [name, source] of Object.entries(staticAssets)) {
    const target = join(assets, name);
    if (!(await exists(target))) await copyFile(source, target);
  }
  const html = existing
    ? updateExisting(await readFile(index, 'utf8'), previous.storyboard, storyboard, layers, duration)
    : freshHtml(storyboard, duration, [...layers.values()].join('') + (storyboard.music ? musicMarkup(storyboard.music, duration) : ''));
  await writeAtomic(index, html);
  await saveJson(snapshot, { revision, storyboard });
  return index;
}
