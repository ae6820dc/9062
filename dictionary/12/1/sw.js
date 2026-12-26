"use strict";
const cacheName = "b84e910bdda92880";
const paths = ["index.html", "style.css", "app.js", "config.js", "manifest.webmanifest", "192.png", "512.png", "apple.png", "icon.svg", "readme.html", "korean-dictionary-01.txt", "korean-dictionary-02.txt", "korean-dictionary-03.txt", "korean-dictionary-04.txt", "korean-dictionary-05.txt", "korean-dictionary-06.txt", "korean-dictionary-07.txt", "korean-dictionary-08.txt", "korean-dictionary-09.txt", "korean-dictionary-10.txt", "korean-dictionary-11.txt", "korean-dictionary-12.txt", "korean-dictionary-13.txt", "korean-source.txt"];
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
