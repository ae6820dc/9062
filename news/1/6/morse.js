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

function morseButton(story) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "morse-reader";
  button.title = newsConfig.ui.downloadMorse;
  buttonStories.set(button, story);
  button.onclick = () => {
    if (encoding) return;
    let worker;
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
      worker.onmessage = ({ data }) => {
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
          const name = Array.from(
            story.title
              .replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, "_")
              .trim(),
          )
            .slice(0, 60)
            .join("")
            .replace(/[. ]+$/, "")
            .replace(/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i, "_$&");
          const url = URL.createObjectURL(data);
          if (download) URL.revokeObjectURL(download.url);
          download = { story, url, name: (name || "Morse") + ".mp3" };
          finish();
        } catch (error) {
          finish(error);
        }
      };
      worker.postMessage({ story, settings: { ...morseSettings } });
    } catch (error) {
      finish(error);
    }
  };
  return button;
}
