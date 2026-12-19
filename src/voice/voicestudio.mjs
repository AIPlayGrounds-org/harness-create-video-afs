// Node · Cliente de la API local de VoiceStudio (puerto 3900) y arranque de la aplicación.
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { mkdtemp, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { exists } from '../core/project.mjs';
import { run } from '../core/process.mjs';

const base = 'http://127.0.0.1:3900';
export async function requestSpeech(payload) {
  const seconds = Number(process.env.REEL_VOICESTUDIO_TIMEOUT_SECONDS || 900);
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 86400) {
    throw new Error('REEL_VOICESTUDIO_TIMEOUT_SECONDS debe estar entre 1 y 86400.');
  }
  const signal = AbortSignal.timeout(seconds * 1000);
  try {
    const reply = await new Promise((resolve, reject) => {
      const req = request(base + '/v1/audio/speech', {
        method: 'POST', signal,
        headers: { Authorization: 'Bearer ' + (process.env.REEL_VOICESTUDIO_API_KEY || 'local'), 'Content-Type': 'application/json' },
      }, resolve);
      req.once('error', reject);
      req.end(JSON.stringify(payload));
    });
    if (reply.statusCode !== 200) {
      reply.resume();
      throw new Error('VoiceStudio respondió HTTP ' + reply.statusCode + ' al generar la toma.');
    }
    const chunks = [];
    for await (const chunk of reply) chunks.push(chunk);
    return Buffer.concat(chunks);
  } catch (error) {
    if (signal.aborted) throw Object.assign(new Error('VoiceStudio superó el límite de ' + seconds + ' s al generar la toma. Comprueba el progreso del motor en VoiceStudio.'), { statusCode: 504 });
    throw error;
  }
}
export async function voiceRequest(path, options = {}, timeout = 120_000) {
  let reply;
  try {
    reply = await fetch(base + path, {
      ...options, headers: { Authorization: 'Bearer ' + (process.env.REEL_VOICESTUDIO_API_KEY || 'local'), ...options.headers },
      redirect: 'error', signal: AbortSignal.timeout(timeout),
    });
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('VoiceStudio tardó demasiado en responder.');
    throw new Error('La API local de VoiceStudio no responde en el puerto 3900.');
  }
  if (!reply.ok) {
    await reply.body?.cancel();
    throw new Error('VoiceStudio respondió HTTP ' + reply.status + '. Revisa el motor y el perfil en la aplicación.');
  }
  return reply;
}

export async function availableVoiceStudio() {
  try {
    const state = await (await voiceRequest('/health', {}, 1400)).json();
    return state.status === 'ok' ? { available: true, device: state.device } : { available: false };
  } catch { return { available: false }; }
}

async function detached(command, args = []) {
  const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true });
  await new Promise((resolve, reject) => {
    child.once('spawn', resolve);
    child.once('error', reject);
  });
  child.unref();
}

export async function startVoiceStudio() {
  if ((await availableVoiceStudio()).available) return { available: true };
  if (process.env.REEL_VOICESTUDIO_CONTAINER) {
    await run('docker', ['start', '--', process.env.REEL_VOICESTUDIO_CONTAINER]);
    return { starting: true };
  }
  const roots = [join(homedir(), 'AppData', 'Local', 'Programs'), process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs'),
    process.env.ProgramFiles].filter(Boolean);
  const names = ['VoiceStudio', 'Voice Studio', 'OmniVoice Studio'];
  const paths = [
    process.env.REEL_VOICESTUDIO_EXE,
    ...roots.flatMap(root => names.flatMap(folder => names.map(name => join(root, folder, name + '.exe')))),
  ].filter(Boolean);
  for (const path of paths) {
    if (await exists(path)) { await detached(path); return { starting: true }; }
  }
  return { available: false, detail: 'VoiceStudio no está disponible. Instala o abre la aplicación de escritorio, o configura REEL_VOICESTUDIO_EXE.' };
}

export async function voiceProfiles() {
  const { voices } = await (await voiceRequest('/v1/audio/voices', {}, 3000)).json();
  return (Array.isArray(voices) ? voices : []).filter(voice => voice.type === 'profile' && typeof voice.voice_id === 'string')
    .map(voice => ({ id: voice.voice_id, name: voice.name || voice.voice_id }));
}

export async function createVoiceProfile({ name, sample, transcript, consent }) {
  if (consent !== true) throw new Error('Confirma que la muestra es tuya o que tienes permiso para usarla.');
  if (typeof name !== 'string' || !name.trim() || name.length > 80) throw new Error('Escribe un nombre para el perfil.');
  if (typeof sample !== 'string' || sample.length > 8_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(sample)) {
    throw new Error('Selecciona una muestra de audio corta.');
  }
  const temp = await mkdtemp(join(tmpdir(), 'reel-voz-referencia-'));
  const source = join(temp, 'sample');
  const wav = join(temp, 'sample.wav');
  try {
    await writeFile(source, Buffer.from(sample, 'base64'));
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', source, '-t', '30', '-vn', '-ac', '1', '-ar', '24000', wav]);
    const form = new FormData();
    form.set('name', name.trim());
    form.set('kind', 'clone');
    form.set('language', 'Auto');
    if (typeof transcript === 'string' && transcript.trim()) form.set('ref_text', transcript.trim().slice(0, 1000));
    form.set('ref_audio', new Blob([await readFile(wav)], { type: 'audio/wav' }), 'referencia.wav');
    const created = await (await voiceRequest('/profiles', { method: 'POST', body: form })).json();
    const id = created?.voice_id || created?.id || created?.profile_id || created?.profile?.id ||
      (await voiceProfiles()).find(profile => profile.name === name.trim())?.id;
    if (!id) throw new Error('VoiceStudio guardó la solicitud, pero no devolvió un perfil identificable.');
    return { id };
  } finally {
    for (const path of [source, wav]) if (await exists(path)) await unlink(path);
    await rmdir(temp);
  }
}
