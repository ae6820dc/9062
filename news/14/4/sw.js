importScripts('./pwa-worker.js');

configureNewsWorker([
  "./reading-state.js",
  "./pwa-install.js",
  "manifest-fa.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "apple-touch-icon.png",
  "news.js",
  "persian-dictionary-01.txt",
  "persian-dictionary-02.txt",
  "persian-dictionary-03.txt",
  "persian-dictionary-04.txt",
  "persian-dictionary-05.txt",
  "persian-dictionary-06.txt",
  "persian-dictionary-07.txt",
  "persian-dictionary-08.txt"
], undefined, '4-r6-indexeddb-progress');
