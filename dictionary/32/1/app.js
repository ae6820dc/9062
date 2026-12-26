"use strict";
const cfg = window.dictionaryConfig;
const $ = s => document.querySelector(s);
const numberField = $("#q0"), wordField = $("#q1");
const controls = [numberField, wordField, $("#copyNumber"), $("#copyWord"), $("#copyAll"), $("#speak"), $("#speakNumber"), $("#prev"), $("#next"), $("#random")];
const fmt = n => Number(n).toLocaleString("hu-HU");
const defaultState = {id: 1, seconds: 3, rate: 1, stamp: 0};
let state = {...defaultState}, words = [], ready = false, activeMode = null, timer = null, autoEpoch = 0, savedAt = 0;
const exact = new Map(), folded = new Map();

function parseWords(texts) {
  const entries = new Set();
  for (const text of texts) {
    const lines = text.trim().split(/\r?\n/);
    if (cfg.hunspell) lines.shift();
    for (let word of lines) {
      if (cfg.hunspell) word = word.split(/[/\t ]/)[0];
      if (!cfg.strict) word = word.trim();
      if (cfg.lowercase) word = word.toLowerCase();
      if (cfg.nfc) word = word.normalize("NFC");
      const valid = cfg.validateParts ? word.split("-").every(part => cfg.pattern.test(part)) : cfg.pattern.test(word);
      if (cfg.strict && (!valid || entries.has(word))) throw new Error("Érvénytelen szótárbejegyzés");
      if (valid) entries.add(word);
    }
  }
  if (entries.size !== cfg.expectedCount) throw new Error("Váratlan szókészlet: " + entries.size);
  return [...entries];
}

