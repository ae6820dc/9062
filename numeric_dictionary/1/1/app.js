const $ = (s) => document.querySelector(s),
  key = "0d9248af954a7627",
  legacy = "7db76c76e46e7e57ff6cfa9b9a2fcba3";
const state = { id: 1, rate: 1, randomSeconds: 3, search: 0, random: 0 };
let localState;
try {
  localState = localStorage.getItem(key);
  Object.assign(state, JSON.parse(localState ?? (legacy ? localStorage.getItem(legacy) : null)));
} catch {}
// Legacy keys are read only. Keep the IndexedDB fallback for blocked localStorage.
let useBackup = false, writeVersion = 0;
const backupDb = new Promise((resolve, reject) => {
  const request = indexedDB.open("a072ad219e48b564", 1);
  let settled = false;
  const timer = setTimeout(() => fail(new Error("Storage open timed out")), 1500);
  function fail(error) {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    reject(error);
  }
  request.onupgradeneeded = () => {
    request.result.createObjectStore("state");
  };
  request.onerror = () => fail(request.error);
  request.onblocked = () => fail(new Error("Storage open blocked"));
  request.onsuccess = () => {
    const db = request.result;
    if (settled) return db.close();
    settled = true;
    clearTimeout(timer);
    db.onversionchange = () => db.close();
    resolve(db);
  };
});
async function backupTransaction(mode, action) {
  const db = await backupDb;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("state", mode);
    const request = action(tx.objectStore("state"));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });
}
const stateReady = backupTransaction("readonly", (store) => store.get(key))
  .then(saved => saved ?? (legacy && !localState
    ? backupTransaction("readonly", store => store.get(legacy)) : null))
  .then((saved) => {
    if (saved && typeof saved === "object") {
      Object.assign(state, saved);
      useBackup = true;
    }
  })
  .catch(() => {});
const fmt = (n) => n.toLocaleString("hu-HU", { useGrouping: "always" });
const statusBox = $("#status"),
  results = $("#results");
function notice(s) {
  statusBox.textContent = s;
}
function save() {
  const version = ++writeVersion;
  if (!useBackup) {
    try {
      localStorage.setItem(key, JSON.stringify(state));
      return;
    } catch {
      useBackup = true;
    }
  }
  const snapshot = { ...state };
  backupTransaction("readwrite", (store) => store.put(snapshot, key)).catch(() => {
    if (version === writeVersion) notice("A mentés nem érhető el.");
  });
}
const flags = ["", "HUN", "ENG"];
const icon = (d) =>
  '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
  d +
  '"/></svg>';
