// Node · Etapa 4 (Verificación y exportación): revisa geometría, zona segura, tiempos y recursos con Chrome; escribe qa.json.
import { access, glob, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { load } from 'cheerio';
import puppeteer from 'puppeteer-core';
import { approved, digest, file, localFile, readJson, saveJson, timeline } from '../core/project.mjs';

export async function browserPath() {
  const candidates = [
    process.env.REEL_CHROME,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    process.platform === 'win32' ? (process.env.ProgramFiles || 'C:/Program Files') + '/Google/Chrome/Application/chrome.exe' : null,
    process.platform === 'win32' ? (process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)') + '/Microsoft/Edge/Application/msedge.exe' : null,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try { await access(candidate); return candidate; } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  throw new Error('Instala Chrome o define REEL_CHROME con la ruta a Chromium.');
}

export async function renderBrowserPath() {
  const override = process.env.REEL_RENDER_CHROME || process.env.PUPPETEER_EXECUTABLE_PATH || process.env.REEL_CHROME;
  if (override) {
    await access(override);
    return override;
  }
  if (process.platform === 'win32') {
    const cache = join(homedir(), '.cache', 'hyperframes', 'chrome', 'chrome-headless-shell');
    const candidates = [];
    for await (const match of glob('win*/*/chrome-headless-shell.exe', { cwd: cache })) candidates.push(match);
    candidates.sort((left, right) => right.localeCompare(left, undefined, { numeric: true }));
    if (candidates.length) return join(cache, candidates[0]);
  }
  return browserPath();
}

const safe = { left: 54, top: 108, right: 666, bottom: 1130 };
const num = value => value?.trim() ? Number(value) : NaN;

export async function check(project) {
  const storyboard = await approved(project);
  const production = await readJson(file(project, '.harness/production.json'));
  if (production.revision !== digest(storyboard)) throw new Error('Actualiza la composición con produce antes de comprobar.');
  const index = file(project, 'index.html');
  const $ = load(await readFile(index, 'utf8'));
  const expected = timeline(storyboard).at(-1).end;
  const root = $('#reel[data-composition-id="reel"]');
  const problems = [];
  const warnings = [];
  const cues = [];
  const moments = new Set();
  if (root.length !== 1 || num(root.attr('data-duration')) !== Number(expected.toFixed(6)) ||
      root.attr('data-width') !== '720' || root.attr('data-height') !== '1280') {
    problems.push({ type: 'formato', detail: 'El tamaño o la duración global difieren del storyboard aprobado.' });
  }
  for (const element of $('[src], link[rel="stylesheet"][href]').toArray()) {
    const node = $(element);
    const src = node.attr('src') || node.attr('href');
    try { await localFile(project, decodeURIComponent(src)); } catch {
      problems.push({ type: 'recurso', id: node.attr('id'), detail: src });
    }
  }
  for (const element of root.find('.clip').toArray()) {
    const node = $(element);
    const id = node.attr('id');
    const start = num(node.attr('data-start'));
    const duration = num(node.attr('data-duration'));
    const end = start + duration;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || duration <= 0 || end > expected + 0.001) {
      problems.push({ type: 'tiempo', id, detail: 'La capa debe empezar y terminar dentro de la composición.' });
      continue;
    }
    if (!['audio'].includes(element.tagName)) {
      moments.add(Number((start + Math.min(duration / 3, 0.09)).toFixed(5)));
      moments.add(Number((start + duration / 2).toFixed(5)));
      moments.add(Number((end - Math.min(duration / 3, 1 / 30)).toFixed(5)));
    }
    if (node.hasClass('vh-caption')) cues.push({ start, end, text: node.text().trim() });
  }

  if (!problems.length) {
    const browser = await puppeteer.launch({ executablePath: await browserPath(), headless: true,
      args: ['--disable-gpu', '--allow-file-access-from-files'] });
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: 720, height: 1280, deviceScaleFactor: 1 });
      // A render must remain local even if the HTML was edited by hand.
      await page.setRequestInterception(true);
      page.on('request', request => {
        if (/^https?:/i.test(request.url())) void request.abort();
        else void request.continue();
      });
      await page.goto(pathToFileURL(index).href, { waitUntil: 'load' });
      const findings = await page.evaluate(async ({ times, safe }) => {
        await document.fonts.ready;
        const found = new Map();
        const report = (type, id, time, detail) => {
          const key = type + ':' + id;
          if (!found.has(key)) found.set(key, { type, id, time, detail });
        };
        const layers = [...document.querySelectorAll('#reel .clip:not(audio)')];
        for (const time of times) {
          window.__timelines?.reel?.seek(time, false).pause();
          const active = layers.filter(el => {
            const start = Number(el.dataset.start);
            const end = start + Number(el.dataset.duration);
            return start <= time && time < end && getComputedStyle(el).display !== 'none';
          });
          const boxes = active.map(el => ({ el, rect: el.getBoundingClientRect() }));
          for (const { el, rect } of boxes) {
            if (el.dataset.vhCritical !== 'true') continue;
            const text = document.createRange();
            text.selectNodeContents(el);
            const bounds = text.getBoundingClientRect();
            const clips = value => ['hidden', 'clip', 'scroll', 'auto'].includes(value);
            const css = getComputedStyle(el);
            const overflow = (clips(css.overflowX) && (bounds.left < rect.left - 2 || bounds.right > rect.right + 2)) ||
              (clips(css.overflowY) && (bounds.top < rect.top - 2 || bounds.bottom > rect.bottom + 2));
            if (bounds.left < safe.left || bounds.top < safe.top || bounds.right > safe.right ||
                bounds.bottom > safe.bottom || overflow) {
              report('zona-segura', el.id, time, 'Texto crítico fuera del área útil.');
            }
            for (const other of boxes) {
              if (other.el === el || el.dataset.vhOverlap === 'allow' || other.el.dataset.vhOverlap === 'allow') continue;
              const w = Math.min(rect.right, other.rect.right) - Math.max(rect.left, other.rect.left);
              const h = Math.min(rect.bottom, other.rect.bottom) - Math.max(rect.top, other.rect.top);
              if (w > 4 && h > 4) report('solape', el.id + ' / ' + other.el.id, time, 'Revisa si es una superposición intencional.');
            }
          }
        }
        return [...found.values()];
      }, { times: [...moments].sort((a,b) => a-b), safe });
      for (const finding of findings) (finding.type === 'zona-segura' ? problems : warnings).push(finding);
    } finally { await browser.close(); }
  }
  const report = { revision: production.revision, samples: moments.size, problems, warnings };
  await saveJson(file(project, 'qa.json'), report);
  return { report, cues: cues.sort((a,b) => a.start-b.start), duration: expected };
}
