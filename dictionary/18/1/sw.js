"use strict";
const cacheName = "652e64919309776f";
const paths = ["index.html", "style.css", "app.js", "config.js", "manifest.webmanifest", "192.png", "512.png", "apple.png", "icon.svg", "readme.html", "portuguese-br-dictionary-01.txt", "portuguese-br-dictionary-02.txt", "portuguese-br-dictionary-03.txt", "portuguese-br-dictionary-04.txt", "portuguese-br-dictionary-05.txt", "portuguese-br-dictionary-06.txt", "portuguese-br-dictionary-07.txt", "portuguese-br-dictionary-08.txt", "GPL-3.0.txt", "LGPL-3.0.txt", "VERO-README.txt", "dictionary-source.txt"];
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
