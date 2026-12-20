// Node · Etapa 2 (Storyboard y revisión): servidor local que muestra el storyboard, recibe la aprobación, produce y crea variantes.
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname } from 'node:path';
import { approved, digest, escapeHtml, exists, file, localFile, readStoryboard, readJson, saveJson } from '../core/project.mjs';
import { variant } from '../composition/variant.mjs';
import { approveRevision } from '../storyboard/approval.mjs';
import { writeStoryboard } from '../storyboard/page.mjs';
import { produce } from '../composition/produce.mjs';
import { reviewVoice } from './voice-panel.mjs';
import { startVoiceStudio } from '../voice/voicestudio.mjs';
import { startStudio } from '../composition/studio.mjs';

async function body(request) {
  const pieces = [];
  let bytes = 0;
  for await (const part of request) {
    bytes += part.length;
    if (bytes > 8_050_000) throw new Error('La muestra supera el tamaño permitido.');
    pieces.push(part);
  }
  return bytes ? JSON.parse(Buffer.concat(pieces).toString('utf8')) : {};
}

function json(response, status, payload) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(payload));
}

const types = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.wav': 'audio/wav',
};

export async function serveReview(project, port) {
  await writeStoryboard(project);
  let origin;
  const token = randomUUID();
  const id = process.env.REEL_REVIEW_ID || randomUUID();
  const voiceApi = reviewVoice(project);
  const voiceHtml = await readFile(new URL('./voice-panel.html', import.meta.url), 'utf8');
  const script = await readFile(new URL('./voice-panel.browser.js', import.meta.url), 'utf8');
  let producing = false;
  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self'; media-src 'self' blob:; frame-ancestors 'none'");
    try {
      if (request.headers.host !== new URL(origin).host) { response.writeHead(403).end(); return; }
      const path = decodeURIComponent(new URL(request.url, origin).pathname);
      if (request.method === 'GET' && path === '/_status') {
        json(response, 200, { id });
        return;
      }
      if (request.method === 'POST') {
        if (request.headers.origin !== origin || request.headers['x-reel-review'] !== token) {
          response.writeHead(403).end(); return;
        }
        if (path.startsWith('/voice/')) {
          const action = path.slice('/voice/'.length);
          if (producing && ['accept', 'apply-profile'].includes(action)) throw new Error('Espera a que termine la preparación del montaje.');
          json(response, 200, await voiceApi(action, await body(request)));
          return;
        }
        if (path === '/approve') {
          const { revision } = await body(request);
          if (producing) throw new Error('Ya se está preparando el montaje.');
          producing = true;
          try {
            await approveRevision(project, revision);
            const composition = await produce(project);
            try {
              json(response, 200, { composition, studio: await startStudio(project) });
            } catch (error) {
              json(response, 200, { composition, studioError: error.message });
            }
          } finally { producing = false; }
          return;
        }
        if (path !== '/variant') { response.writeHead(404).end(); return; }
        const storyboard = await approved(project);
        const produced = await readJson(file(project, '.harness/production.json'));
        if (produced.revision !== digest(storyboard)) throw new Error('Produce la revisión actual antes de duplicar.');
        let target = project + '-b';
        for (let n = 2; await exists(target); n += 1) target = project + '-b-' + n;
        await variant(project, target);
        response.writeHead(201, { 'Content-Type': 'application/json' }).end(JSON.stringify({ path: target }));
        return;
      }
      if (request.method !== 'GET') { response.writeHead(405).end(); return; }
      if (path === '/') {
        const html = await readFile(file(project, 'storyboard.html'), 'utf8');
        const storyboard = await readStoryboard(project);
        const revision = (await readJson(file(project, '.harness/review.json'))).revision;
        const scenes = storyboard.scenes.filter(scene => scene.narration.trim());
        const choices = scenes.map(scene => '<option value="' + escapeHtml(scene.id) + '">' + escapeHtml(scene.role) + '</option>').join('');
        const config = JSON.stringify({ token, revision, scenes: scenes.map(({ id, duration, narration }) =>
          ({ id, duration, narration })) }).replace(/</g, '\\u003c');
        const panel = voiceHtml.replace('<!-- scene-options -->', () => choices) +
          '<script>const reviewConfig=' + config + ';' + script + '</script>';
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html.replace('</footer>', () => '</footer>' + panel));
        return;
      }
      const asset = path.slice(1);
      const type = types[extname(asset).toLowerCase()];
      if (!type) { response.writeHead(404).end(); return; }
      const filename = await localFile(project, asset);
      const { size } = await stat(filename);
      const range = request.headers.range;
      const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes' };
      let start = 0, end = size - 1;
      if (range) {
        const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (parts?.[1]) {
          start = Number(parts[1]);
          if (parts[2]) end = Math.min(end, Number(parts[2]));
        } else if (parts?.[2]) start = Math.max(0, size - Number(parts[2]));
        else start = size;
        if (!Number.isSafeInteger(start) || start > end) {
          response.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
          return;
        }
        headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
      }
      response.writeHead(range ? 206 : 200, { ...headers, 'Content-Length': Math.max(0, end - start + 1) });
      if (!size) { response.end(); return; }
      const stream = createReadStream(filename, { start, end });
      stream.once('error', () => response.destroy());
      response.once('close', () => stream.destroy());
      stream.pipe(response);
    } catch (error) {
      if (request.method === 'POST') {
        const message = error.code === 'ENOENT' && request.url === '/variant'
          ? 'Produce la revisión aprobada antes de duplicar.' : error.message;
        json(response, error.statusCode === 504 ? 504 : 409, { error: message });
      } else response.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(Number(port), '127.0.0.1', resolve);
  });
  origin = 'http://127.0.0.1:' + server.address().port;
  if (process.env.REEL_REVIEW_ID) await saveJson(file(project, '.harness/review-server.json'), { id, url: origin, pid: process.pid });
  console.log(origin);
  void startVoiceStudio().catch(error => console.error(error.message));
}
