// Node · Narración por escena: demo, Kokoro, WAV importado o VoiceStudio; duración y subtítulos SRT.
import { copyFile, mkdir, mkdtemp, readFile, rename, rmdir, unlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { digest, exists, file, home, localFile, readStoryboard, readJson, saveJson, writeAtomic } from '../core/project.mjs';
import { probe, run } from '../core/process.mjs';
import { requestSpeech } from './voicestudio.mjs';

function parseStamp(value) {
  const [h, m, s, ms] = value.split(/[:,.]/).map(Number);
  return h * 3600 + m * 60 + s + ms / 1000;
}

export function readSrt(data) {
  return data.trim().split(/\r?\n\s*\r?\n/).filter(Boolean).map(block => {
    const lines = block.split(/\r?\n/);
    const index = lines.findIndex(line => line.includes('-->'));
    const times = lines[index]?.match(/^(\d\d:\d\d:\d\d[,.]\d{3})\s+-->\s+(\d\d:\d\d:\d\d[,.]\d{3})/);
    if (!times || !lines[index + 1]) throw new Error('Bloque SRT inválido.');
    return { start: parseStamp(times[1]), end: parseStamp(times[2]), text: lines.slice(index + 1).join(' ') };
  });
}

function stamp(value) {
  const millis = Math.round(value * 1000);
  const date = new Date(millis).toISOString();
  return date.slice(11, 23).replace('.', ',');
}

export function writeSrt(cues) {
  return cues.map((c, index) => (index + 1) + '\n' + stamp(c.start) + ' --> ' + stamp(c.end) + '\n' + c.text).join('\n\n') + (cues.length ? '\n' : '');
}

export function draftCues(text, seconds) {
  const groups = text.trim().split(/\s+/).reduce((chunks, word) => {
    const last = chunks.at(-1);
    if (!last || last.length + word.length >= 32 || /[.!?]$/.test(last)) chunks.push(word);
    else chunks[chunks.length - 1] += ' ' + word;
    return chunks;
  }, []);
  const total = groups.reduce((sum, item) => sum + item.length, 0);
  let cursor = 0;
  return groups.map(text => {
    const start = cursor;
    cursor += seconds * text.length / total;
    return { start, end: cursor, text };
  });
}

export async function kokoro(text, speaker, output) {
  const models = process.env.REEL_MODELS || join(home, 'models');
  const python = process.env.REEL_PYTHON || join(home, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  for (const name of ['kokoro-v1.0.onnx', 'voices-v1.0.bin']) {
    if (!(await exists(join(models, name)))) throw new Error('Falta ' + name + '. Usa las instrucciones de voz del README.');
  }
  if (!process.env.REEL_PYTHON && !(await exists(python))) throw new Error('Falta el entorno de Kokoro. Consulta el README.');
  return JSON.parse(await run(python, [join(home, 'src/voice/kokoro.py')], {
    input: JSON.stringify({ models, text, speaker, output }),
  }));
}

export async function voiceDuration(filename, scene) {
  const info = await probe(filename);
  const duration = Number(info.format?.duration);
  if (info.format?.format_name !== 'wav' || !info.streams.some(s => s.codec_type === 'audio') ||
      !Number.isFinite(duration) || duration <= 0) {
    throw new Error(scene.id + ': se requiere un WAV con una pista de audio válida.');
  }
  if (duration > scene.duration + 0.01) {
    throw new Error(scene.id + ': la voz dura ' + duration.toFixed(2) + ' s. Amplía la escena o acorta el guion.');
  }
  return duration;
}

function validateCues(cues, duration, id) {
  let previous = 0;
  for (const cue of cues) {
    if (cue.start + 0.001 < previous || cue.end > duration + 0.06 || cue.end <= cue.start) {
      throw new Error(id + ': el SRT debe seguir el orden y caber en la pista de voz.');
    }
    previous = cue.end;
  }
}

function narratedScene(storyboard, sceneId) {
  const scene = storyboard.scenes.find(item => item.id === sceneId);
  if (!scene) throw new Error('Escena desconocida: ' + sceneId);
  if (!scene.narration.trim()) throw new Error(sceneId + ': registra primero el texto hablado en el storyboard.');
  return scene;
}

export async function importVoice(project, sceneId, wav, srt, expectedNarration) {
  const storyboard = await readStoryboard(project);
  const scene = narratedScene(storyboard, sceneId);
  if (expectedNarration !== undefined && scene.narration !== expectedNarration) {
    throw new Error('El guion cambió durante la síntesis. Vuelve a generar la locución.');
  }
  const duration = await voiceDuration(wav, scene);
  const audio = await readFile(wav);
  const key = content => createHash('sha256').update(content).digest('hex').slice(0, 16);
  const path = 'assets/voz-importada-' + sceneId + '-' + key(audio) + '.wav';
  const voice = { mode: 'wav', path, transcript: scene.narration };
  if (srt) {
    const captions = await readFile(srt, 'utf8');
    const cues = readSrt(captions);
    if (!cues.length) throw new Error('El SRT está vacío.');
    validateCues(cues, duration, sceneId);
    voice.captions = 'assets/subtitulos-importados-' + sceneId + '-' + key(captions) + '.srt';
    await writeAtomic(file(project, voice.captions), captions);
  }
  await writeAtomic(file(project, path), audio);
  scene.voice = voice;
  await saveJson(file(project, 'storyboard.json'), storyboard);
  return { scene: sceneId, audio: file(project, path), duration };
}

export async function synthesizeVoiceStudio(narration, profile = 'default') {
  return requestSpeech({ model: 'tts-1', voice: profile, input: narration, language: 'es', response_format: 'wav' });
}

export async function voiceStudio(project, sceneId, profile = 'default') {
  const { narration } = narratedScene(await readStoryboard(project), sceneId);
  const bytes = await synthesizeVoiceStudio(narration, profile);
  const temp = await mkdtemp(join(tmpdir(), 'reel-voicestudio-'));
  const wav = join(temp, 'speech.wav');
  try {
    await writeFile(wav, bytes);
    return await importVoice(project, sceneId, wav, undefined, narration);
  } finally {
    if (await exists(wav)) await unlink(wav);
    await rmdir(temp);
  }
}

export async function sceneVoice(project, scene, start, { allowDemo }) {
  const { voice, narration, id } = scene;
  if (voice.mode === 'none') {
    if (narration.trim()) throw new Error(id + ': quita el guion o elige una voz.');
    return { cues: [] };
  }
  if (!narration.trim()) throw new Error(id + ': falta el guion de narración.');
  let path, cues;
  if (voice.mode === 'demo') {
    const initial = (await readJson(join(home, 'examples/pulso/storyboard.json'))).scenes.find(item => item.id === id);
    if (!allowDemo || initial?.narration !== narration) throw new Error(id + ': usa Kokoro o importa un nuevo WAV para este guion.');
    path = 'assets/demo-' + id + '.wav';
    const fixture = join(home, 'examples', 'pulso', 'audio');
    await copyFile(join(fixture, id + '.wav'), file(project, path));
    cues = await readJson(join(fixture, id + '.json'));
  } else if (voice.mode === 'wav') {
    if (voice.transcript !== narration || !voice.path || !/\.wav$/i.test(voice.path)) {
      throw new Error(id + ': importa un WAV nuevo y registra la transcripción exacta en voice.transcript.');
    }
    path = voice.path;
    if (voice.captions) cues = readSrt(await readFile(await localFile(project, voice.captions), 'utf8'));
  } else {
    const key = digest({ narration, speaker: voice.speaker ?? 'ef_dora' }).slice(0, 16);
    path = 'assets/narracion-' + id + '-' + key + '.wav';
    const wav = file(project, path);
    const cueFile = wav + '.json';
    if (!(await exists(wav)) || !(await exists(cueFile))) {
      await mkdir(join(project, 'assets'), { recursive: true });
      const temp = wav + '.' + crypto.randomUUID() + '.tmp';
      cues = await kokoro(narration, voice.speaker ?? 'ef_dora', temp);
      await rename(temp, wav);
      await saveJson(cueFile, cues);
    } else cues = await readJson(cueFile);
  }
  const duration = await voiceDuration(await localFile(project, path), scene);
  cues ??= draftCues(narration, duration);
  validateCues(cues, duration, id);
  return { path, duration, cues: cues.map(c => ({ ...c, start: c.start + start, end: Math.min(c.end, duration) + start })) };
}
