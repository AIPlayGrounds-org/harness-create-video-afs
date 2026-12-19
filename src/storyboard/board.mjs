// Node · Etapa 1 (Storyboard): genera storyboard.html desde storyboard.json y registra la aprobación de una revisión.
import { readFile } from 'node:fs/promises';
import { digest, escapeHtml as e, exists, file, localFile, plan, readJson, saveJson, timeline, urlPath, writeAtomic } from '../core/project.mjs';
import { draftGraphics } from './visuals.mjs';
import { run } from '../core/process.mjs';
import { reviewPalette } from '../core/palette.mjs';

const stamp = seconds => String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + (seconds % 60).toFixed(1).padStart(4, '0');
const field = (label, value) => '<dt>' + e(label) + '</dt><dd>' + e(value) + '</dd>';

async function preview(project, media, placeholder, poster) {
  if (media.path) {
    try {
      await localFile(project, media.path);
      const url = e(urlPath(media.path));
      if (media.kind === 'video') return '<video controls playsinline preload="metadata" poster="' + e(urlPath(poster || placeholder)) + '" src="' + url + '"></video>';
      return '<img alt="' + e(media.label) + '" src="' + url + '">';
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return '<div class="pending">Recurso pendiente<br><small>' + e(media.label) + '</small></div>';
    }
  }
  if (media.kind !== 'graphic') return '<div class="pending">Recurso pendiente<br><small>' + e(media.label) + '</small></div>';
  return '<img alt="' + e(media.label) + '" src="' + placeholder + '">';
}

async function previewVoice(project, voice) {
  if (voice.mode !== 'wav' || !voice.path) return '';
  try { await localFile(project, voice.path); }
  catch (error) {
    if (error.code === 'ENOENT') return '<p>WAV pendiente de importar.</p>';
    throw error;
  }
  return '<audio controls preload="metadata" aria-label="Locución de la escena" src="' + e(urlPath(voice.path)) + '"></audio>';
}

