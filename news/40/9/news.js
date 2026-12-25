"use strict";

const config = newsConfig;
const { ui, lang, categories, endings } = config;
const {
  storageKey,
  databaseKey,
  store,
  batchCountKey,
  visualSpeedKey,
  autoScrollKey,
  visualProgressKey,
  readingKey,
} = config.keys;
const classic = config.theme === "classic";
const batchSize = 12;
const root = document.documentElement;
root.lang = lang;
root.dir = config.direction;
root.dataset.theme = config.theme;
for (const [name, value] of Object.entries(config.typography))
  root.style.setProperty("--" + name, value);
for (const el of document.querySelectorAll("[data-label]"))
  el.textContent = ui[el.dataset.label];
for (const el of document.querySelectorAll("[data-accessible]")) {
  const label = ui[el.dataset.accessible];
  el.setAttribute("aria-label", label);
  if (el.hasAttribute("title")) el.title = label;
}
if (ui.iosHelp) document.querySelector("#install").dataset.iosHelp = ui.iosHelp;
document.querySelector("#settings-about-page code").textContent =
  config.programId;

const symbols = [
  "☀️",
  "🌙",
  "🪐",
  "🚀",
  "🐔",
  "🌍",
  "👽",
  "🚌",
  "🥔",
  "🐧",
  "⏰",
  "☁️",
];

const grid = document.querySelector("#grid");
const detail = document.querySelector("#detail");
const search = document.querySelector("#search");
search.placeholder = ui.placeholder;
const dictionaryStatus = document.querySelector("#status");
const newButton = document.querySelector("#new");
const batchCounter = document.querySelector("#batch-count");
const batchDigits = batchCounter.firstElementChild;
const cycleFields = document.querySelectorAll(".cycle-counter output span");
const cycleLimits = [536870911n, 16777215n, 524287n, 16383n, 511n];

const pick = (items) => items[Math.floor(Math.random() * items.length)];

let words = [];
let stories = [];
let dictionaryReady;

const parseBatchCount = (value) =>
  typeof value === "string" && /^\d+$/.test(value) ? BigInt(value) : 0n;
let mainCount = 0n;
try {
  mainCount = parseBatchCount(localStorage.getItem(batchCountKey));
} catch {}
const readingState = setupNewsReadingState({
  storageKey: readingKey,
  dialog: detail,
  search,
  getStories: () => stories,
  openStory,
  readRecord,
  writeRecord,
  getSignature: batchSignature,
  onError: storageError,
});

const speakerStories = new WeakMap();
const synthesizer = window.speechSynthesis;
let playback = null;

function updateSpeaker(button) {
  const active = playback?.story === speakerStories.get(button);
  const action = active ? ui.stop : ui.speak;
  button.textContent = active ? "⏹️" : "🔊";
  button.title = action;
  button.setAttribute(
    "aria-label",
    action + ": " + speakerStories.get(button).title,
  );
}
function refreshSpeakers() {
  document.querySelectorAll(".story-speaker").forEach(updateSpeaker);
  refreshFloating();
}
function stopReading() {
  if (!playback) return;
  playback = null;
  synthesizer.cancel();
  refreshSpeakers();
}
function toggleReading(story, inDialog) {
  const wasPlaying = playback?.story === story;
  stopReading();
  if (wasPlaying) return;
  pauseVisual();
  startReading(story, inDialog);
}

