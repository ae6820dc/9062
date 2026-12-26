"use strict";
const cacheName = "d3855b9d8374e412";
const paths = ["index.html", "style.css", "app.js", "config.js", "manifest.webmanifest", "192.png", "512.png", "apple.png", "icon.svg", "readme.html", "norwegian-dictionary-01.txt", "norwegian-dictionary-02.txt", "norwegian-dictionary-03.txt", "norwegian-dictionary-04.txt", "norwegian-dictionary-05.txt", "norwegian-dictionary-06.txt", "norwegian-dictionary-07.txt", "norwegian-dictionary-08.txt", "CC-BY-4.0.txt", "GPL-2.0-DICTIONARY.txt", "dictionary-source.txt"];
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
