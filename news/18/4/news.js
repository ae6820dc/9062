'use strict';

const storageKey = '0C8F6B2D91E745A3';
const dictionarySize = 292698;
const batchSize = 12;
const categories = ['Ciência', 'Espaço', 'Cultura', 'Tempo', 'Mundo', 'Urgente'];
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
const batchCountKey = 'B1E5A903D8C72F64';
const pick = items => items[Math.floor(Math.random() * items.length)];

let words = [];
let stories = [];
let batchesGenerated = 0n;
try {
  const savedCount = localStorage.getItem(batchCountKey);
  if (savedCount && /^\d+$/.test(savedCount)) batchesGenerated = BigInt(savedCount);
} catch {}
const readingState = setupNewsReadingState({
  storageKey: '6A0D9F3C72B1E845', dialog: detail, search, getStories: () => stories, openStory
});

const speakerStories = new WeakMap();
const synthesizer = window.speechSynthesis;
let playback = null;

function updateSpeaker(button) {
  const active = playback?.story === speakerStories.get(button);
  const action = active ? 'Parar leitura' : 'Ouvir notícia';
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
  const voice = voices.find(v => /^pt[-_]BR$/i.test(v.lang))
    || voices.find(v => /^pt(?:[-_]|$)/i.test(v.lang));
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
    speech.lang = voice?.lang || 'pt-BR';
    if (voice) speech.voice = voice;
    speech.onend = next;
    speech.onerror = () => {
      if (playback !== session) return;
      stopReading();
      alert('Não foi possível ler a notícia em voz alta. Confira as configurações de voz em português no seu dispositivo.');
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

const databaseKey='C7E5E2D7804A9132';
let dbPromise;
function openNewsDB(){
 return dbPromise??=new Promise((resolve,reject)=>{
 const req=indexedDB.open(databaseKey,1);
 req.onupgradeneeded=()=>req.result.createObjectStore('657F58C1ACDA7C16');
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
async function readBatch(){
 const db=await openNewsDB();
 return new Promise((resolve,reject)=>{
 const req=db.transaction('657F58C1ACDA7C16').objectStore('657F58C1ACDA7C16').get(storageKey);
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
async function save(){
 const db=await openNewsDB();
 return new Promise((resolve,reject)=>{
 const tx=db.transaction('657F58C1ACDA7C16','readwrite');
 tx.objectStore('657F58C1ACDA7C16').put(stories,storageKey);
 tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 });
}
function storageError(err){console.error(err);const el=document.querySelector('#storage-status');el.textContent='Não foi possível salvar ou restaurar as notícias. Não feche esta página!';el.hidden=false;}
function randomText(length, addPunctuation=false){
 const selected=Array.from({length},()=>pick(words));
 selected[0]=selected[0][0].toLocaleUpperCase('pt-BR')+selected[0].slice(1);
 let comma=-1,quote=-1;
 if(addPunctuation&&length>=7){const position=1+Math.floor(Math.random()*(length-3));if(Math.random()<0.5)comma=position;if(Math.random()<0.16)quote=position+1;}
 const tokens=selected.flatMap((w,i)=>[...(i?[' ']:[]),...(i===quote?['“']:[]),w,...(i===quote?['”']:[]),...(i===comma?[',']:[])]);
 tokens.push(pick(endings));return tokens;
}
function generateStory(){
 const bodyTokens=Array.from({length:374},(_,i)=>[...(i?[' ']:[]),...randomText(5+Math.floor(Math.random()*14),true)]).flat();
 const titleTokens=randomText(68+Math.floor(Math.random()*103));
 return {title:titleTokens.join(''),body:bodyTokens.join(''),titleLengths:titleTokens.map(w=>w.length).join(','),bodyLengths:bodyTokens.map(w=>w.length).join(','),category:pick(categories),symbol:pick(symbols)};
}

async function generateBatch() {
  stopReading();
  stories = Array.from({ length: batchSize }, generateStory);
  await save();
  saveVisualProgress();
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
  const text = '🤣 Sátira fictícia\n\n' + story.title + '\n\n' + story.body + '\n\n' + location.href;
  try {
    if (navigator.share) {
      await navigator.share({ title: story.title, text });
      return;
    }
    await navigator.clipboard.writeText(text);
    alert('Notícia copiada.');
  } catch (error) {
    if (error.name !== 'AbortError') prompt('Copie o texto', text);
  }
}

function normalizeSearch(text) {
  return text.normalize('NFC').toLocaleLowerCase('pt-BR');
}

const visualSpeedKey='E91B7D40C3A685F2';
let visualSpeed=240;
try{const n=Number(localStorage.getItem(visualSpeedKey));if(n>=60&&n<=1200)visualSpeed=Math.round(n/10)*10;}catch{}
const settingsDialog=document.querySelector('#settings-dialog'),speedInput=document.querySelector('#visual-speed'),speedOutput=document.querySelector('#visual-speed-value');
function setVisualSpeed(n){visualSpeed=n;speedInput.value=n;speedOutput.textContent=n+' palavras/min · '+Math.round(60000/n)+' ms/palavra';try{localStorage.setItem(visualSpeedKey,String(n))}catch{}}
setVisualSpeed(visualSpeed);
speedInput.oninput=()=>setVisualSpeed(Number(speedInput.value));
document.querySelector('#speed-reset').onclick=()=>setVisualSpeed(240);
function showConfiguraçõesPage(page='menu'){
 document.querySelector('#settings-menu').hidden=page!=='menu';
 document.querySelector('#settings-speed-page').hidden=page!=='speed';
 document.querySelector('#settings-about-page').hidden=page!=='about';
 document.querySelector('#settings-heading').textContent=page==='speed'?'Leitura visual':page==='about'?'Sobre':'Configurações';
}
document.querySelector('#settings-about-open').onclick=()=>showConfiguraçõesPage('about');
document.querySelector('#about-back').onclick=()=>showConfiguraçõesPage();
document.querySelector('#settings-speed-open').onclick=()=>showConfiguraçõesPage('speed');
document.querySelector('#settings-back').onclick=()=>showConfiguraçõesPage();
document.querySelector('#settings-open').onclick=()=>{showConfiguraçõesPage();settingsDialog.showModal();};
document.querySelector('#settings-close').onclick=()=>settingsDialog.close();
const visualProgressKey='B62E8F04D19C735A';
let visualProgress={};
function batchSignature(){return stories.map(s=>s.title).join('\u0000');}
async function restoreVisualProgress(){
 const db=await openNewsDB();
 const saved=await new Promise((resolve,reject)=>{
 const req=db.transaction('657F58C1ACDA7C16').objectStore('657F58C1ACDA7C16').get(visualProgressKey);
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
 if(saved?.signature===batchSignature())visualProgress=saved.positions||{};
 else {try{const old=JSON.parse(localStorage.getItem(visualProgressKey));for(const [slot,entry] of Object.entries(old||{}))if(stories[slot]?.title===entry.title&&Number.isSafeInteger(entry.index))visualProgress[slot]=entry.index;}catch{}}
}
function saveVisualProgress(){
 const snapshot={signature:batchSignature(),positions:{...visualProgress}};
 openNewsDB().then(db=>new Promise((resolve,reject)=>{
 const tx=db.transaction('657F58C1ACDA7C16','readwrite');
 tx.objectStore('657F58C1ACDA7C16').put(snapshot,visualProgressKey);
 tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
 })).catch(storageError);
}
function visualPosition(story){const index=visualProgress[stories.indexOf(story)];return Number.isSafeInteger(index)&&index>=0?index:0;}
function rememberVisual(story,index){const slot=stories.indexOf(story);if(slot<0)return;visualProgress[slot]=index;saveVisualProgress();}
function clearVisual(story){delete visualProgress[stories.indexOf(story)];saveVisualProgress();}
let visualSession=null;
let lastVisualButton=null;
const floatingReader=document.createElement('button');
floatingReader.type='button';floatingReader.className='floating-reader';floatingReader.hidden=true;
const dialogReader=floatingReader.cloneNode();
document.body.append(floatingReader);dialog.append(dialogReader);
function visibleReader(){
 const buttons=[...(dialog.open?dialog:grid).querySelectorAll('.visual-reader')];
 if(visualSession?.button?.isConnected&&buttons.includes(visualSession.button))return visualSession.button;
 if(dialog.open)return buttons[0];
 const y=window.innerHeight/2;
 return buttons.find(b=>{const r=b.closest('.article').getBoundingClientRect();return r.top<=y&&r.bottom>=y;})|| (buttons.includes(lastVisualButton)?lastVisualButton:buttons.find(b=>{const r=b.closest('.article').getBoundingClientRect();return r.bottom>0&&r.top<window.innerHeight;}));
}
function refreshFloating(){
 const b=visibleReader(),active=!!visualSession&&visualSession.button===b;
 for(const f of [floatingReader,dialogReader]){
 f.hidden=!b||(f===dialogReader)!==dialog.open;
 f.textContent=active?'⏸':'▶';f.title=active?'Pausar leitura':'Continuar leitura';f.setAttribute('aria-label',f.title);f.setAttribute('aria-pressed',String(active));
 }
}
for(const f of [floatingReader,dialogReader])f.onclick=()=>{const b=visibleReader();if(b)b.click();refreshFloating();};
window.addEventListener('scroll',refreshFloating,{passive:true});
window.addEventListener('resize',refreshFloating);
window.addEventListener('pageshow',refreshFloating);
document.addEventListener('visibilitychange',refreshFloating);
dialog.addEventListener('close',refreshFloating);
new MutationObserver(refreshFloating).observe(grid,{childList:true});
new MutationObserver(refreshFloating).observe(dialog,{attributes:true,attributeFilter:['open']});


function stopVisual(){
 const s=visualSession;if(!s)return;visualSession=null;clearTimeout(s.timer);
 for(const [el,original] of s.originals)el.textContent=original;
 s.button.textContent='👁️';s.button.setAttribute('aria-pressed','false');refreshFloating();
}
function visualButton(h,p,story){
 const b=document.createElement('button');b.type='button';b.className='visual-reader';b.textContent='👁️';b.title='Leitura visual';b.setAttribute('aria-label','Leitura visual');b.setAttribute('aria-pressed','false');
 b.onclick=()=>{
 const same=visualSession?.button===b;stopVisual();if(same)return;lastVisualButton=b;
 const originals=[h,p].map(el=>[el,el.textContent]);const words=[];
 for(const [el,original] of originals){
 const frag=document.createDocumentFragment();
 const encoded=el===h?story.titleLengths:story.bodyLengths;
 let offset=0;const lengths=typeof encoded==='string'?encoded.split(',').map(Number):[];
 const exact=lengths.length&&lengths.every(n=>Number.isInteger(n)&&n>0)&&lengths.reduce((a,b)=>a+b,0)===original.length;
 const tokens=exact?lengths.map(n=>{const token=original.slice(offset,offset+n);offset+=n;return token;}):original.split(/(\s+|[.!?,;:]+)/u);
 for(const token of tokens){
 
 if(!token)continue;
 if(!/\p{L}/u.test(token)){frag.append(document.createTextNode(token));continue;}
 const span=document.createElement('span');span.textContent=token;frag.append(span);words.push(span);
 }el.replaceChildren(frag);
 }
 const s={button:b,originals,timer:null};visualSession=s;refreshFloating();b.textContent='⏹️';b.setAttribute('aria-pressed','true');let i=Math.min(visualPosition(story),Math.max(0,words.length-1)),previous;
 function step(){if(visualSession!==s)return;if(!b.isConnected){stopVisual();return;}if(i>=words.length){clearVisual(story);stopVisual();return;}
 previous?.classList.remove('visual-word-active');const w=words[i];rememberVisual(story,i);i++;w.classList.add('visual-word-active');previous=w;
 const r=w.getBoundingClientRect(),d=detail.open?detail.getBoundingClientRect():{top:0,bottom:window.innerHeight};
 if(!s.started||r.top<d.top+20||r.bottom>d.bottom-35)w.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
 s.started=true;s.timer=setTimeout(step,60000/visualSpeed);
 }step();
 };return b;
}
detail.addEventListener('close',stopVisual);
window.addEventListener('pagehide',stopVisual);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopVisual()});

function openStory(index) {
  stopVisual();
  const story = stories[index];
  document.querySelector('#detail-title').textContent = story.title;
  document.querySelector('#detail-body').textContent = story.body;
  detail.querySelector('.story-speaker')?.remove();
  detail.querySelector('.visual-reader')?.remove();
  document.querySelector('#detail-body').before(speakerButton(story),visualButton(document.querySelector('#detail-title'),document.querySelector('#detail-body'),story));
  detail.showModal();
  readingState.opened(index);
}

function render() {
  stopVisual();
  const query = normalizeSearch(search.value.trim());
  grid.replaceChildren();
  for (const [index, story] of stories.entries()) {
    const text = normalizeSearch([story.title, story.body, story.category].join(' '));
    if (!text.includes(query)) continue;

    const art = element('div', story.symbol, 'art');
    art.setAttribute('aria-hidden', 'true');
    const read = element('button', 'Ler');
    read.onclick = () => openStory(index);
    const share = element('button', 'Compartilhar');
    share.onclick = () => shareStory(story);
    const actions = element('div', '', 'actions');
    const h=element('h2',story.title),p=element('p',story.body);
    actions.append(speakerButton(story),visualButton(h,p,story),read,share);
    const content = element('div', '', 'content');
    content.append(
      element('div', story.category + ' · Sátira', 'tag'),
      actions,
      h,p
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
      const response = await fetch('./portuguese-br-dictionary-' + suffix + '.txt');
      if (!response.ok) throw new Error('Dictionary HTTP ' + response.status);
      return response.text();
    }));
    const entries = files.flatMap(file => file.trim().split(/\r?\n/));
    const unique = new Set(entries);
    if (unique.size !== dictionarySize || entries.length !== dictionarySize ||
        !entries.every(word => /^[a-záàâãéêíóôõúüç]+(?:-[a-záàâãéêíóôõúüç]+)*$/u.test(word))) {
      throw new Error('Dicionário de português brasileiro inválido');
    }
    words = entries;
    status.textContent = '';
    status.hidden = true;
    if (!stories.length) await generateBatch();
    newButton.disabled = false;
  } catch (error) {
    status.textContent = 'Não foi possível carregar o dicionário. Atualize a página.';
    console.error(error);
  }
}

newButton.onclick = async () => {
  newButton.disabled = true;
  try {
    stopVisual();
    visualProgress={};
    await generateBatch();
    batchesGenerated += 1n;
    try { localStorage.setItem(batchCountKey, batchesGenerated.toString()); } catch {}
    showBatchCount();
  } catch(error) { storageError(error); }
  finally { newButton.disabled = false; }
};
search.oninput = render;
newButton.disabled = true;
(async()=>{
 try {
   const stored=await readBatch();
   stories=Array.isArray(stored)&&stored.length?stored:restoreStories();
   if(stories.length){
     await save();
     await restoreVisualProgress();
     render();
     readingState.restore();
   }
   await loadDictionary();
 } catch(error){storageError(error);}
})();
