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
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(error => {
    console.warn('News service worker registration failed', error);
  });
}


// Compare the loaded HTML build with the network copy, bypassing the worker.
const loadedBuild = document.querySelector('meta[name="news-build"]').content;
const buildStatus = document.querySelector('#news-build-status');
const buildReload = document.querySelector('#news-build-reload');
const buildCheck = document.querySelector('#news-build-check');
const buildKey = '42c0d4a3dfa7d5f1';
const messages = {
  "current": "A legfrissebb kiadás fut.",
  "available": "Új kiadás érhető el",
  "failed": "A frissítés nem ellenőrizhető.",
  "updated": "Az alkalmazás sikeresen frissült.",
  "busy": "Az MP3-generálás még folyamatban van.",
  "save": "Frissítés előtt mentsd le az MP3-at. Folytatod?"
};
try {
  const previous = localStorage.getItem(buildKey);
  if (previous && previous !== loadedBuild) {
    const notice = document.createElement('div');
    notice.setAttribute('role', 'status');
    notice.textContent = messages.updated + ' · ' + loadedBuild;
    notice.style.cssText = 'position:fixed;bottom:16px;left:16px;right:16px;z-index:9999;background:#183c32;color:white;padding:12px;border-radius:8px';
    document.body.append(notice);
    setTimeout(() => notice.remove(), 8000);
  }
  localStorage.setItem(buildKey, loadedBuild);
} catch {}
let checkingBuild = false;
let availableBuild;

async function checkNewsBuild() {
  if (checkingBuild || buildReload.disabled) return;
  checkingBuild = true;
  buildCheck.disabled = true;
  buildReload.hidden = true;
  buildStatus.textContent = buildCheck.textContent + '…';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const url = new URL('./index.html', location.href);
    url.searchParams.set('build-check', Date.now());
    const response = await fetch(url, {cache: 'no-store', signal: controller.signal});
    if (!response.ok || response.redirected) throw Error('Invalid response');
    const html = new DOMParser().parseFromString(await response.text(), 'text/html');
    const remote = html.querySelector('meta[name="news-build"]')?.content;
    if (!remote || !/^[a-f0-9]{16,}$/i.test(remote)) throw Error('Missing build');
    availableBuild = remote;
    buildStatus.textContent = remote === loadedBuild ? messages.current : messages.available + ' · ' + remote;
    buildReload.hidden = remote === loadedBuild;
  } catch {
    buildStatus.textContent = messages.failed;
  } finally {
    clearTimeout(timer);
    checkingBuild = false;
    buildCheck.disabled = false;
  }
}

// An installed worker can change while this document stays open.
function activeRevision() {
  return new Promise(resolve => {
    const channel = new MessageChannel();
    function finish(value) {
      clearTimeout(timer);
      channel.port1.close();
      resolve(value);
    }
    const timer = setTimeout(() => finish(null), 500);
    channel.port1.onmessage = event => finish(event.data);
    navigator.serviceWorker.controller?.postMessage('news-build', [channel.port2]);
  });
}

buildCheck.onclick = checkNewsBuild;
buildReload.onclick = async () => {
  if (encoding) return alert(messages.busy);
  buildReload.disabled = buildCheck.disabled = true;
  buildStatus.textContent = buildReload.textContent + '…';
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration && registration.scope === new URL('./', location.href).href) {
      await registration.update();
      const deadline = Date.now() + 15000;
      while (await activeRevision() !== availableBuild) {
        if (Date.now() >= deadline) throw Error('Worker not ready');
        await new Promise(resolve => setTimeout(resolve, 150));
      }
    }
    buildStatus.textContent = messages.available + ' · ' + availableBuild;
    if (encoding) return alert(messages.busy);
    if (download && !confirm(messages.save)) return;
    if (navigator.serviceWorker?.controller && registration?.scope === new URL('./', location.href).href) {
      location.reload();
    } else {
      const url = new URL(location.href);
      url.searchParams.set('build', availableBuild);
      location.replace(url);
    }
  } catch {
    buildStatus.textContent = messages.failed;
  } finally {
    buildReload.disabled = buildCheck.disabled = false;
  }
};
checkNewsBuild();
window.addEventListener('pageshow', event => {
  if (event.persisted) checkNewsBuild();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) checkNewsBuild();
});