// Keep the speech queue bounded, including very long generated headlines.
function speechParts(story) {
  return [story.title, ...(story.body.match(config.sentences) || [story.body])]
    .flatMap(text => {
      const chunks = [];
      let rest = text.trim();
      while (rest.length > 200) {
        const space = rest.lastIndexOf(" ", 200);
        const end = space > 0 ? space : 200;
        chunks.push(rest.slice(0, end));
        rest = rest.slice(end).trimStart();
      }
      if (rest) chunks.push(rest);
      return chunks;
    });
}
function startReading(story, inDialog = false) {
  const session = { story, inDialog, utterance: null };
  playback = session;
  refreshSpeakers();
  const voices = synthesizer.getVoices();
  const voice = config.voices
    .map((pattern) => voices.find((v) => pattern.test(v.lang)))
    .find(Boolean);
  const parts = speechParts(story);
  let index = 0;
  function fail() {
    if (playback !== session) return;
    stopReading();
    alert(ui.speechError);
  }
  function next() {
    if (playback !== session) return;
    if (index === parts.length) {
      session.utterance = null;
      void advanceContinuous(session, "speech");
      return;
    }
    const speech = new SpeechSynthesisUtterance(parts[index++]);
    session.utterance = speech;
    speech.lang = voice?.lang || config.speechLang;
    if (voice) speech.voice = voice;
    speech.onend = () => {
      if (playback === session && session.utterance === speech) next();
    };
    speech.onerror = () => {
      if (session.utterance === speech) fail();
    };
    try { synthesizer.speak(speech); } catch { fail(); }
  }
  next();
}
function speakerButton(story) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "story-speaker";
  speakerStories.set(button, story);
  updateSpeaker(button);
  button.hidden = !synthesizer || !window.SpeechSynthesisUtterance;
  button.onclick = () => toggleReading(story, detail.contains(button) && detail.open);
  return button;
}
window.addEventListener("pagehide", stopReading);

function restoreStories() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (
      Array.isArray(saved) &&
      saved.length &&
      saved.every(
        (s) => typeof s?.title === "string" && typeof s.body === "string",
      )
    )
      return saved;
  } catch {}
  return [];
}

