importScripts('../pwa-worker.js');

configureNewsWorker([
  './latin-dictionary.txt',
  '../reading-state.js',
  './manifest-la.webmanifest',
  './icon.svg',
  './espeak/worker.js',
  './espeak/espeak.js',
  './espeak/espeak.wasm'
], 'nuntii-la9-v1-random-20261124-reading-state', '4');
