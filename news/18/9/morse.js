"use strict";

const morseDefaults = { speed: 20, hz: 600, volume: 50 };
const morseSettings = { ...morseDefaults };
function setupMorse() {
  const { ui, keys } = newsConfig;
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(keys.morseSettingsKey));
  } catch {}
  const panel = document.querySelector("#settings-morse-page");
  const controls = [];
  function save() {
    try {
      localStorage.setItem(
        keys.morseSettingsKey,
        JSON.stringify(morseSettings),
      );
    } catch {
      alert(ui.storageError);
    }
  }
  for (const [key, min, max, unit] of [
    ["speed", 5, 60, "WPM"],
    ["hz", 300, 1200, "Hz"],
    ["volume", 0, 100, "%"],
  ]) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    const output = document.createElement("output");
    input.type = "range";
    input.min = min;
    input.max = max;
    function update(value) {
      input.value = value;
      output.value = input.value;
      morseSettings[key] = input.valueAsNumber;
    }
    update(Number.isFinite(saved?.[key]) ? saved[key] : morseDefaults[key]);
    input.oninput = () => {
      update(input.value);
      save();
    };
    controls.push(() => update(morseDefaults[key]));
    label.append(ui[key + "Morse"] + " (" + unit + ") ", output, input);
    panel.append(label);
  }
  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = ui.reset.replace("120", "20 WPM · 600 Hz · 50%");
  reset.onclick = () => {
    controls.forEach((resetControl) => resetControl());
    save();
  };
  panel.append(reset);
}
setupMorse();

// Grid and dialog can refer to the same story. Keep only the latest finished file.
let encoding, download;
const buttonStories = new WeakMap();
function updateMorseButton(button) {
  const story = buttonStories.get(button);
  button.disabled = !!encoding;
  button.textContent =
    encoding?.story === story
      ? "MP3 " + encoding.percent + "%"
      : download?.story === story
        ? "MP3 100%"
        : "MP3 ↓";
  const link = button.nextElementSibling;
  if (link?.classList.contains("morse-download")) link.remove();
  if (download?.story === story) {
    const a = document.createElement("a");
    a.className = "morse-download";
    a.href = download.url;
    a.download = download.name;
    a.textContent = newsConfig.ui.downloadMorse + " ↓";
    button.after(a);
  }
}
function refreshMorse() {
  document.querySelectorAll(".morse-reader").forEach(updateMorseButton);
}
function clearMorse() {
  encoding?.worker.terminate();
  encoding = null;
  if (download) URL.revokeObjectURL(download.url);
  download = null;
  refreshMorse();
}
window.addEventListener("pagehide", (event) => {
  if (!event.persisted) clearMorse();
});

// ID3v2.3: prepend metadata without copying or re-encoding the audio.
function id3Unicode(value) {
  const s = String(value).replace(/\0/g, "");
  const bytes = new Uint8Array(2 + s.length * 2);
  bytes.set([255, 254]);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < s.length; i++) view.setUint16(2 + i * 2, s.charCodeAt(i), true);
  return bytes;
}
function id3Frame(id, parts) {
  const body = new Blob(parts);
  const header = new Uint8Array(10);
  header.set(new TextEncoder().encode(id));
  new DataView(header.buffer).setUint32(4, body.size);
  return new Blob([header, body]);
}
async function morseCover() {
  const image = new Image();
  image.src = "./icon-512.png";
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  canvas.getContext("2d").drawImage(image, 0, 0, 512, 512);
  return new Promise(resolve => canvas.toBlob(resolve, "image/png"));
}
async function tagMorseMp3(audio, story, settings, startedAt) {
  const { programId, lang, ui } = newsConfig;
  const language = "por";
  const app = ui.appName.replace(/^🌪️\s*/u, "");
  const text = (id, value) => id3Frame(id, [new Uint8Array([1]), id3Unicode(value)]);
  const custom = (name, value) => id3Frame("TXXX", [
    new Uint8Array([1]), id3Unicode(name), new Uint8Array(2), id3Unicode(value)
  ]);
  const frames = [
    text("TIT2", story.title), text("TPE1", programId),
    text("TALB", app), text("TCON", "Morse Code"), text("TLAN", language),
    text("TYER", new Date(startedAt).getFullYear()),
    text("TDAT", String(new Date(startedAt).getDate()).padStart(2,"0") + String(new Date(startedAt).getMonth()+1).padStart(2,"0")),
    text("TIME", String(new Date(startedAt).getHours()).padStart(2,"0") + String(new Date(startedAt).getMinutes()).padStart(2,"0")),
    text("TENC", app + " 9.0 R9"), text("TSSE", "LAME MP3"),
    text("TIT3", "Morse Edition"), custom("Generated UTC", new Date(startedAt).toISOString()),
    custom("Unix timestamp ms", startedAt), custom("Build ID", document.querySelector('meta[name="news-build"]').content),
    id3Frame("WOAS", [new TextEncoder().encode("https://ae6820dc.github.io/9062/news/18/9/")]),
    custom("Version", "9.0 R9"),
    custom("Language", lang), custom("Language name", ui.language),
    id3Frame("COMM", [new Uint8Array([1]), new TextEncoder().encode(language),
      id3Unicode(""), new Uint8Array(2),
      id3Unicode(settings.speed + " WPM · " + settings.hz + " Hz · " + settings.volume + "%")])
  ];
  try {
    const cover = await morseCover();
    if (cover?.size) frames.push(id3Frame("APIC", [
      new Uint8Array([0]), new TextEncoder().encode("image/png"),
      new Uint8Array([0, 3, 0]), cover
    ]));
  } catch (error) {
    console.warn("MP3 cover unavailable", error);
  }
  const tag = new Blob(frames);
  const n = tag.size;
  if (n >= 0x10000000) throw Error("ID3 tag too large");
  const header = new Uint8Array([73, 68, 51, 3, 0, 0,
    (n >>> 21) & 127, (n >>> 14) & 127, (n >>> 7) & 127, n & 127]);
  return new Blob([header, tag, audio], { type: "audio/mpeg" });
}

function morseButton(story) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "morse-reader";
  button.title = newsConfig.ui.downloadMorse;
  buttonStories.set(button, story);
  button.onclick = () => {
    if (encoding) return;
    let worker;
    const settings = { ...morseSettings };
    const startedAt = Date.now();
    function finish(error) {
      worker?.terminate();
      encoding = null;
      refreshMorse();
      if (error) {
        console.error(error);
        alert(newsConfig.ui.errorMorse);
      }
    }
    try {
      worker = new Worker("./encoder.js");
      encoding = { story, worker, percent: 0 };
      refreshMorse();
      worker.onerror = worker.onmessageerror = finish;
      worker.onmessage = async ({ data }) => {
        if (worker !== encoding?.worker) return;
        if (typeof data === "number") {
          encoding.percent = data;
          for (const b of document.querySelectorAll(".morse-reader"))
            if (buttonStories.get(b) === story)
              b.textContent = "MP3 " + data + "%";
          return;
        }
        try {
          if (!(data instanceof Blob) || !data.size) throw Error("Empty MP3");
          const name = String(startedAt);
          const tagged = await tagMorseMp3(data, story, settings, startedAt);
          if (worker !== encoding?.worker) return;
          const url = URL.createObjectURL(tagged);
          if (download) URL.revokeObjectURL(download.url);
          download = { story, url, name: name + ".mp3" };
          finish();
        } catch (error) {
          finish(error);
        }
      };
      worker.postMessage({ story, settings });
    } catch (error) {
      finish(error);
    }
  };
  return button;
}
