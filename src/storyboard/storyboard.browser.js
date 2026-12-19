// Navegador · Se incrusta en storyboard.html: pestañas de escenas y previsualización.
const tabs = [...document.querySelectorAll('[role=tab]')];
function select(tab) {
  for (const item of tabs) {
    const active = item === tab;
    item.setAttribute('aria-selected', String(active));
    item.tabIndex = active ? 0 : -1;
    const panel = document.getElementById(item.getAttribute('aria-controls'));
    panel.hidden = !active;
    if (!active) panel.querySelectorAll('audio, video').forEach(media => media.pause());
  }
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => select(tab));
  tab.addEventListener('keydown', event => {
    const targets = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: tabs.length - 1 };
    if (!(event.key in targets)) return;
    const next = tabs[(targets[event.key] + tabs.length) % tabs.length];
    event.preventDefault();
    select(next);
    next.focus();
  });
});

function setupWorkspace() {
  const nav = document.querySelector('.workspace-nav div');
  const voice = document.querySelector('#voice-panel');
  const montage = document.querySelector('.review-actions');
  const views = [document.querySelector('#board'), document.querySelector('#brief')];
  const dialog = document.querySelector('.desk-dialog');
  if (dialog) {
    document.querySelector('.desk-play').addEventListener('click', () => {
      document.querySelectorAll('main video, main audio').forEach(media => media.pause());
      dialog.showModal();
      dialog.querySelector('video').play().catch(() => {});
    });
    dialog.querySelector('button').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.querySelector('video').pause());
  }
  const panels = [...document.querySelectorAll('[role=tabpanel]')];
  panels.forEach((panel, index) => {
    if (panels.length > 1) for (const [side, offset] of [['left',-1],['right',1]]) {
      const image = tabs[(index+offset+tabs.length)%tabs.length].querySelector('img');
      if (!image) continue;
      const echo = image.cloneNode(false);
      echo.className = 'echo echo-' + side;
      echo.alt = '';
      panel.querySelector('.frame').prepend(echo);
    }
    if (voice && document.getElementById('voice-scene')?.querySelector('option[value="' + tabs[index].id.slice(4) + '"]')) {
      const link = document.createElement('a');
      link.className = 'desk-link inline-flex items-center gap-2';
      link.href = '#voice-panel';
      link.textContent = 'Trabajar la locución';
      panel.querySelector('.scene-info').append(link);
    }
  });
  if (voice && montage) {
    montage.id = 'montaje';
    views.push(voice, montage);
    for (const [id, label] of [['voice-panel', 'Cabina de voz'], ['montaje', 'Montaje']]) {
      const link = document.createElement('a');
      link.href = '#' + id;
      link.textContent = label;
      nav.append(link);
    }
    const consoleView = document.createElement('div');
    consoleView.className = 'booth';
    consoleView.innerHTML = '<div class="monitor"><div class="monitor-bar"><b>Monitor de escena</b><span></span></div><div class="monitor-stage"></div><div class="script-desk"><h3>Guion de locución</h3></div></div><div class="mixer"><h3>Dirección de voz</h3></div>';
    const mixer = consoleView.querySelector('.mixer');
    const scriptDesk = consoleView.querySelector('.script-desk');
    const selector = document.querySelector('#voice-scene');
    const fields = voice.querySelector(':scope > .voice-fields');
    const sceneLabel = selector.closest('label');
    scriptDesk.prepend(sceneLabel);
    scriptDesk.append(document.querySelector('#voice-copy'));
    const status = document.querySelector('#voice-connection');
    const takes = document.querySelector('#voice-takes');
    const takeTitle = document.createElement('h3');
    takeTitle.textContent = 'Escucha de tomas';
    mixer.append(status, voice.querySelector('.voice-actions'), fields, voice.querySelector('details'), takeTitle, document.querySelector('#voice-result'), takes);
    const empty = document.createElement('p');
    empty.className = 'empty-takes';
    empty.textContent = 'Genera una toma para escucharla y compararla aquí.';
    takes.after(empty);
    document.querySelector('#voice-title').textContent = 'Cabina de voz';
    voice.append(consoleView);
    let current;
    function updateMonitor() {
      if (current === selector.value) return;
      current = selector.value;
      const tab = document.getElementById('tab-' + current);
      const panel = tab && document.getElementById(tab.getAttribute('aria-controls'));
      const source = panel?.querySelector('.screen video, .screen img');
      const stage = consoleView.querySelector('.monitor-stage');
      const previous = stage.querySelector('video');
      if (previous) previous.pause();
      stage.replaceChildren();
      if (source) {
        const media = source.cloneNode(false);
        if (media.tagName === 'VIDEO' && tab.querySelector('img')) media.poster = tab.querySelector('img').src;
        stage.append(media);
      } else stage.textContent = 'Vista previa pendiente';
      consoleView.querySelector('.monitor-bar span').textContent = tab?.querySelector('small')?.textContent || '';
    }
    selector.addEventListener('change', () => {
      document.getElementById('tab-' + selector.value)?.click();
      updateMonitor();
    });
    tabs.forEach(tab => new MutationObserver(updateMonitor).observe(tab, {attributes:true,attributeFilter:['aria-selected']}));
    updateMonitor();
  }
  const showView = () => {
    const id = views.find(view => '#' + view.id === location.hash)?.id || 'board';
    for (const view of views) {
      view.hidden = view.id !== id;
      if (view.hidden) view.querySelectorAll('video,audio').forEach(media => media.pause());
    }
    for (const link of nav.querySelectorAll('a')) {
      if (link.hash === '#' + id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    document.querySelector('header').classList.toggle('compact', id !== 'board');
    window.scrollTo(0,0);
  };
  window.addEventListener('hashchange', showView);
  showView();
}
window.addEventListener('DOMContentLoaded', setupWorkspace);