const fields = ["Azonosító", "Magyar", "Angol"].map((label, i) => {
  const el = document.createElement("article");
  el.innerHTML =
    '<div><label for="q' +
    i +
    '">' +
    (i ? "<b>" + flags[i] + "</b> " : "") +
    label +
    "</label>" +
    (i
      ? '<button title="' +
        label +
        ' felolvasása">' +
        icon("M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q6 7 0 14") +
        "</button>"
      : "") +
    '<button title="' +
    label +
    ' másolása">' +
    icon("M9 9h11v12H9z M5 15H3V3h11v2") +
    '</button></div><input disabled autocomplete="off" spellcheck="false" autocapitalize="off" id="q' +
    i +
    '" inputmode="' +
    (i ? "text" : "numeric") +
    '">';
  $(".cards").append(el);
  const input = el.querySelector("input");
  input.lang = i === 2 ? "en-GB" : "hu";
  input.dir = input.lang.startsWith("ar") ? "rtl" : "ltr";
  if (i)
    el.querySelector("button").onclick = () =>
      speak(input.value, i === 1 ? "hu-HU" : "en-GB");
  el.querySelector("button:last-child").onclick = () => copy(input.value);
  input.onfocus = () => input.select();
  input.onblur = () => {
    if (current) input.value = current[i];
  };
  input.oninput = () => query(i, input.value, true);
  input.onkeydown = (e) => {
    if (e.key === "Enter") results.querySelector("button")?.click();
  };
  return input;
});
async function copy(s) {
  if (!s) return;
  try {
    await navigator.clipboard.writeText(s);
    notice("Másolva");
  } catch {
    prompt("Másolás kézzel", s);
  }
}
function speak(s, lang) {
  if (!s) return;
  if (!window.speechSynthesis) return notice("A felolvasás nem támogatott.");
  const u = new SpeechSynthesisUtterance(s);
  u.lang = lang;
  u.rate = state.rate;
  const voices = speechSynthesis
    .getVoices()
    .filter((v) => v.lang.startsWith(lang.slice(0, 2)));
  const voice =
    voices.find((v) => v.localService && v.lang === lang) ||
    voices.find((v) => v.localService) ||
    voices.find((v) => v.lang === lang) ||
    voices[0];
  if (voice) u.voice = voice;
  u.onerror = (e) => {
    if (!["interrupted", "canceled"].includes(e.error))
      notice("Ellenőrizd a telepített beszédhangokat.");
  };
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
const sharedId = Number(location.hash.slice(1));
let ids = [],
  seq = 0,
  current = null,
  timer;
const worker = new Worker("worker.js");
const nav = [...document.querySelectorAll("nav button")];
nav.forEach((b) => (b.disabled = true));
function query(col, value, manual = false) {
  let q = String(value).trim().normalize("NFC").toLowerCase();
  if (col === 2 && fields[2].lang.startsWith("ar"))
    q = q.replace(/[\u064B-\u065F\u0670\u0640]/g, "");
  if (col === 2 && fields[2].lang.startsWith("ru"))
    q = q.replace(/\u0301/g, "");
  if (col === 2 && fields[2].lang === "la")
    q = q.replace(/[āēīōūȳ]/g, c => "aeiouy"["āēīōūȳ".indexOf(c)]);
  seq++;
  clearTimeout(timer);
  results.replaceChildren();
  current = null;
  $("#copyAll").disabled = true;
  if (manual) {
    fields.forEach((f, i) => {
      if (col !== i) f.value = "";
    });
    notice(q ? "Keresés…" : "Írj be egy szót vagy számot.");
    if (!q) return;
    timer = setTimeout(() => {
      state.search++;
      save();
      worker.postMessage({ seq, col, q });
    }, 140);
  } else worker.postMessage({ seq, col, q });
}
function choose(row, active = -1) {
  current = row;
  state.id = row[0];
  fields.forEach((f, i) => {
    if (i !== active) f.value = row[i];
    f.style.fontSize = "";
    if (f.scrollWidth > f.clientWidth)
      f.style.fontSize =
        Math.max(
          16,
          (parseFloat(getComputedStyle(f).fontSize) * f.clientWidth) /
            f.scrollWidth -
            1,
        ) + "px";
    f.title = String(row[i]);
  });
  $("#copyAll").disabled = false;
  notice(fmt(ids.indexOf(row[0]) + 1) + " / " + fmt(ids.length));
  save();
}
worker.onerror = () => {
  $("#retry").hidden = false;
  $("#offline").textContent = "Az offline szótár hiányos.";
  notice("Betöltési hiba. Töltsd újra az oldalt.");
};
worker.onmessage = async ({ data: d }) => {
  await stateReady;
  if (d.error) return worker.onerror();
  if (d.ids) {
    ids = d.ids;
    offline(d.stored);
    [...fields, ...nav].forEach((b) => (b.disabled = false));
    query(
      0,
      ids.includes(sharedId)
        ? sharedId
        : ids.includes(state.id)
          ? state.id
          : ids[0],
    );
    return;
  }
  if (d.seq !== seq) return;
  if (!d.rows.length) return notice("Nincs találat.");
  if (d.exact)
    choose(
      d.rows[0],
      d.col && document.activeElement === fields[d.col] ? d.col : -1,
    );
  else notice("Javaslatok");
  if (d.rows.length > 1 || !d.exact) {
    const heading = document.createElement("strong");
    heading.textContent = d.exact
      ? "Találatok (" + fmt(d.rows.length) + ")"
      : "Kezdődő szavak";
    results.append(heading);
    for (const row of d.rows) {
      const b = document.createElement("button");
      b.textContent = row.map(v => "\u2068" + v + "\u2069").join("  ·  ");
      b.onclick = () => {
        choose(row);
        results.replaceChildren();
      };
      results.append(b);
    }
  }
};
function step(delta) {
  const pos = ids.indexOf(state.id);
  query(0, ids[(pos + delta + ids.length) % ids.length]);
}
$("#prev").onclick = () => step(-1);
$("#next").onclick = () => step(1);
function randomIndex(n) {
  if (!globalThis.crypto?.getRandomValues) return Math.floor(Math.random() * n);
  const a = new Uint32Array(1),
    limit = 2 ** 32 - (2 ** 32 % n);
  do {
    crypto.getRandomValues(a);
  } while (a[0] >= limit);
  return a[0] % n;
}
const randomButton = $("#random");
const intervalInput = $("#randomSettings input");
const intervalOutput = $("#randomSettings output");
let randomTimer = null;
let randomSeq = 0;
let previousPair;

function pickRandom() {
  state.random++;
  save();
  previousPair = current;
  query(0, ids[randomIndex(ids.length)]);
  randomSeq = seq;
}

function scheduleRandom() {
  clearInterval(randomTimer);
  randomTimer = setInterval(pickRandom, state.randomSeconds * 1000);
}

randomButton.onclick = () => {
  if (randomTimer !== null) {
    clearInterval(randomTimer);
    randomTimer = null;
    // Ignore a pending random result if Stop arrived before the worker replied.
    if (seq === randomSeq && !current) {
      seq++;
      if (previousPair) {
        current = previousPair;
        $("#copyAll").disabled = false;
      }
    }
    randomButton.textContent = "Start";
    return;
  }
  pickRandom();
  scheduleRandom();
  randomButton.textContent = "Stop";
};

stateReady.then(() => {
  intervalInput.value = state.randomSeconds;
  intervalOutput.value = intervalInput.value;
  intervalInput.disabled = false;
});
intervalInput.oninput = () => {
  state.randomSeconds = intervalInput.valueAsNumber;
  intervalOutput.value = intervalInput.value;
  if (randomTimer !== null) scheduleRandom();
  save();
};
$("#copyAll").onclick = () => current && copy(current.join(" · "));
const rate = $("#speed input");
rate.disabled = true;
stateReady.then(() => {
  rate.value = state.rate;
  tempo();
  rate.disabled = false;
});
function tempo() {
  $("#speed output").value = fmt(state.rate) + "×";
}
rate.oninput = () => {
  state.rate = Number(rate.value);
  tempo();
  save();
};
async function stats() {
  await stateReady;
  const data = await fetch("stats.json").then((r) => r.json());
  const dl = $("dl");
  dl.replaceChildren();
  for (const [k, v] of [
    ["Keresések", state.search],
    ["Véletlen választások", state.random],
    ...data,
  ]) {
    const dt = document.createElement("dt"),
      dd = document.createElement("dd");
    dt.textContent = k;
    dd.textContent = fmt(v);
    dl.append(dt, dd);
  }
}
$("#reset").onclick = async () => {
  await stateReady;
  if (confirm("Nullázod a keresések és a véletlen választások számlálóját?")) {
    state.search = state.random = 0;
    save();
    stats();
  }
};
document
  .querySelectorAll("dialog")
  .forEach((d) =>
    d.insertAdjacentHTML(
      "beforeend",
      '<form method="dialog"><button>Bezárás</button></form>',
    ),
  );
document.querySelectorAll("[data-page]").forEach(
  (b) =>
    (b.onclick = () => {
      $("#settings").hidePopover();
      if (b.dataset.page === "stats")
        stats().catch(() => {
          $("dl").textContent = "Nem tölthető be.";
        });
      $("#" + b.dataset.page).showModal();
    }),
);
$("#share").onclick = async () => {
  await stateReady;
  $("#settings").hidePopover();
  const url = location.href.split("#")[0] + "#" + state.id;
  try {
    if (navigator.share) await navigator.share({ title: document.title, url });
    else await copy(url);
  } catch (e) {
    if (e.name !== "AbortError") await copy(url);
  }
};
if (location.hash)
  history.replaceState(null, "", location.pathname + location.search);

$("#retry").onclick = () => location.reload();
async function offline(stored) {
  try {
    if (!stored) throw Error();
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => setTimeout(reject, 30000)),
    ]);
    $("#offline").textContent = "Offline szótár mentve";
  } catch {
    $("#offline").textContent = "Az offline mentés nem sikerült.";
    $("#retry").hidden = false;
  }
}
