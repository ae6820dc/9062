'use strict';

const storageKey = '8C3D7F29B1E604A5';
const dictionarySize = 100000;
const batchSize = 12;
const categories = ['विज्ञान', 'अन्तरिक्ष', 'संस्कृति', 'मौसम', 'विश्व', 'ताजा खबर'];
const symbols = ['☀️', '🌙', '🪐', '🚀', '🐔', '🌍', '👽', '🚌', '🥔', '🐧', '⏰', '☁️'];
const endings = ['।', '!', '?'];
const grid = document.querySelector('#grid');
const detail = document.querySelector('#detail');
const search = document.querySelector('#search');
const status = document.querySelector('#status');
const newButton = document.querySelector('#new');
const batchCounter = document.querySelector('#batch-count');
const batchDigits = batchCounter.firstElementChild;
const cycleFields = document.querySelectorAll('.cycle-counter output span');
const cycleLimits = [536870911n, 16777215n, 524287n, 16383n, 511n];
const batchCountKey = 'E62A9B07C4F158D3';
const pick = items => items[Math.floor(Math.random() * items.length)];

let words = [];
let stories = [];
let batchesGenerated = 0n;
try {
  const savedCount = localStorage.getItem(batchCountKey);
  if (savedCount && /^\d+$/.test(savedCount)) batchesGenerated = BigInt(savedCount);
} catch {}
const readingState = setupNewsReadingState({
  storageKey: '4F90B6D2A8C371E5', dialog: detail, search, getStories: () => stories, openStory
});

const speakerStories = new WeakMap();
const synthesizer = window.speechSynthesis;
let playback = null;

function updateSpeaker(button) {
  const active = playback?.story === speakerStories.get(button);
  const action = active ? 'वाचन रोक्नुहोस्' : 'समाचार सुन्नुहोस्';
  button.textContent = active ? '⏹️' : '🔊';
  button.title = action;
  button.setAttribute('aria-label', action + ': ' + speakerStories.get(button).title);
}
function refreshSpeakers() {
  document.querySelectorAll('.story-speaker').forEach(updateSpeaker);
}
function stopReading() {
  if (!playback) return;
  playback = null;
  synthesizer.cancel();
  refreshSpeakers();
}
function toggleReading(story) {
  const wasPlaying = playback?.story === story;
  stopReading();
  if (wasPlaying) return;
  const session = { story, utterance: null };
  playback = session;
  refreshSpeakers();
  const voices = synthesizer.getVoices();
  const voice = voices.find(v => /^ne[-_]NP$/i.test(v.lang))
    || voices.find(v => /^ne(?:[-_]|$)/i.test(v.lang));
  const parts = [story.title, ...(story.body.match(/[^।॥.!?]+[।॥.!?]*\s*/g) || [])];
  let index = 0;
  function next() {
    if (playback !== session) return;
    if (index === parts.length) {
      playback = null;
      refreshSpeakers();
      return;
    }
    const speech = new SpeechSynthesisUtterance(parts[index++].trim());
    session.utterance = speech;
    speech.lang = voice?.lang || 'ne-NP';
    if (voice) speech.voice = voice;
    speech.onend = next;
    speech.onerror = () => {
      if (playback !== session) return;
      stopReading();
      alert('समाचार पढेर सुनाउन सकिएन। आफ्नो उपकरणमा नेपाली आवाजको सेटिङ जाँच गर्नुहोस्।');
    };
    synthesizer.speak(speech);
  }
  next();
}
function speakerButton(story) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'story-speaker';
  speakerStories.set(button, story);
  updateSpeaker(button);
  button.hidden = !synthesizer || !window.SpeechSynthesisUtterance;
  button.onclick = () => toggleReading(story);
  return button;
}
window.addEventListener('pagehide', stopReading);

function restoreStories() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved) && saved.length && saved.length <= 24 &&
        saved.every(story => story && typeof story.title === 'string' &&
          typeof story.body === 'string' && categories.includes(story.category) && symbols.includes(story.symbol))) {
      return saved.map(story => ({ ...story, body: story.body.replace(/\r?\n(?:\r?\n)+/g, ' ') }));
    }
  } catch {}
  return [];
}

function saveStories() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(stories));
  } catch {}
}