let dbPromise;
function openNewsDB() {
  return (dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(databaseKey, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
async function readRecord(key) {
  const db = await openNewsDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function writeRecord(key, value) {
  const db = await openNewsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(value, key);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
function storageError(err) {
  console.error(err);
  const el = document.querySelector("#storage-status");
  el.textContent = ui.storageError;
  el.hidden = false;
}

function randomText(min, range, body = false) {
  const length = min + Math.floor(Math.random() * range);
  // Keep the draw order stable, including separators and quotes.
  const selected = Array.from({ length }, () => pick(words));
  if (config.capitalize)
    selected[0] = selected[0][0].toLocaleUpperCase(lang) + selected[0].slice(1);
  let comma = -1,
    quote = -1;
  if (body && config.separators.length && length > 7 && Math.random() < 0.65) {
    const pos = 2 + Math.floor(Math.random() * (length - 4));
    if (config.attached) comma = pos - 1;
    else selected.splice(pos, 0, pick(config.separators));
  }
  if (body && config.quotes && length >= 7) {
    const pos = 1 + Math.floor(Math.random() * (length - 3));
    if (Math.random() < 0.5) comma = pos;
    if (Math.random() < 0.16) quote = pos + 1;
  }
  const tokens = [];
  selected.forEach((word, index) => {
    if (index && !config.compact) tokens.push(" ");
    if (index === quote) tokens.push(config.quotes[0], word, config.quotes[1]);
    else tokens.push(word);
    if (index === comma)
      tokens.push(config.attached ? pick(config.separators) : ",");
  });
  tokens.push(pick(endings));
  return tokens;
}
function generateStory() {
  const bodyTokens = [];
  for (let i = 0; i < 374; i++) {
    if (i && !config.compact) bodyTokens.push(" ");
    bodyTokens.push(...randomText(5, 14, true));
  }

  const titleTokens = randomText(68, 103);
  return {
    title: titleTokens.join(""),
    body: bodyTokens.join(""),
    titleLengths: titleTokens.map((w) => w.length).join(","),
    bodyLengths: bodyTokens.map((w) => w.length).join(","),
    category: pick(categories),
    symbol: pick(symbols),
  };
}

// Build and render in a single turn; persist the replacement batch before
// any later generated batch can write. No browser reload is needed.
function generateBatch({ continuous = false, inDialog = false } = {}) {
  const nextStories = Array.from({ length: batchSize }, generateStory);
  if (!continuous) stopReading();
  stopVisual();
  clearMorse();
  visualProgress = {};
  markedSlot = -1;
  stories = nextStories;
  const saved = writeRecord(storageKey, stories);
  saveVisualProgress();
  if (continuous) search.value = "";
  render();
  if (continuous) {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    if (inDialog) openStory(0);
  }
  readingState.save();
  return saved;
}

// Use the displayed order, including active search filters. Both modes use
// this same transition, but only one mode owns the reading loop at a time.
function nextDisplayedStory(story) {
  const slot = stories.indexOf(story);
  const button = Array.from(grid.querySelectorAll(".visual-reader"))
    .find(b => Number(b.dataset.slot) > slot);
  return button ? stories[Number(button.dataset.slot)] : null;
}
async function advanceContinuous(session, mode, lastTop) {
  const active = () => mode === "visual" ? visualSession === session : playback === session;
  if (!active()) return;
  const inDialog = detail.open && (mode === "visual"
    ? detail.contains(session.button)
    : session.inDialog && detail.querySelector(".visual-reader")?.dataset.slot === String(stories.indexOf(session.story)));
  let next = nextDisplayedStory(session.story);
  let rolledOver = false;
  try {
    if (!next) {
      if (!words.length) {
        await dictionaryReady;
        if (!active()) return;
        if (!words.length) throw Error(ui.dictionaryError);
      }
      // A manual stop while waiting for the dictionary never restarts.
      if (!active()) return;
      if (mode === "speech") playback = null;
      const saved = generateBatch({ continuous: true, inDialog });
      saved.catch(storageError);
      incrementCounter();
      next = stories[0];
      rolledOver = true;
    } else {
      if (mode === "visual") {
        clearVisual(session.story);
        stopVisual();
      }
      // Speech's prior utterance has ended; don't cancel the synthesis
      // engine in between articles.
      else playback = null;
      if (inDialog) openStory(stories.indexOf(next));
    }
    if (mode === "speech") {
      if (!inDialog && !rolledOver) {
        const target = grid.querySelector(`.visual-reader[data-slot="${stories.indexOf(next)}"]`);
        target?.closest("article")?.scrollIntoView({ block: "start", behavior: "instant" });
      }
      startReading(next, inDialog);
    } else {
      const slot = stories.indexOf(next);
      delete visualProgress[slot];
      markedSlot = -1;
      const target = (inDialog ? detail : grid).querySelector(`.visual-reader[data-slot="${slot}"]`);
      if (!target) throw Error("Next article is unavailable");
      target.startFresh({
        // Preserve relative scrolling between articles; a new page starts
        // at the top and the first word is only revealed if necessary.
        lastTop: !inDialog && !rolledOver ? lastTop : undefined,
        reveal: rolledOver || inDialog,
      });
    }
  } catch (error) {
    if (mode === "visual") pauseVisual(); else stopReading();
    if (words.length) storageError(error);
    else console.error(error);
  }
}

function showLastDigits() {
  batchCounter.scrollLeft = batchCounter.scrollWidth;
}
async function writeBatchCount(count) {
  const db = await openNewsDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    const records = tx.objectStore(store);
    const previous = records.get(batchCountKey);
    previous.onsuccess = () => {
      if (count > parseBatchCount(previous.result))
        records.put(count.toString(), batchCountKey);
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function restoreBatchCount() {
  try {
    const stored = parseBatchCount(await readRecord(batchCountKey));
    if (stored > mainCount) mainCount = stored;
    else if (mainCount > stored) await writeBatchCount(mainCount);
  } catch {
    // Keep the existing local count if the database is temporarily unavailable.
  }
  showBatchCount();
}

function incrementCounter() {
  const count = ++mainCount;
  let savedLocally = false;
  try {
    localStorage.setItem(batchCountKey, count.toString());
    savedLocally = true;
  } catch {}
  writeBatchCount(count).catch(error => {
    if (!savedLocally) storageError(error);
  });
  showBatchCount();
}

function showBatchCount() {
  batchDigits.textContent = mainCount.toString();
  showLastDigits();

  let position = mainCount;
  for (let i = cycleLimits.length - 1; i >= 0; i--) {
    const range = cycleLimits[i] + 1n;
    cycleFields[i].textContent = (position % range).toString();
    position /= range;
  }
}
showBatchCount();
new ResizeObserver(showLastDigits).observe(batchCounter);

function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function shareStory(story) {
  const text =
    ui.prefix +
    story.title +
    "\n\n" +
    story.body +
    "\n\n" +
    (classic ? location.href.split("#")[0] : location.href);
  try {
    if (navigator.share) {
      await navigator.share({ title: story.title, text });
      return;
    }
    await navigator.clipboard.writeText(text);
    alert(ui.copied);
  } catch (error) {
    if (error.name !== "AbortError") prompt(ui.copy, text);
  }
}

let visualSpeed = 120;
try {
  const n = Number(localStorage.getItem(visualSpeedKey));
  if (n >= 10 && n <= 1200) visualSpeed = Math.round(n / 10) * 10;
} catch {}
const settingsDialog = document.querySelector("#settings-dialog"),
  speedInput = document.querySelector("#visual-speed"),
  speedOutput = document.querySelector("#visual-speed-value");
function setVisualSpeed(n) {
  visualSpeed = n;
  speedInput.value = n;
  speedOutput.textContent = n + ui.rate + Math.round(60000 / n) + ui.ms;
  try {
    localStorage.setItem(visualSpeedKey, String(n));
  } catch {}
}
setVisualSpeed(visualSpeed);
speedInput.oninput = () => setVisualSpeed(Number(speedInput.value));
document.querySelector("#speed-reset").onclick = () => setVisualSpeed(120);
let autoScroll = true;
try { autoScroll = localStorage.getItem(autoScrollKey) !== "0"; } catch {}
const autoScrollInput = document.querySelector("#auto-scroll");
autoScrollInput.checked = autoScroll;
autoScrollInput.onchange = () => {
  autoScroll = autoScrollInput.checked;
  try { localStorage.setItem(autoScrollKey, autoScroll ? "1" : "0"); } catch {}
};
const settingsPages = {
  menu: ui.settings,
  speed: ui.speed,
  morse: ui.menuMorse,
  scroll: ui.autoScrollMenu,
  about: ui.about,
};
function showSettingsPage(page = "menu") {
  document.querySelector("#settings-menu").hidden = page !== "menu";
  for (const section of settingsDialog.querySelectorAll("section"))
    section.hidden = section.id !== "settings-" + page + "-page";
  document.querySelector("#settings-heading").textContent = settingsPages[page];
}
for (const name of ["speed", "morse", "scroll", "about"]) {
  document.querySelector("#settings-" + name + "-open").onclick = () =>
    showSettingsPage(name);
  document.querySelector("#settings-" + name + "-page > button").onclick = () =>
    showSettingsPage();
}
document.querySelector("#settings-open").onclick = () => {
  showSettingsPage();
  settingsDialog.showModal();
};
document.querySelector("#settings-close").onclick = () =>
  settingsDialog.close();

let visualProgress = {};
function batchSignature() {
  return stories.map((s) => s.title).join("\u0000");
}
let markedSlot = -1;
let progressTime = 0;
async function restoreVisualProgress() {
  const stored = await readRecord(visualProgressKey);
  let local;
  try { local = JSON.parse(localStorage.getItem(visualProgressKey)); } catch {}
  const signature = batchSignature();
  const saved = [stored, local].filter(x => x?.signature === signature)
    .sort((a, b) => b.updated - a.updated)[0];
  if (!saved) return;
  visualProgress = saved.positions;
  markedSlot = saved.markedSlot;
  progressTime = saved.updated;
}
function saveVisualProgress() {
  progressTime = Math.max(Date.now(), progressTime + 1);
  const snapshot = {
    signature: batchSignature(),
    positions: { ...visualProgress },
    markedSlot,
    updated: progressTime,
  };
  // Keep the last step even if the page closes before IndexedDB commits.
  try { localStorage.setItem(visualProgressKey, JSON.stringify(snapshot)); } catch {}
  writeRecord(visualProgressKey, snapshot).catch(storageError);
}
function visualPosition(story) {
  return visualProgress[stories.indexOf(story)]?.index ?? 0;
}
function rememberVisual(story, index, offset) {
  const slot = stories.indexOf(story);
  if (slot < 0) return;
  const last = visualProgress[slot];
  if (last?.index !== index) incrementCounter();
  else if (markedSlot === slot && last.offset === offset) return;
  const completed = (last?.completed ?? 0) + Number(last?.index !== index);
  visualProgress[slot] = { index, offset, completed };
  markedSlot = slot;
  saveVisualProgress();
}
function clearVisual(story) {
  markedSlot = -1;
  delete visualProgress[stories.indexOf(story)];
  saveVisualProgress();
}
let visualSession = null;
let lastVisualButton = null;
const floatingReader = document.createElement("button");
floatingReader.type = "button";
floatingReader.className = "floating-reader";
floatingReader.hidden = true;
const dialogReader = floatingReader.cloneNode();
document.body.append(floatingReader);
detail.append(dialogReader);
function visibleReader() {
  const buttons = [
    ...(detail.open ? detail : grid).querySelectorAll(".visual-reader"),
  ];
  if (
    visualSession?.button?.isConnected &&
    buttons.includes(visualSession.button)
  )
    return visualSession.button;
  if (detail.open) return buttons[0];
  // Manual scrolling must not redirect Resume to a different article.
  if (pausedVisual && buttons.includes(pausedVisual.button)) return pausedVisual.button;
  const y = window.innerHeight / 2;
  return (
    buttons.find((b) => {
      const r = b.closest("article").getBoundingClientRect();
      return r.top <= y && r.bottom >= y;
    }) ||
    (buttons.includes(lastVisualButton)
      ? lastVisualButton
      : buttons.find((b) => {
          const r = b.closest("article").getBoundingClientRect();
          return r.bottom > 0 && r.top < window.innerHeight;
        }))
  );
}
function refreshFloating() {
  // While speaking, the same floating control provides an always-visible
  // stop button even if the user has scrolled to another article.
  if (playback) {
    for (const f of [floatingReader, dialogReader]) {
      f.hidden = (f === dialogReader) !== detail.open;
      f.textContent = "⏹";
      f.title = ui.stop;
      f.setAttribute("aria-label", f.title);
      f.setAttribute("aria-pressed", "true");
    }
    return;
  }
  const b = visibleReader(),
    active = !!visualSession && visualSession.button === b;
  for (const f of [floatingReader, dialogReader]) {
    f.hidden = !b || (f === dialogReader) !== detail.open;
    f.textContent = active ? "⏸" : "▶";
    f.title = active ? ui.pause : ui.resume;
    f.setAttribute("aria-label", f.title);
    f.setAttribute("aria-pressed", String(active));
  }
}
for (const f of [floatingReader, dialogReader])
  f.onclick = () => {
    if (playback) { stopReading(); return; }
    const b = visibleReader();
    if (b) b.click();
    refreshFloating();
  };
window.addEventListener("scroll", refreshFloating, { passive: true });
window.addEventListener("resize", refreshFloating);
window.addEventListener("pageshow", refreshFloating);
document.addEventListener("visibilitychange", refreshFloating);
detail.addEventListener("close", refreshFloating);
new MutationObserver(refreshFloating).observe(grid, { childList: true });
new MutationObserver(refreshFloating).observe(detail, {
  attributes: true,
  attributeFilter: ["open"],
});

let pausedVisual = null;
function pauseVisual() {
  const s = visualSession;
  if (!s) return;
  visualSession = null;
  clearTimeout(s.timer);
  pausedVisual = s;
  s.button.textContent = "👁️";
  s.button.setAttribute("aria-pressed", "false");
  refreshFloating();
}
function stopVisual() {
  pauseVisual();
  if (!pausedVisual) return;
  CSS.highlights?.delete("news-reading-fragment");
  for (const [el, original] of pausedVisual.originals) el.textContent = original;
  pausedVisual = null;
}
function restoreMark(container) {
  const button = container.querySelector(`.visual-reader[data-slot="${markedSlot}"]`);
  if (button && visualProgress[markedSlot]) button.restoreMark();
}
function visualButton(h, p, story) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "visual-reader";
  b.textContent = "👁️";
  b.title = visualPosition(story) > 0 && ui.continue ? ui.continue : ui.visual;
  b.setAttribute("aria-label", b.title);
  b.setAttribute("aria-pressed", "false");
  const slot = stories.indexOf(story);
  b.dataset.slot = slot;
  b.onclick = () => visualSession?.button === b ? pauseVisual() : prepare(false);
  b.restoreMark = () => prepare(true);
  b.startFresh = transition => prepare(false, transition);
  function prepare(restoring, transition = null) {
    if (!restoring) stopReading();
    stopVisual();
    lastVisualButton = b;
    const originals = [h, p].map((el) => [el, el.textContent]);
    const words = [];
    for (const [el, original] of originals) {
      const frag = document.createDocumentFragment();
      const encoded = el === h ? story.titleLengths : story.bodyLengths;
      let offset = 0;
      const lengths =
        typeof encoded === "string" ? encoded.split(",").map(Number) : [];
      const exact =
        lengths.length &&
        lengths.every((n) => Number.isInteger(n) && n > 0) &&
        lengths.reduce((a, b) => a + b, 0) === original.length;
      const tokens = exact
        ? lengths.map((n) => {
            const token = original.slice(offset, offset + n);
            offset += n;
            return token;
          })
        : config.compact
          ? typeof Intl.Segmenter === "function"
            ? Array.from(
                new Intl.Segmenter(lang, { granularity: "word" }).segment(
                  original,
                ),
                (x) => x.segment,
              )
            : Array.from(original)
          : original.split(/(\s+|[.!?,;:]+)/u);
      for (const token of tokens) {
        if (!token) continue;
        if (!/\p{L}/u.test(token)) {
          frag.append(document.createTextNode(token));
          continue;
        }
        const span = document.createElement("span");
        span.textContent = token;
        frag.append(span);
        words.push(span);
      }
      el.replaceChildren(frag);
    }
    const s = { button: b, originals, story, timer: null };
    visualSession = s;
    refreshFloating();
    b.textContent = "⏹️";
    b.setAttribute("aria-pressed", "true");
    let i = Math.min(visualPosition(story), Math.max(0, words.length - 1));
    let offset = visualProgress[slot]?.offset ?? 0, previous = null, previousWord = null;
    const customHighlight = typeof Highlight === "function" && !!CSS.highlights;
    function fragments(word) {
      const node = word.firstChild;
      const text = node.textContent;
      const groups = [];
      let pos = 0;
      const units = typeof Intl.Segmenter === "function"
        ? Array.from(new Intl.Segmenter(lang, { granularity: "grapheme" }).segment(text), x => x.segment)
        : Array.from(text);
      for (const unit of units) {
        const range = document.createRange();
        range.setStart(node, pos);
        range.setEnd(node, pos + unit.length);
        // At an automatic hyphenation boundary a character range can
        // include a rectangle on the preceding line. Use its last
        // non-empty rectangle to identify the actual character line.
        const rects = Array.from(range.getClientRects()).filter(r => r.width > 0 && r.height > 0);
        const rect = rects[rects.length - 1];
        const last = groups[groups.length - 1];
        if (rect && last && Math.abs(rect.top - last.top) <= 1) {
          last.end = pos + unit.length;
        } else if (rect) {
          groups.push({ start: pos, end: pos + unit.length, top: rect.top });
        }
        pos += unit.length;
      }
      return groups.map(g => {
        const range = document.createRange();
        range.setStart(node, g.start);
        range.setEnd(node, g.end);
        return { ...g, range };
      });
    }
    function step() {
      if (visualSession !== s) return;
      if (!b.isConnected) { stopVisual(); return; }
      if (i >= words.length) {
        const rect = previous?.getBoundingClientRect();
        // Keep the last marked word while a new dictionary is loading.
        // On successful transition, the next article gets a fresh position.
        void advanceContinuous(s, "visual", rect?.top);
        return;
      }
      const w = words[i];
      const parts = fragments(w);
      const part = parts.find(g => g.end > offset) || parts[0];
      if (!part && restoring) return stopVisual();
      if (!part) { i++; offset = 0; s.timer = setTimeout(step, 0); return; }
      previousWord?.classList.remove("visual-word-active");
      // Center the active fragment once, independently of relative line tracking.
      if (!restoring && !previous) {
        const inDialog = detail.open && detail.contains(w);
        const center = inDialog
          ? detail.getBoundingClientRect().top + detail.clientTop + detail.clientHeight / 2
          : window.innerHeight / 2;
        const rect = part.range.getBoundingClientRect();
        const scroller = inDialog ? detail : window;
        let delta = rect.top + rect.height / 2 - center;
        if (transition) {
          if (Number.isFinite(transition.lastTop)) {
            delta = autoScroll ? rect.top - transition.lastTop : 0;
          } else {
            const top = inDialog ? detail.getBoundingClientRect().top + detail.clientTop : 0;
            const bottom = top + (inDialog ? detail.clientHeight : window.innerHeight);
            delta = transition.reveal
              ? rect.top < top ? rect.top - top
                : rect.bottom > bottom ? rect.bottom - bottom : 0
              : 0;
          }
        }
        if (delta) scroller.scrollBy({ top: delta, left: 0, behavior: "instant" });
      }
      if (autoScroll && previous) {
        // Use the same character geometry as fragment detection.
        // A range at a hyphenation boundary may include the preceding line.
        function lineRect(range) {
          const rects = Array.from(range.getClientRects()).filter(r => r.width > 0 && r.height > 0);
          return rects[rects.length - 1];
        }
        const a = lineRect(previous);
        const z = lineRect(part.range);
        if (a && z && z.top - a.top > 1) {
          const scroller = detail.open && detail.contains(w) ? detail : window;
          scroller.scrollBy({ top: z.top - a.top, left: 0, behavior: "instant" });
        }
      }
      if (customHighlight) CSS.highlights.set("news-reading-fragment", new Highlight(part.range));
      else w.classList.add("visual-word-active");
      if (!restoring) rememberVisual(story, i, part.start);
      if (ui.position) b.title = ui.position + (i + 1) + " / " + words.length + " · " + visualProgress[slot].completed;
      if (restoring) return pauseVisual();
      previous = part.range;
      previousWord = w;
      offset = part.end;
      if (offset >= w.textContent.length || part === parts[parts.length - 1]) { i++; offset = 0; }
      s.timer = setTimeout(step, 60000 / visualSpeed);
    }
    step();
  }
  return b;
}
detail.addEventListener("close", () => {
  stopVisual();
  restoreMark(grid);
});
window.addEventListener("pagehide", pauseVisual);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pauseVisual();
    stopReading();
  }
});

function illustration(symbol) {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#14233c"/><stop offset="1" stop-color="#523f75"/></linearGradient></defs><rect width="800" height="450" fill="url(#g)"/><text x="400" y="225" font-size="150" text-anchor="middle" dominant-baseline="central">' +
    symbol +
    "</text></svg>";
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
function artwork(story, expanded = false) {
  if (!classic) {
    const tile = element("div", story.symbol, "art");
    tile.setAttribute("aria-hidden", "true");
    return tile;
  }
  const image = document.createElement("img");
  image.alt = (expanded ? ui.detailAlt : ui.alt) + story.symbol;
  image.src = illustration(story.symbol);
  if (expanded) {
    image.width = 800;
    image.height = 450;
    image.style.height = "auto";
  } else image.className = "art";
  return image;
}
function normalizeSearch(text) {
  const value = text.normalize("NFC");
  if (config.searchMode === "persian")
    return value
      .replace(/[يى]/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/[\u064b-\u0652\u200c]/g, "");
  const lower = value.toLocaleLowerCase(lang);
  if (config.searchMode === "vietnamese")
    return lower.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
  return lower;
}
document.querySelector("#close").onclick = () => detail.close();
function openStory(index) {
  stopVisual();
  const story = stories[index];
  if (classic) {
    detail.querySelectorAll("img,.tag,small").forEach((node) => node.remove());
    detail
      .querySelector("#detail-title")
      .before(
        artwork(story, true),
        element("div", story.category + ui.detailTag, "tag"),
      );
    detail.querySelector("#detail-body").after(element("small", ui.note));
  }

  document.querySelector("#detail-title").textContent = story.title;
  document.querySelector("#detail-body").textContent = story.body;
  detail.querySelector(".story-speaker")?.remove();
  detail.querySelector(".visual-reader")?.remove();
  detail.querySelector(".morse-reader")?.remove();
  detail.querySelector(".morse-download")?.remove();
  document
    .querySelector(classic ? "#detail-title" : "#detail-body")
    .before(
      speakerButton(story),
      morseButton(story),
      visualButton(
        document.querySelector("#detail-title"),
        document.querySelector("#detail-body"),
        story,
      ),
    );
  refreshMorse();
  if (!detail.open) detail.showModal();
  restoreMark(detail);
  readingState.opened(index);
}

function render() {
  stopVisual();
  const query = normalizeSearch(classic ? search.value : search.value.trim());
  grid.replaceChildren();
  for (const [index, story] of stories.entries()) {
    const text = normalizeSearch(
      [story.title, story.body, story.category].join(" "),
    );
    if (!text.includes(query)) continue;

    const art = artwork(story);
    const read = element("button", ui.read);
    read.onclick = () => openStory(index);
    const share = element("button", ui.share);
    share.onclick = () => shareStory(story);
    const actions = element("div", "", "actions");
    const h = element("h2", story.title),
      p = element("p", story.body);
    actions.append(
      speakerButton(story),
      morseButton(story),
      visualButton(h, p, story),
      read,
      share,
    );
    const content = element("div", "", "content");
    content.append(
      element("div", story.category + ui.tag, "tag"),
      actions,
      h,
      p,
    );
    const article = document.createElement("article");
    article.append(art, content);
    grid.append(article);
  }
  restoreMark(grid);
  refreshMorse();
}

async function loadDictionary() {
  try {
    const files = await Promise.all(
      config.files.map(async (file) => {
        const response = await fetch("./" + file);
        if (!response.ok) throw Error("Dictionary HTTP " + response.status);
        return response.text();
      }),
    );
    const entries = new Set();
    for (const file of files) {
      const lines = file.trim().split(/\r?\n/);
      if (config.hunspell) lines.shift();
      for (let word of lines) {
        if (config.hunspell) word = word.split(/[/\t ]/)[0];
        if (!config.strict) word = word.trim();
        if (config.lowercase) word = word.toLowerCase();
        if (config.nfc) word = word.normalize("NFC");
        const valid = config.validateParts
          ? word.split("-").every((part) => config.pattern.test(part))
          : config.pattern.test(word);
        if (config.strict && (!valid || entries.has(word)))
          throw Error("Invalid dictionary entry");
        if (valid) entries.add(word);
      }
    }
    if (entries.size !== config.size)
      throw Error("Unexpected dictionary size: " + entries.size);
    words = Array.from(entries);

    if (!stories.length) {
      await generateBatch();
      readingState.restore();
    }
    newButton.disabled = false;
    dictionaryStatus.hidden = true;
  } catch (error) {
    dictionaryStatus.textContent = ui.dictionaryError;
    dictionaryStatus.hidden = false;
    console.error(error);
  }
}

newButton.onclick = async () => {
  newButton.disabled = true;
  try {
    await generateBatch();
    incrementCounter();
  } catch (error) {
    storageError(error);
  } finally {
    newButton.disabled = false;
  }
};
search.oninput = render;
newButton.disabled = true;
(async () => {
  try {
    // Never replace an existing IndexedDB batch during legacy import.
    const [stored] = await Promise.all([
      readRecord(storageKey),
      restoreBatchCount(),
    ]);
    stories =
      Array.isArray(stored) && stored.length ? stored : restoreStories();
    if (stories.length) {
      if (!stored?.length) await writeRecord(storageKey, stories);
      await restoreVisualProgress();
      await readingState.load();
      render();
      readingState.restore();
    }
    dictionaryReady = loadDictionary();
    await dictionaryReady;
  } catch (error) {
    storageError(error);
  }
})();
