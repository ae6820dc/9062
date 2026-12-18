'use strict';

const installButton = document.querySelector('#install');
const standalone = window.matchMedia('(display-mode: standalone)');
const isAppleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installPrompt;

function updateInstallButton() {
  const installed = standalone.matches || navigator.standalone === true;
  installButton.hidden = installed || (!installPrompt && !(isAppleMobile && installButton.dataset.iosHelp));
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  updateInstallButton();
});

window.addEventListener('appinstalled', () => {
  installPrompt = undefined;
  installButton.hidden = true;
});

standalone.addEventListener('change', updateInstallButton);

installButton.addEventListener('click', async () => {
  if (!installPrompt) {
    if (isAppleMobile) window.alert(installButton.dataset.iosHelp);
    return;
  }

  const prompt = installPrompt;
  installPrompt = undefined;
  installButton.disabled = true;
  try {
    await prompt.prompt();
    await prompt.userChoice;
  } finally {
    installButton.disabled = false;
    updateInstallButton();
  }
});

updateInstallButton();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.warn('News service worker registration failed', error);
  });
}

 
// Compare the loaded HTML build with the network copy, bypassing the worker.
const loadedBuild = document.querySelector('meta[name="news-build"]').content;
const buildStatus = document.querySelector('#news-build-status');
const buildReload = document.querySelector('#news-build-reload');
const buildCheck = document.querySelector('#news-build-check');
const buildKey = 'f7a20d8c419e635b';
try {
  const previous = localStorage.getItem(buildKey);
  if (previous && previous !== loadedBuild) {
    const notice = document.createElement('div');
    notice.setAttribute('role', 'status');
    notice.textContent = 'Az alkalmazás sikeresen frissült. Build: ' + loadedBuild;
    notice.style.cssText = 'position:fixed;bottom:16px;left:16px;right:16px;z-index:9999;background:#183c32;color:white;padding:12px;border-radius:8px';
    document.body.append(notice);
    setTimeout(() => notice.remove(), 8000);
  }
  localStorage.setItem(buildKey, loadedBuild);
} catch {}
let checkingBuild = false;
async function checkNewsBuild() {
  if (checkingBuild) return;
  checkingBuild = true;
  buildCheck.disabled = true;
  buildReload.hidden = true;
  buildStatus.textContent = 'Frissítés ellenőrzése…';
  try {
    const url = new URL('./index.html', location.href);
    url.searchParams.set('build-check', Date.now());
    const response = await fetch(url, {cache:'no-store'});
    if (!response.ok) throw Error('HTTP ' + response.status);
    const html = new DOMParser().parseFromString(await response.text(), 'text/html');
    const remote = html.querySelector('meta[name="news-build"]')?.content;
    if (!remote || !/^[a-f0-9]{16,}$/i.test(remote)) throw Error('Missing build');
    if (remote === loadedBuild) {
      buildStatus.textContent = 'A legfrissebb kiadás fut.';
    } else {
      buildStatus.textContent = 'Új kiadás érhető el: ' + remote;
      buildReload.hidden = false;
      const registration = await navigator.serviceWorker?.getRegistration();
      await registration?.update();
    }
  } catch {
    buildStatus.textContent = 'A frissítés nem ellenőrizhető. A betöltött Build ID változatlan.';
  } finally {
    checkingBuild = false;
    buildCheck.disabled = false;
  }
}
buildCheck.onclick = checkNewsBuild;
buildReload.onclick = async () => {
  if (typeof encoding !== 'undefined' && encoding) {
    alert('Az MP3-generálás még folyamatban van.');
    return;
  }
  if (typeof download !== 'undefined' && download && !confirm('A frissítés előtt mentsd le az elkészült MP3-at. Folytatod?')) return;
  const registration = await navigator.serviceWorker?.getRegistration();
  if (registration?.installing || registration?.waiting) {
    buildStatus.textContent = 'A frissítés telepítése folyamatban van. Próbáld újra később.';
    return;
  }
  location.reload();
};
checkNewsBuild();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) checkNewsBuild();
});
