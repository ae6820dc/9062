"use strict";
const cacheName = "0d358c5bc6a10af6-v2";
const paths = ["index.html", "style.css", "app.js", "config.js", "manifest.webmanifest", "192.png", "512.png", "apple.png", "icon.svg", "readme.html", "arabic-dictionary.txt", "AUTHORS.txt", "COPYING.txt", "DICTIONARY-SOURCE.txt", "GPL-2.0-DICTIONARY.txt", "README_ar.txt"];
const urls = new Set(paths.map(p=>new URL(p,self.registration.scope).href));
self.addEventListener("install",e=>e.waitUntil(caches.open(cacheName).then(cache=>cache.addAll([...urls].map(u=>new Request(u,{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET")return;
  const u=new URL(e.request.url);u.search=u.hash="";
  if(u.href===self.registration.scope)u.pathname+="index.html";
  if(!urls.has(u.href))return;
  e.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(u.href))||fetch(e.request)));
});
