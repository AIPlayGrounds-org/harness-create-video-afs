// Navegador · Interfaz del panel de locución (grabar, subir, generar y elegir tomas).
{
  const byId = id => document.getElementById(id);
  const field = name => byId('voice-' + name);
  const result = field('result');
  const scene = field('scene');
  const profile = field('profile');
  let recorded;
  let recorder;
  let recordingURL;
  let connectionTimer;
  const scenes = new Map(reviewConfig.scenes.map(item => [item.id, item]));

  async function call(path, payload = {}) {
    const reply = await fetch(path, {
      method: 'POST', headers: { 'X-Reel-Review': reviewConfig.token, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!reply.headers.get('content-type')?.includes('application/json')) throw new Error('La vista local ya no está disponible.');
    const response = await reply.json();
    if (!reply.ok) throw new Error(response.error || 'No se pudo completar la operación.');
    return response;
  }

  function action(button, message, callback) {
    button.addEventListener('click', async () => {
      button.disabled = true;
      message.textContent = '';
      try { await callback(); }
      catch (error) { message.textContent = error.message; }
      finally { button.disabled = false; }
    });
  }

  function selectedScene() {
    const current = scenes.get(scene.value);
    field('copy').textContent = current ? current.narration + ' (' + current.duration + ' s disponibles)' : 'Este storyboard no tiene escenas narradas.';
  }

  async function connection(tryAgain = false) {
    clearTimeout(connectionTimer);
    try {
      const status = await call('/voice/status');
      field('connection').textContent = status.available
        ? 'VoiceStudio conectado' + (status.device ? ' · ' + status.device : '')
        : 'VoiceStudio aún no responde en el puerto local 3900.';
      if (status.available) {
        const selected = profile.value;
        const { profiles } = await call('/voice/profiles');
        profile.replaceChildren(new Option('Voz del motor actual', 'default'),
          ...profiles.map(item => new Option(item.name, item.id)));
        if ([...profile.options].some(option => option.value === selected)) profile.value = selected;
      } else if (tryAgain) connectionTimer = setTimeout(() => connection(true), 2500);
    } catch (error) { field('connection').textContent = error.message; }
  }

  function renderTakes(takes) {
    const currentScene = scenes.get(scene.value);
    const list = field('takes');
    list.replaceChildren();
    for (const take of takes.filter(item => item.scene === scene.value)) {
      const entry = document.createElement('li');
      const label = document.createElement('span');
      const fits = take.duration <= currentScene.duration + 0.01;
      label.textContent = 'Toma ' + (list.children.length + 1) + ' · ' + take.duration.toFixed(1) + ' s' + (fits ? '' : ' · excede la duración de la escena');
      const audio = document.createElement('audio');
      audio.src = '/' + take.path;
      audio.controls = true;
      audio.preload = 'metadata';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = 'Usar esta toma';
      button.disabled = !fits;
      action(button, result, async () => {
        await call('/voice/accept', { id: take.id });
        sessionStorage.setItem('reel-voice-scene', take.scene);
        sessionStorage.setItem('reel-voice-profile', profile.value);
        sessionStorage.setItem('reel-review-message', 'Toma elegida. Revisa y aprueba el storyboard para preparar el montaje.');
        location.reload();
      });
      const all = document.createElement('button');
      all.type = 'button';
      all.textContent = 'Usar esta voz en todo el reel';
      all.disabled = !fits;
      action(all, result, async () => {
        result.textContent = 'Generando la narración por escena. Mantén la página abierta…';
        await call('/voice/apply-profile', { id: take.id });
        sessionStorage.setItem('reel-review-message', 'Narración preparada. Revisa y aprueba el storyboard para preparar el montaje.');
        location.reload();
      });
      entry.append(label, audio, button, all);
      list.append(entry);
    }
  }

  async function refreshTakes() {
    try { renderTakes((await call('/voice/takes')).takes); }
    catch (error) { result.textContent = error.message; }
  }

  action(field('connect'), result, async () => {
    const state = await call('/voice/start');
    if (state.detail) throw new Error(state.detail);
    await connection(true);
  });

  field('record').addEventListener('click', async () => {
    if (recorder?.state === 'recording') { recorder.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recorder = new MediaRecorder(stream);
      const chunks = [];
      recorder.addEventListener('dataavailable', event => chunks.push(event.data));
      recorder.addEventListener('stop', () => {
        stream.getTracks().forEach(track => track.stop());
        recorded = new Blob(chunks, { type: recorder.mimeType });
        field('sample').value = '';
        if (recordingURL) URL.revokeObjectURL(recordingURL);
        recordingURL = URL.createObjectURL(recorded);
        field('recorded').src = recordingURL;
        field('recorded').hidden = false;
        field('record').textContent = 'Grabar muestra';
      });
      recorder.start();
      field('record').textContent = 'Detener grabación';
    } catch (error) { result.textContent = 'No se pudo abrir el micrófono. Puedes seleccionar un archivo.'; }
  });

  action(field('profile-create'), result, async () => {
    const audio = field('sample').files[0] || recorded;
    if (!audio || audio.size > 6_000_000) throw new Error('Selecciona una muestra corta de hasta 6 MB.');
    if (!field('consent').checked) throw new Error('Confirma el permiso para usar la voz.');
    const encoded = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = reject;
      reader.readAsDataURL(audio);
    });
    result.textContent = 'Creando perfil local…';
    const name = field('name').value;
    const created = await call('/voice/profile', { name, sample: encoded, transcript: field('reference-text').value, consent: true });
    await connection();
    if (created.id && ![...profile.options].some(option => option.value === created.id)) profile.append(new Option(name, created.id));
    if (created.id) profile.value = created.id;
    result.textContent = 'Perfil creado. Selecciona una escena y genera una toma.';
  });

  action(field('generate'), result, async () => {
    result.textContent = 'Generando la toma en VoiceStudio. En CPU puede tardar varios minutos…';
    const data = await call('/voice/generate', { scene: scene.value, profile: profile.value });
    await refreshTakes();
    result.textContent = data.fits ? 'Toma lista para escuchar.' : 'La toma supera el tiempo de la escena.';
  });

  scene.addEventListener('change', () => { selectedScene(); void refreshTakes(); });
  document.querySelectorAll('[role=tab]').forEach(tab => {
    new MutationObserver(() => {
      const id = tab.id.slice(4);
      if (tab.getAttribute('aria-selected') === 'true' && scenes.has(id)) {
        scene.value = id;
        selectedScene();
        void refreshTakes();
      }
    }).observe(tab, { attributes: true, attributeFilter: ['aria-selected'] });
  });

  const status = byId('variant-result');
  action(byId('approve-reel'), status, async () => {
    status.textContent = 'Preparando composición…';
    const data = await call('/approve', { revision: reviewConfig.revision });
    sessionStorage.setItem('reel-review-message', data.studioError
      ? 'Montaje preparado. Studio sigue pendiente: ' + data.studioError
      : 'Montaje preparado.');
    if (data.studio) sessionStorage.setItem('reel-studio-url', data.studio);
    else sessionStorage.removeItem('reel-studio-url');
    location.reload();
  });
  action(byId('make-variant'), status, async () => {
    const data = await call('/variant');
    status.textContent = 'Variante guardada en ' + data.path;
  });
  const savedScene = sessionStorage.getItem('reel-voice-scene');
  if (scenes.has(savedScene)) {
    scene.value = savedScene;
    byId('tab-' + savedScene)?.click();
  }
  const message = sessionStorage.getItem('reel-review-message');
  if (message) {
    (message.startsWith('Montaje') ? status : result).textContent = message;
    sessionStorage.removeItem('reel-review-message');
  }
  const studio = sessionStorage.getItem('reel-studio-url');
  if (studio && /^http:\/\/127\.0\.0\.1:\d{2,5}\//.test(studio)) {
    const link = document.createElement('a');
    link.href = studio;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Abrir HyperFrames Studio';
    status.after(link);
  }
  selectedScene();
  void refreshTakes();
  void connection(true).then(() => {
    const savedProfile = sessionStorage.getItem('reel-voice-profile');
    if ([...profile.options].some(option => option.value === savedProfile)) profile.value = savedProfile;
  });
}
