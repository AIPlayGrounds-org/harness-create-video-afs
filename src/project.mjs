import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, rename, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';

export const home = fileURLToPath(new URL('../', import.meta.url));
const text = { type: 'string', minLength: 1, maxLength: 800 };
const color = { type: 'string', pattern: '^#[a-fA-F0-9]{6}$' };
const id = { type: 'string', pattern: '^[a-z][a-z0-9-]{0,35}$' };
const object = (properties, required = Object.keys(properties)) => ({
  type: 'object', properties, required, additionalProperties: false,
});
const schema = object({
  version: { const: 1 },
  title: text,
  brief: object({
    audience: text, goal: text, platform: text, cta: text, assumptions: { type: 'array', items: text },
    reference: object({ path: text, start: { type: 'number', minimum: 0 }, end: { type: 'number', exclusiveMinimum: 0 },
      traits: text, rights: { enum: ['propio', 'autorizado', 'inspiracion'] }, sheet: text }, ['path', 'start', 'end', 'traits', 'rights']),
  }, ['audience', 'goal', 'platform', 'cta']),
  brand: object({ name: text, style: text, typeface: { type: 'string', pattern: '^[a-zA-Z0-9 ,_-]{1,60}$' },
    background: color, foreground: color, accent: color }),
  format: object({ width: { const: 720 }, height: { const: 1280 }, fps: { const: 30 } }),
  scenes: { type: 'array', minItems: 1, maxItems: 12, items: object({
    id, role: text, duration: { type: 'number', minimum: 1, maximum: 30 }, headline: { ...text, maxLength: 96 },
    narration: { type: 'string', maxLength: 350 }, intent: text, motion: text, transition: text, sound: text,
    visual: object({ kind: { enum: ['graphic', 'image', 'video'] }, label: text, path: text,
      treatment: { enum: ['chart', 'typographic'] }, framing: { enum: ['headline-first', 'media-first', 'full-bleed'] } }, ['kind', 'label']),
    voice: object({ mode: { enum: ['demo', 'kokoro', 'wav', 'none'] }, path: text, transcript: text,
      speaker: { type: 'string', pattern: '^e[fm]_[a-z]+$' }, captions: text }, ['mode']),
  }) },
  music: text,
}, ['version', 'title', 'brief', 'brand', 'format', 'scenes']);
const validate = new Ajv({ allErrors: true }).compile(schema);
export const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const file = (project, name) => resolve(project, name);
export const readJson = async (filename) => JSON.parse((await readFile(filename, 'utf8')).replace(/^\uFEFF/, ''));

export async function writeAtomic(filename, content) {
  await mkdir(dirname(filename), { recursive: true });
  const tmp = filename + '.' + crypto.randomUUID() + '.tmp';
  await writeFile(tmp, content, { flag: 'wx' });
  await rename(tmp, filename);
}

export function saveJson(filename, value) {
  return writeAtomic(filename, JSON.stringify(value, null, 2) + '\n');
}

export async function exists(filename) {
  try { await lstat(filename); return true; }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

export function localPath(project, value) {
  if (typeof value !== 'string' || value.includes('\\') || /[:?#%]/.test(value) || isAbsolute(value)) {
    throw new Error('Usa una ruta local relativa al proyecto: ' + value);
  }
  const result = resolve(project, value);
  const name = relative(project, result);
  if (!name || name === '..' || name.startsWith('..' + sep) || isAbsolute(name)) {
    throw new Error('El recurso debe estar dentro del proyecto: ' + value);
  }
  return result;
}

export async function localFile(project, value) {
  const filename = localPath(project, value);
  const base = await realpath(project);
  const actual = await realpath(filename);
  const name = relative(base, actual);
  if (!name || name === '..' || name.startsWith('..' + sep) || isAbsolute(name) || !(await lstat(actual)).isFile()) {
    throw new Error('El recurso debe ser un archivo del proyecto: ' + value);
  }
  return actual;
}

export async function plan(project) {
  const result = await readJson(file(project, 'storyboard.json'));
  if (!validate(result)) {
    throw new Error(validate.errors.map(e => (e.instancePath || '/') + ' ' + e.message).join('\n'));
  }
  const ids = new Set();
  for (const scene of result.scenes) {
    if (ids.has(scene.id)) throw new Error('ID de escena duplicado: ' + scene.id);
    ids.add(scene.id);
    if (Math.abs(scene.duration * result.format.fps - Math.round(scene.duration * result.format.fps)) > 0.001) {
      throw new Error('La duración debe terminar en un fotograma exacto: ' + scene.id);
    }
    for (const value of [scene.visual.path, scene.voice.path, scene.voice.captions]) {
      if (value) localPath(project, value);
    }
  }
  if (result.music) localPath(project, result.music);
  if (result.brief.reference) {
    const ref = result.brief.reference;
    if (ref.end <= ref.start) throw new Error('Fin de referencia posterior al inicio requerido.');
    localPath(project, ref.path);
    if (ref.sheet) localPath(project, ref.sheet);
  }
  return result;
}

export async function approved(project) {
  const storyboard = await plan(project);
  const approval = file(project, 'approval.json');
  if (!(await exists(approval)) || (await readJson(approval)).revision !== digest(storyboard)) {
    throw new Error('Revisa storyboard.html y aprueba la revisión actual antes de producir.');
  }
  return storyboard;
}

export function timeline(storyboard) {
  let startFrame = 0;
  return storyboard.scenes.map(scene => {
    const start = startFrame / storyboard.format.fps;
    startFrame += Math.round(scene.duration * storyboard.format.fps);
    return { ...scene, start, end: startFrame / storyboard.format.fps };
  });
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c]);
}

export const urlPath = value => value.split('/').map(encodeURIComponent).join('/');