export async function writeBoard(project) {
  const board = await plan(project);
  const revision = digest(board);
  const scenes = timeline(board);
  const duration = scenes.at(-1).end;
  const dir = await draftGraphics(project, board, revision);
  const receipt = file(project, 'approval.json');
  const isApproved = await exists(receipt) && (await readJson(receipt)).revision === revision;
  const thumbnails = await Promise.all(scenes.map(async s => {
    const draft = dir + '/' + s.id + '.png';
    if (!s.visual.path) return s.visual.kind === 'graphic' ? draft : null;
    let source;
    try { source = await localFile(project, s.visual.path); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    if (s.visual.kind === 'image') return s.visual.path;
    if (s.visual.kind !== 'video') return draft;
    const poster = dir + '/' + s.id + '-fotograma.jpg';
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', source,
      '-frames:v', '1', '-vf', 'scale=280:-2', file(project, poster)]);
    return poster;
  }));
  const buttons = scenes.map((s, i) =>
    '<button type="button" id="tab-' + s.id + '" role="tab" aria-controls="scene-' + s.id + '" aria-selected="' + (i === 0) +
    '" tabindex="' + (i === 0 ? '0' : '-1') + '">' +
    (thumbnails[i] ? '<img alt="" src="' + e(urlPath(thumbnails[i])) + '">' : '<div class="pending">Pendiente</div>') +
    '<b class="clip-number">' + String(i+1).padStart(2,'0') + '</b><span>' + e(s.role) + '</span><small>' + stamp(s.start) + '–' + stamp(s.end) + '</small></button>').join('');
  const panels = await Promise.all(scenes.map(async (s, i) =>
    '<section id="scene-' + s.id + '" role="tabpanel" aria-labelledby="tab-' + s.id + '"' + (i ? ' hidden' : '') + '>' +
    '<div class="frame"><div class="screen" data-framing="' + (s.visual.framing || 'headline-first') + '"><small>' + e(board.brand.name) + '</small><strong>' + e(s.headline) + '</strong>' +
    await preview(project, s.visual, dir + '/' + s.id + '.png', thumbnails[i]) +
    '</div><p>Encuadre propuesto · ' + e(s.visual.label) + '</p></div>' +
    '<div class="scene-info min-w-0"><p class="range font-mono tabular-nums">' + stamp(s.start) + '–' + stamp(s.end) + '</p>' +
    '<h2>' + e(s.role) + '</h2><p class="intent">' + e(s.intent) + '</p>' +
    '<p class="label">Narración</p><blockquote>' + e(s.narration || 'Sin narración') + '</blockquote>' +
    await previewVoice(project, s.voice) +
    '<details class="scene-spec"><summary>Ficha técnica</summary><dl>' + field('Texto en pantalla', s.headline) + field('Movimiento', s.motion) +
    field('Transición', s.transition) + field('Sonido', s.sound) + field('Voz', {demo:'WAV de la demo',kokoro:'Kokoro ONNX',wav:'WAV importado',none:'Sin voz'}[s.voice.mode]) +
    field('Visual', s.visual.label + (s.visual.path ? ' · ' + s.visual.path : '')) + '</dl></details></div></section>'));
  let reference = '';
  const ref = board.brief.reference;
  if (ref) {
    let media;
    try {
      await localFile(project, ref.path);
      media = '<video controls preload="metadata" src="' + e(urlPath(ref.path)) + '#t=' + ref.start + ',' + ref.end + '"></video>';
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      media = '<p>Referencia pendiente de importar.</p>';
    }
    let sheet = '';
    if (ref.sheet && await exists(file(project, ref.sheet))) {
      await localFile(project, ref.sheet);
      sheet = '<img alt="Muestra de fotogramas de referencia" src="' + e(urlPath(ref.sheet)) + '">';
    }
    reference = '<aside><h2>Video de referencia</h2><div class="ref">' + media + sheet + '<dl>' +
      field('Tramo', stamp(ref.start) + '–' + stamp(ref.end)) + field('Uso', ref.rights) + field('Rasgos a reproducir', ref.traits) + '</dl></div></aside>';
  }
  const assumptions = board.brief.assumptions?.length
    ? '<aside><h2>Supuestos del brief</h2><ul>' + board.brief.assumptions.map(a => '<li>' + e(a) + '</li>').join('') + '</ul></aside>' : '';
  const css = (await Promise.all(['storyboard.css','desk-utilities.generated.css','editing-desk.css'].map(name => readFile(new URL(name, import.meta.url), 'utf8')))).join('\n');
  const script = await readFile(new URL('./storyboard.browser.js', import.meta.url), 'utf8');
  const theme = Object.entries(reviewPalette(board.brand)).map(([name, value]) => name + ':' + value).join(';');
  const previewReceipt = file(project, 'review/motion-preview.json');
  const hasCut = await exists(previewReceipt) && (await readJson(previewReceipt)).revision === revision &&
    await exists(file(project, 'review/motion-preview.mp4'));
  const cut = hasCut ? '<dialog class="desk-dialog" aria-label="Corte de revisión"><div class="flex items-center justify-between"><strong>Corte completo · Kokoro</strong><button type="button">Cerrar</button></div><video playsinline controls preload="none" src="review/motion-preview.mp4"></video></dialog>' : '';
  const html = '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + e(board.title) + ' · Storyboard</title><style>' + css + '</style>' +
    '<body style="' + e(theme) + '"><main>' +
    '<nav class="workspace-nav" aria-label="Mesa de revisión"><b><i aria-hidden="true" class="desk-symbol"></i> ' + e(board.brand.name) + '</b><div><a href="#board">Storyboard</a><a href="#brief">Brief y marca</a></div></nav><header><div class="min-w-0"><h1>' + e(board.title) + '</h1><p class="goal">' + e(board.brief.goal) + '</p>' +
    (hasCut ? '<button type="button" class="desk-play inline-flex items-center gap-2" aria-haspopup="dialog">▶ Ver corte completo</button>' : '') + '</div>' + cut +
    '<div class="status"><strong>' + (isApproved ? 'Aprobado' : 'En revisión') + '</strong><code>' + revision.slice(0, 12) +
    '</code></div></header><section id="brief" class="brief-view"><h2>Brief y dirección visual</h2><div class="summary"><dl>' +
    field('Público', board.brief.audience) + field('Formato', '720 × 1280 · 9:16 · 30 fps · ' + duration.toFixed(1) + ' s') +
    field('Destino', board.brief.platform) + field('Llamada a la acción', board.brief.cta) + '</dl><div class="brand"><p class="label">Dirección visual</p>' +
    '<strong>' + e(board.brand.name) + '</strong><div class="palette">' +
    [board.brand.background, board.brand.foreground, board.brand.accent].map(c => '<span style="--swatch:' + c + '">' + c + '</span>').join('') +
    '</div><p>' + e(board.brand.style) + '</p><p>' + e(board.brand.typeface) + '</p></div></div>' +
    reference + assumptions + '</section><section id="board"><div class="scene-list min-w-0"><div class="strip-heading"><h2 class="timeline-label">Secuencia</h2><span>' + scenes.length + ' escenas · ' + stamp(duration) + '</span></div><nav aria-label="Escenas" role="tablist" class="timeline" style="--columns:' +
    scenes.map(s => s.duration + 'fr').join(' ') + '">' + buttons + '</nav></div>' + panels.join('') + '</section>' +
    '<footer>Revisa las escenas y comunica tu aprobación o los cambios al agente.</footer></main><script>' + script + '</script></body></html>';
  const path = file(project, 'storyboard.html');
  await writeAtomic(path, html);
  await saveJson(file(project, '.harness/review.json'), { revision });
  return { path, revision };
}

export async function approveBoard(project, reviewedRevision) {
  const storyboard = await plan(project);
  const revision = digest(storyboard);
  if (!(reviewedRevision === revision || reviewedRevision === revision.slice(0, 12))) {
    throw new Error('Indica la revisión que viste en el storyboard.');
  }
  const review = file(project, '.harness/review.json');
  if (!(await exists(file(project, 'storyboard.html'))) || !(await exists(review)) ||
      (await readJson(review)).revision !== revision) {
    throw new Error('Genera y revisa storyboard.html para la revisión actual antes de aprobar.');
  }
  await saveJson(file(project, 'approval.json'), { revision, approvedAt: new Date().toISOString() });
  return writeBoard(project);
}
