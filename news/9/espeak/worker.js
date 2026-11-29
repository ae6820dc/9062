// SPDX-License-Identifier: GPL-3.0-or-later
'use strict';

self.onmessage = async ({ data }) => {
  try {
    importScripts('./espeak.js');
    const engine = await createEspeak();
    const sampleRate = engine._init_latin();
    if (!sampleRate) throw new Error('Could not initialize the Latin voice');

    const length = engine.ccall('speak_latin', 'number', ['string'], [data]);
    if (!length) throw new Error('No audio samples generated');

    const start = engine._get_samples() / Int16Array.BYTES_PER_ELEMENT;
    const samples = engine.HEAP16.slice(start, start + length);
    self.postMessage({ sampleRate, samples }, [samples.buffer]);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
