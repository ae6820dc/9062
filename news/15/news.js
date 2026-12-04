'use strict';

const storageKey = '906200000000000F';
const dictionarySize = 71810;
const batchSize = 12;
const categories = ['Khoa học', 'Vũ trụ', 'Văn hóa', 'Thời tiết', 'Tin thế giới', 'Tin nóng'];
const symbols = ['☀️', '🌙', '🪐', '🚀', '🐔', '🌍', '👽', '🚌', '🥔', '🐧', '⏰', '☁️'];
const endings = ['.', '!', '?'];
const grid = document.querySelector('#grid');
const detail = document.querySelector('#detail');
const search = document.querySelector('#search');
const status = document.querySelector('#status');
const newButton = document.querySelector('#new');
const batchCounter = document.querySelector('#batch-count');
const batchDigits = batchCounter.firstElementChild;
const cycleFields = document.querySelectorAll('.cycle-counter output span');
const cycleLimits = [536870911n, 16777215n, 524287n, 16383n, 511n];
const batchCountKey = storageKey + ':batch-count';
const pick = items => items[Math.floor(Math.random() * items.length)];

let words = [];
let stories = [];
let batchesGenerated = 0n;
try {
  const savedCount = localStorage.getItem(batchCountKey);
  if (savedCount && /^\d+$/.test(savedCount)) batchesGenerated = BigInt(savedCount);
} catch {}
const readingState = setupNewsReadingState({
  key: storageKey, dialog: detail, search, getStories: () => stories, openStory
});

const speakerStories = new WeakMap();
const synthesizer = window.speechSynthesis;
let playback = null;

function updateSpeaker(button) {
  const active = playback?.story === speakerStories.get(button);
  const action = active ? 'Dừng đọc' : 'Nghe tin';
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
  const voice = voices.find(v => /^vi[-_]VN$/i.test(v.lang))
    || voices.find(v => /^vi(?:[-_]|$)/i.test(v.lang));
  const parts = [story.title, ...(story.body.match(/[^.!?]+[.!?]*\s*/g) || [])];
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
    speech.lang = voice?.lang || 'vi-VN';
    if (voice) speech.voice = voice;
    speech.onend = next;
    speech.onerror = () => {
      if (playback !== session) return;
      stopReading();
      alert('Không thể đọc tin. Hãy kiểm tra cài đặt giọng đọc tiếng Việt trên thiết bị.');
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

function randomText(min, range) {
  const length = min + Math.floor(Math.random() * range);
  return Array.from({ length }, () => pick(words)).join(' ') + pick(endings);
}

function generateStory() {
  const sentences = Array.from({ length: 22 }, () => randomText(5, 14));
  return {
    title: randomText(4, 7),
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
  const text = '🤣 Tin châm biếm hư cấu\n\n' + story.title + '\n\n' + story.body + '\n\n' + location.href;
  try {
    if (navigator.share) {
      await navigator.share({ title: story.title, text });
      return;
    }
    await navigator.clipboard.writeText(text);
    alert('Đã sao chép tin.');
  } catch (error) {
    if (error.name !== 'AbortError') prompt('Sao chép nội dung tin', text);
  }
}

function normalizeSearch(text) {
  return text.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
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
    const read = element('button', 'Đọc tin');
    read.onclick = () => openStory(index);
    const share = element('button', 'Chia sẻ');
    share.onclick = () => shareStory(story);
    const actions = element('div', '', 'actions');
    actions.append(speakerButton(story), read, share);
    const content = element('div', '', 'content');
    content.append(
      element('div', story.category + ' · Châm biếm', 'tag'),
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
  try {
    const files = await Promise.all(Array.from({ length: 5 }, async (_, index) => {
      const suffix = String(index + 1).padStart(2, '0');
      const response = await fetch('./vietnamese-dictionary-' + suffix + '.txt');
      if (!response.ok) throw new Error('Dictionary HTTP ' + response.status);
      return response.text();
    }));
    const entries = files.flatMap(file => file.trim().split(/\r?\n/));
    const unique = new Set(entries);
    if (unique.size !== dictionarySize || entries.length !== dictionarySize ||
        !entries.every(word => /^\p{Script=Latin}+(?:[ -]\p{Script=Latin}+)*$/u.test(word))) {
      throw new Error('Invalid Vietnamese dictionary');
    }
    words = entries;
    status.textContent = 'Danh sách từ: ' + words.length.toLocaleString('vi-VN') + ' từ và cụm từ';
    newButton.disabled = false;
    if (!stories.length) generateBatch();
  } catch (error) {
    status.textContent = 'Không tải được danh sách từ. Hãy tải lại trang.';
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
