'use strict';

function setupNewsReadingState({ storageKey, dialog, search, getStories, openStory,
  readRecord, writeRecord, getSignature, onError }) {
  const hasStorageKey = /^[0-9A-Fa-f]{16}$/.test(storageKey ?? '');
  let saved;
  let articleIndex = -1;
  let timer;
  let ready = false;
  let lastSnapshot;
  let updated = 0;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  async function load() {
    if (!hasStorageKey) return;
    let local, stored;
    try { local = JSON.parse(localStorage.getItem(storageKey)); } catch {}
    try { stored = await readRecord(storageKey); } catch {}
    const valid = value => value && typeof value === 'object' &&
      (value.signature === undefined || value.signature === getSignature());
    const candidates = [stored, local].filter(valid);
    candidates.sort((a, b) => (Number(b.updated) || 0) - (Number(a.updated) || 0));
    saved = candidates[0];
    updated = Number(saved?.updated) || 0;
    if (typeof saved?.query === 'string') search.value = saved.query;
  }

  function save() {
    clearTimeout(timer);
    timer = undefined;
    if (!ready || !hasStorageKey) return;

    const story = dialog.open ? getStories()[articleIndex] : undefined;
    const article = story ? { title: story.title, index: articleIndex, top: dialog.scrollTop } : null;
    const snapshot = { signature: getSignature(), query: search.value, top: window.scrollY, article };
    const serialized = JSON.stringify(snapshot);
    if (serialized === lastSnapshot) return;
    lastSnapshot = serialized;
    updated = Math.max(Date.now(), updated + 1);
    const record = { ...snapshot, updated };
    let savedLocally = false;
    try {
      localStorage.setItem(storageKey, JSON.stringify(record));
      savedLocally = true;
    } catch {}
    // Use the existing per-program IndexedDB store, not a new origin-wide key.
    writeRecord(storageKey, record).catch(error => {
      if (!savedLocally) {
        if (lastSnapshot === serialized) lastSnapshot = undefined;
        onError(error);
      }
    });
  }

  function scheduleSave() {
    // Persist periodically even during continuous scrolling.
    if (timer === undefined) timer = setTimeout(save, 100);
  }

  dialog.addEventListener('scroll', scheduleSave, { passive: true });
  dialog.addEventListener('close', save);
  search.addEventListener('input', scheduleSave);
  window.addEventListener('scroll', scheduleSave, { passive: true });
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') save();
  });

  return {
    load,
    save,

    opened(index) {
      articleIndex = index;
      dialog.scrollTop = 0;
      save();
    },

    restore() {
      if (ready) return;

      const article = saved?.article;
      if (Number.isFinite(saved?.top)) window.scrollTo({ top: saved.top, left: 0, behavior: 'instant' });
      if (article && typeof article.title === 'string') {
        const stories = getStories();
        const index = stories[article.index]?.title === article.title
          ? article.index
          : stories.findIndex(story => story.title === article.title);
        if (index >= 0) {
          openStory(index);
          if (Number.isFinite(article.top)) dialog.scrollTop = article.top;
        }
      }

      if (Number.isFinite(saved?.top)) window.scrollTo({ top: saved.top, left: 0, behavior: 'instant' });
      ready = true;
      // Migrate old localStorage-only records and capture the actual restored position.
      save();
    }
  };
}
