'use strict';

function createBackgroundReader(stopSpeech, dialog) {
  const panel = document.querySelector('#background-player');
  const title = panel.querySelector('strong');
  const status = panel.querySelector('[role="status"]');
  const toggle = panel.querySelector('[data-toggle]');
  const close = panel.querySelector('[data-close]');
  const audio = document.querySelector('#background-audio');
  const buttons = new WeakMap();
  const media = navigator.mediaSession;
  let current = null;

  function setMediaAction(action, handler) {
    if (!media) return;
    try { media.setActionHandler(action, handler); } catch {}
  }

  function refresh() {
    const action = current?.worker ? 'Előkészítés megszakítása'
      : current?.url && !audio.paused ? 'Szünet'
      : 'Lejátszás';
    const icon = current?.worker ? '⏳' : current?.url && !audio.paused ? '⏸️' : '▶️';
    toggle.hidden = !current?.url;
    toggle.textContent = action;
    for (const button of document.querySelectorAll('.background-speaker')) {
      const story = buttons.get(button);
      if (!story) continue;
      const active = current?.story === story;
      const label = active ? action : 'Háttérhallgatás';
      button.textContent = active ? icon : '🎧';
      button.title = label;
      button.setAttribute('aria-label', label + ': ' + story.title);
    }
  }

  function stop() {
    if (current) {
      clearTimeout(current.timeout);
      current.worker?.terminate();
      const url = current.url;
      current = null;
      if (url) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
        URL.revokeObjectURL(url);
        if (navigator.audioSession) {
          try { navigator.audioSession.type = 'auto'; } catch {}
        }
      }
      if (media) {
        media.metadata = null;
        media.playbackState = 'none';
        for (const action of ['play', 'pause', 'stop']) setMediaAction(action, null);
      }
    }
    panel.hidden = true;
    status.textContent = '';
    refresh();
  }

  async function play() {
    const session = current;
    if (!session?.url) return;
    try {
      await audio.play();
    } catch (error) {
      if (current !== session || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') {
        status.textContent = 'A hang elkészült. Indítsd el a lejátszást a ▶ gombbal.';
      } else {
        fail();
      }
    }
  }

  function fail() {
    stop();
    title.textContent = 'Háttérhallgatás';
    status.textContent = 'A hang előkészítése nem sikerült. Próbáld újra a 🎧 gombbal.';
    panel.hidden = false;
  }

  function start(story) {
    stop();
    stopSpeech();
    const session = { story };
    current = session;
    title.textContent = story.title;
    status.textContent = 'A cikk hangjának előkészítése…';
    panel.hidden = false;
    try {
      session.worker = new Worker('./background-voice.js?v=1', { type: 'module' });
    } catch {
      fail();
      return;
    }
    session.timeout = setTimeout(fail, 60000);
    session.worker.onerror = () => {
      if (current === session) fail();
    };
    session.worker.onmessage = ({ data }) => {
      if (current !== session) return;
      clearTimeout(session.timeout);
      session.worker.terminate();
      session.worker = null;
      if (!(data instanceof ArrayBuffer) || data.byteLength <= 44) {
        fail();
        return;
      }
      session.url = URL.createObjectURL(new Blob([data], { type: 'audio/wav' }));
      if (navigator.audioSession) {
        try { navigator.audioSession.type = 'playback'; } catch {}
      }
      audio.src = session.url;
      if (media && typeof MediaMetadata === 'function') {
        media.metadata = new MediaMetadata({ title: story.title, artist: 'Világrengető Hírek' });
      }
      setMediaAction('play', play);
      setMediaAction('pause', () => audio.pause());
      setMediaAction('stop', stop);
      status.textContent = '';
      refresh();
      play();
    };
    session.worker.postMessage(story.title + '\n\n' + story.body);
    refresh();
  }

  function togglePlayback() {
    if (current?.worker) stop();
    else if (audio.paused) play();
    else audio.pause();
  }

  audio.addEventListener('playing', () => {
    if (!current?.url) return;
    status.textContent = 'Lejátszás a háttérben is';
    if (media) media.playbackState = 'playing';
    refresh();
  });
  audio.addEventListener('pause', () => {
    if (!current?.url || audio.ended) return;
    status.textContent = 'Szünet';
    if (media) media.playbackState = 'paused';
    refresh();
  });
  audio.addEventListener('ended', stop);
  audio.addEventListener('error', () => { if (current?.url && audio.error) fail(); });
  toggle.onclick = togglePlayback;
  close.onclick = stop;
  dialog.addEventListener('close', () => {
    if (!dialog.open) document.body.append(panel);
  });
  window.addEventListener('pagehide', stop);

  return {
    refresh,
    showInDialog() {
      dialog.insertBefore(panel, document.querySelector('#detailbody'));
    },
    speakerButton(story) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'background-speaker';
      buttons.set(button, story);
      button.onclick = () => {
        if (current?.story === story) togglePlayback();
        else start(story);
      };
      return button;
    },
    stop,
  };
}