function randomText(length, addPunctuation = false) {
  const selected = Array.from({ length }, () => pick(words));
  if (addPunctuation && length >= 7) {
    const position = 1 + Math.floor(Math.random() * (length - 3));
    if (Math.random() < 0.5) selected[position] += ',';
    if (Math.random() < 0.16) selected[position + 1] = '“' + selected[position + 1] + '”';
  }
  return selected.join(' ') + pick(endings);
}

function generateStory() {
  const sentences = Array.from({ length: 374 }, () => {
    const length = 5 + Math.floor(Math.random() * 14);
    return randomText(length, true);
  });
  return {
    title: randomText(68 + Math.floor(Math.random() * 103)),
    body: sentences.join(' '),
    category: pick(categories),
    symbol: pick(symbols)
  };
}

function generateBatch() {
  stopReading();
  stories = Array.from({ length: batchSize }, generateStory);
  saveStories();
  render();
}

function showLastDigits() {
  batchCounter.scrollLeft = batchCounter.scrollWidth;
}
function showBatchCount() {
  batchDigits.textContent = batchesGenerated.toString();
  showLastDigits();

  let position = batchesGenerated;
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
  const text = '🤣 काल्पनिक व्यङ्ग्य\n\n' + story.title + '\n\n' + story.body + '\n\n' + location.href;
  try {
    if (navigator.share) {
      await navigator.share({ title: story.title, text });
      return;
    }
    await navigator.clipboard.writeText(text);
    alert('समाचार प्रतिलिपि गरियो।');
  } catch (error) {
    if (error.name !== 'AbortError') prompt('यो पाठ प्रतिलिपि गर्नुहोस्', text);
  }
}

function normalizeSearch(text) {
  return text.normalize('NFC');
}

function openStory(index) {
  const story = stories[index];
  document.querySelector('#detail-title').textContent = story.title;
  document.querySelector('#detail-body').textContent = story.body;
  detail.querySelector('.story-speaker')?.remove();
  document.querySelector('#detail-body').before(speakerButton(story));
  detail.showModal();
  readingState.opened(index);
}

function render() {
  const query = normalizeSearch(search.value.trim());
  grid.replaceChildren();
  for (const [index, story] of stories.entries()) {
    const text = normalizeSearch([story.title, story.body, story.category].join(' '));
    if (!text.includes(query)) continue;

    const art = element('div', story.symbol, 'art');
    art.setAttribute('aria-hidden', 'true');
    const read = element('button', 'पढ्नुहोस्');
    read.onclick = () => openStory(index);
    const share = element('button', 'सेयर गर्नुहोस्');
    share.onclick = () => shareStory(story);
    const actions = element('div', '', 'actions');
    actions.append(speakerButton(story), read, share);
    const content = element('div', '', 'content');
    content.append(
      element('div', story.category + ' · व्यङ्ग्य', 'tag'),
      actions,
      element('h2', story.title),
      element('p', story.body)
    );
    const article = document.createElement('article');
    article.append(art, content);
    grid.append(article);
  }
}

async function loadDictionary() {
  status.hidden = false;
  try {
    const files = await Promise.all(Array.from({ length: 8 }, async (_, index) => {
      const suffix = String(index + 1).padStart(2, '0');
      const response = await fetch('./nepali-dictionary-' + suffix + '.txt');
      if (!response.ok) throw new Error('Dictionary HTTP ' + response.status);
      return response.text();
    }));
    const entries = files.flatMap(file => file.trim().split(/\r?\n/));
    const devanagariWord = /^(?=\p{L})(?:(?=[\p{L}\p{M}])\p{Script_Extensions=Devanagari}|[\u200c\u200d])+$/u;
    const unique = new Set(entries);
    if (unique.size !== dictionarySize || entries.length !== dictionarySize ||
        !entries.every(word => word.split('-').every(part => devanagariWord.test(part)))) {
      throw new Error('नेपाली शब्दकोश अमान्य छ');
    }
    words = entries;
    status.textContent = '';
    status.hidden = true;
    newButton.disabled = false;
    if (!stories.length) generateBatch();
  } catch (error) {
    status.textContent = 'शब्दकोश लोड गर्न सकिएन। पृष्ठ फेरि खोल्नुहोस्।';
    console.error(error);
  }
}

newButton.onclick = () => {
  generateBatch();
  batchesGenerated += 1n;
  try {
    localStorage.setItem(batchCountKey, batchesGenerated.toString());
  } catch {}
  showBatchCount();
};
search.oninput = render;
stories = restoreStories();
render();
readingState.restore();
loadDictionary();
