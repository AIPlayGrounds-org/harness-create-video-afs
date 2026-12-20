// Node · API del panel de locución: muestras, perfiles y tomas de VoiceStudio por escena.
import { createHash, randomUUID } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { digest, file, readStoryboard, saveJson, writeAtomic } from '../core/project.mjs';
import { availableVoiceStudio, createVoiceProfile, startVoiceStudio, voiceProfiles } from '../voice/voicestudio.mjs';
import { importVoice, synthesizeVoiceStudio, voiceDuration } from '../voice/narration.mjs';
import { writeStoryboard } from '../storyboard/page.mjs';

export function reviewVoice(project) {
  const takes = new Map();
  let busy = false;

  return async (action, input) => {
    if (action === 'status') return availableVoiceStudio();
    if (action === 'start') return startVoiceStudio();
    if (action === 'profiles') return { profiles: await voiceProfiles() };
    if (action === 'takes') return { takes: [...takes.values()].map(({ id, scene, profile, path, duration }) =>
      ({ id, scene, profile, path, duration })) };
    if (action === 'accept') {
      if (busy) throw new Error('Espera a que termine la operación de voz en curso.');
      const take = takes.get(input.id);
      if (!take) throw new Error('Esa toma ya no está disponible. Genera otra.');
      await importVoice(project, take.scene, file(project, take.path), undefined, take.narration);
      return { storyboard: await writeStoryboard(project) };
    }
    if (busy) throw new Error('Hay una operación de voz en curso. Espera a que termine.');
    busy = true;
    try {
      if (action === 'profile') return await createVoiceProfile(input);
      if (action === 'apply-profile') {
        const chosen = takes.get(input.id);
        if (!chosen) throw new Error('Genera y escucha una toma antes de usar el perfil en todo el reel.');
        const storyboard = await readStoryboard(project);
        const revision = digest(storyboard);
        const selected = storyboard.scenes.find(scene => scene.id === chosen.scene);
        if (selected?.narration !== chosen.narration) throw new Error('El guion de la toma cambió. Genera otra.');
        for (const scene of storyboard.scenes.filter(item => item.narration.trim())) {
          const audio = scene.id === chosen.scene ? await readFile(file(project, chosen.path))
            : await synthesizeVoiceStudio(scene.narration, chosen.profile);
          const key = createHash('sha256').update(audio).digest('hex').slice(0, 16);
          const path = 'assets/voz-importada-' + scene.id + '-' + key + '.wav';
          await writeAtomic(file(project, path), audio);
          await voiceDuration(file(project, path), scene);
          scene.voice = { mode: 'wav', path, transcript: scene.narration };
        }
        if (digest(await readStoryboard(project)) !== revision) throw new Error('El storyboard cambió. Revisa la versión actual antes de aplicar la voz.');
        await saveJson(file(project, 'storyboard.json'), storyboard);
        return { storyboard: await writeStoryboard(project) };
      }
      if (action !== 'generate') throw new Error('Acción de voz desconocida.');
      const storyboard = await readStoryboard(project);
      const scene = storyboard.scenes.find(item => item.id === input.scene);
      if (!scene?.narration.trim()) throw new Error('Elige una escena que tenga texto de narración.');
      if (typeof input.profile !== 'string' || input.profile.length > 200 || !input.profile.trim()) {
        throw new Error('Elige una voz de VoiceStudio.');
      }
      if (takes.size >= 36) throw new Error('La sesión ya contiene 36 tomas. Reinicia la vista para empezar otra revisión.');
      const id = randomUUID();
      const path = 'review/voice/' + id + '.wav';
      const audio = await synthesizeVoiceStudio(scene.narration, input.profile);
      await writeAtomic(file(project, path), audio);
      let duration;
      try {
        // Longer takes can be auditioned. Accepting one checks the actual scene limit.
        duration = await voiceDuration(file(project, path), { ...scene, duration: Number.POSITIVE_INFINITY });
      } catch (error) {
        await unlink(file(project, path));
        throw error;
      }
      takes.set(id, { id, scene: scene.id, profile: input.profile, narration: scene.narration, path, duration });
      return { id, duration, fits: duration <= scene.duration + 0.01 };
    } finally { busy = false; }
  };
}