const dbReady = new Promise((resolve) => {
  let settled = false, request;
  const finish = db => {
    if (settled) { if (db) db.close(); return; }
    settled = true; clearTimeout(timeout); resolve(db);
  };
  const timeout = setTimeout(() => finish(null), 1800);
  try {
    request = indexedDB.open(cfg.databaseKey, 1);
    request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains("state")) request.result.createObjectStore("state"); };
    request.onerror = request.onblocked = () => finish(null);
    request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); finish(request.result); };
  } catch { finish(null); }
});
async function dbOp(mode, fn) {
  const db = await dbReady;
  if (!db) throw new Error("IndexedDB nem érhető el");
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction("state", mode);
      const req = fn(tx.objectStore("state"));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error("Mentési hiba"));
    } catch (e) { reject(e); }
  });
}
function localRead() {
  try { return JSON.parse(localStorage.getItem(cfg.storageKey) || "null"); } catch { return null; }
}
function validState(s) { return s && Number.isSafeInteger(s.id) && Number.isFinite(s.stamp); }
async function restore() {
  let local = localRead(), backup = null;
  try { backup = await dbOp("readonly", store => store.get(cfg.storageKey)); } catch {}
  const candidates = [local, backup].filter(validState).sort((a,b) => b.stamp - a.stamp);
  state = {...defaultState, ...candidates[0]};
  if (!Number.isInteger(state.seconds) || state.seconds < 1 || state.seconds > 10) state.seconds = 3;
  if (!Number.isFinite(state.rate) || state.rate < .5 || state.rate > 2) state.rate = 1;
  savedAt = state.stamp;
}
let saveSerial = 0;
function save() {
  if (!ready) return;
  const serial = ++saveSerial;
  state.stamp = savedAt = Math.max(Date.now(), savedAt + 1);
  const snapshot = {...state};
  let localOK = false;
  try { localStorage.setItem(cfg.storageKey, JSON.stringify(snapshot)); localOK = true; } catch {}
  dbOp("readwrite", store => store.put(snapshot, cfg.storageKey)).then(() => {
    if (serial === saveSerial) $("#storageStatus").hidden = true;
  }).catch(() => {
    if (serial === saveSerial) {
      $("#storageStatus").hidden = localOK;
      $("#storageStatus").textContent = "A helyi mentés nem érhető el.";
    }
  });
}
function notice(text) { $("#status").textContent = text; }
function progress() { notice(fmt(state.id) + " / " + fmt(words.length)); }
function fit(input) {
  input.style.fontSize = "";
  if (input.scrollWidth > input.clientWidth + 1) {
    const px = parseFloat(getComputedStyle(input).fontSize);
    input.style.fontSize = Math.max(12, Math.floor(px * input.clientWidth / input.scrollWidth) - 1) + "px";
  }
}
function selectId(id, keep = null) {
  if (!ready || !Number.isInteger(id) || id < 1 || id > words.length) return false;
  state.id = id;
  if (keep !== numberField) numberField.value = String(id);
  if (keep !== wordField) wordField.value = words[id-1];
  numberField.title = String(id);
  wordField.title = words[id-1];
  fit(numberField); fit(wordField);
  progress(); save();
  return true;
}
function restoreFields() {
  if (!ready) return;
  numberField.value = String(state.id);
  wordField.value = words[state.id - 1];
  fit(numberField); fit(wordField); progress();
}
function parseId(s) {
  const value = String(s).replace(/\s/g,"");
  return /^\d+$/.test(value) ? Number(value) : NaN;
}
function lookupWord(w) {
  const v = String(w).trim();
  return exact.get(v) ?? folded.get(v.normalize("NFC").toLocaleLowerCase(cfg.locale));
}
const autoModes = ["prev", "random", "next"];
function updateAutoButtons() {
  for (const mode of autoModes) $("#" + mode).setAttribute("aria-pressed", String(mode === activeMode));
}
function stopAuto() {
  activeMode = null;
  autoEpoch++;
  clearTimeout(timer);
  timer = null;
  updateAutoButtons();
}
function randomIndex(max) {
  if (!globalThis.crypto?.getRandomValues) return Math.floor(Math.random()*max);
  const a = new Uint32Array(1), limit = 2 ** 32 - (2 ** 32 % max);
  do { crypto.getRandomValues(a); } while (a[0] >= limit);
  return a[0] % max;
}
function scheduleAuto() {
  clearTimeout(timer);
  timer = null;
  const epoch = ++autoEpoch;
  if (!activeMode || !ready) return;
  timer = setTimeout(() => {
    if (epoch === autoEpoch) tick();
  }, state.seconds * 1000);
}
function tick() {
  if (!activeMode || !ready) return;
  let next;
  if (activeMode === "prev") next = (state.id - 2 + words.length) % words.length + 1;
  else if (activeMode === "next") next = state.id % words.length + 1;
  else next = words.length > 1 ? ((state.id - 1 + 1 + randomIndex(words.length-1)) % words.length) + 1 : 1;
  selectId(next);
  scheduleAuto();
}
function toggleAuto(mode) {
  if (!ready) return;
  if (activeMode === mode) { stopAuto(); return; }
  stopAuto();
  numberField.blur();
  wordField.blur();
  activeMode = mode;
  updateAutoButtons();
  tick();
}
for (const mode of autoModes) $("#" + mode).onclick = () => toggleAuto(mode);
for (const input of [numberField, wordField]) {
  input.addEventListener("focus", () => { stopAuto(); input.select(); });
  input.addEventListener("blur", restoreFields);
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); input.blur(); }
    else if (e.key === "Escape") { restoreFields(); input.blur(); }
  });
}
numberField.addEventListener("input", () => {
  stopAuto();
  const id = parseId(numberField.value);
  if (!selectId(id, numberField)) {
    wordField.value = ""; notice("Adj meg egy számot 1 és " + fmt(words.length) + " között.");
  }
});
wordField.addEventListener("input", () => {
  stopAuto();
  const id = lookupWord(wordField.value);
  if (!selectId(id, wordField)) { numberField.value = ""; notice("Nincs pontos találat."); }
});
window.addEventListener("resize", () => { fit(numberField); fit(wordField); });
document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
window.addEventListener("pagehide", () => { stopAuto(); save(); });
async function copy(value) {
  try { await navigator.clipboard.writeText(value); notice("Másolva"); }
  catch {
    const box = document.createElement("textarea"); box.value = value; box.setAttribute("readonly","");
    box.style.cssText = "position:fixed;left:-1000px;top:0"; document.body.append(box); box.select();
    const copied = document.execCommand("copy"); box.remove(); notice(copied ? "Másolva" : "A másolás nem sikerült.");
  }
}
$("#copyNumber").onclick = () => ready && copy(String(state.id));
$("#copyWord").onclick = () => ready && copy(words[state.id - 1]);
$("#copyAll").onclick = () => ready && copy(state.id + " / " + words[state.id-1]);
function speakText(text) {
  if (!ready || !window.speechSynthesis) return notice("A felolvasás nem érhető el.");
  const speech = new SpeechSynthesisUtterance(String(text)); speech.lang = cfg.locale; speech.rate = state.rate;
  const voices = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith(cfg.locale.slice(0,2)));
  speech.voice = voices.find(v => v.localService) || voices[0] || null;
  speech.onerror = e => { if (!["interrupted","canceled"].includes(e.error)) notice("Ellenőrizd a beszédhang beállításait."); };
  speechSynthesis.cancel(); speechSynthesis.speak(speech);
}
$("#speak").onclick = () => { if (ready) speakText(words[state.id-1]); };
$("#speakNumber").onclick = () => { if (ready) speakText(state.id); };
const menu = $("#settings");
function closeMenu() { menu.hidden = true; $("#menu").setAttribute("aria-expanded","false"); }
$("#menu").onclick = () => { menu.hidden = !menu.hidden; $("#menu").setAttribute("aria-expanded",String(!menu.hidden)); };
document.addEventListener("click", e => { if (!menu.hidden && !menu.contains(e.target) && !$("#menu").contains(e.target)) closeMenu(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeMenu(); });
function syncSettings() {
  $("#seconds").value = state.seconds; $("#secondsOutput").textContent = state.seconds;
  $("#rate").value = state.rate; $("#rateOutput").textContent = fmt(state.rate) + "×";
}
$("#seconds").oninput = () => { state.seconds = Number($("#seconds").value); syncSettings(); save(); scheduleAuto(); };
$("#rate").oninput = () => { state.rate = Number($("#rate").value); syncSettings(); save(); };
document.querySelectorAll("[data-page]").forEach(b => b.onclick = () => {
  closeMenu(); $("#totalWords").textContent = fmt(words.length); $("#currentNumber").textContent = fmt(state.id); $("#" + b.dataset.page).showModal();
});
$("#share").onclick = async () => {
  closeMenu(); const url = new URL(location.href); url.hash = String(state.id);
  try { if (navigator.share) await navigator.share({title:document.title,url:url.href}); else await copy(url.href); }
  catch(e) { if (e.name !== "AbortError") await copy(url.href); }
};
let installPrompt;
window.addEventListener("beforeinstallprompt", e => {e.preventDefault();installPrompt=e;$("#install").hidden=false;});
$("#install").onclick = async () => { closeMenu(); if (installPrompt) { await installPrompt.prompt(); installPrompt=null; $("#install").hidden=true; } };
window.addEventListener("appinstalled", () => { $("#install").hidden=true; installPrompt=null; });
$("#retry").onclick = () => location.reload();
async function prepareOffline() {
  if (!("serviceWorker" in navigator)) { $("#offline").textContent = "Offline mód nem támogatott."; return; }
  try {
    await navigator.serviceWorker.register("./sw.js",{scope:"./",updateViaCache:"none"});
    await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error("timeout")),30000))]);
    const cached = await Promise.all(cfg.files.map(path=>caches.match(new URL(path,location.href).href)));
    $("#offline").textContent = cached.every(Boolean) ? "Offline szótár mentve" : "Offline szótár még nem érhető el.";
  } catch { $("#offline").textContent = "Offline mentés nem érhető el."; }
}
(async () => {
  try {
    const [texts] = await Promise.all([
      Promise.all(cfg.files.map(async name => { const r = await fetch("./" + name); if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })),
      restore()
    ]);
    words = parseWords(texts);
    words.forEach((word,index) => {
      exact.set(word,index+1);
      const key = word.normalize("NFC").toLocaleLowerCase(cfg.locale);
      if (!folded.has(key)) folded.set(key,index+1);
    });
    const shared = parseId(location.hash.slice(1));
    if (location.hash) history.replaceState(null,"",location.pathname + location.search);
    if (shared >= 1 && shared <= words.length) state.id = shared;
    if (state.id < 1 || state.id > words.length) state.id = 1;
    ready = true; controls.forEach(c => c.disabled=false);
    syncSettings(); selectId(state.id); prepareOffline();
  } catch (err) {
    console.error(err); notice("Nem sikerült betölteni a szótárat."); $("#offline").textContent = "A szótár nem érhető el."; $("#retry").hidden=false;
  }
})();
