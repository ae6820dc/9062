// eSpeak NG is loaded only for headphone playback. Synthesis runs on the device.
// Source and license: https://github.com/ianmarmour/espeak-ng.js
import createEngine from 'https://cdn.jsdelivr.net/npm/espeak-ng@1.0.2/dist/espeak-ng.js';

self.onmessage = async ({ data: text }) => {
  const path = '/article.wav';
  try {
    const engine = await createEngine({
      arguments: ['-b', '1', '-v', 'hu', '-s', '158', '-w', path, '--', text],
    });
    const wav = engine.FS.readFile(path);
    self.postMessage(wav.buffer, [wav.buffer]);
  } catch {
    self.postMessage(null);
  }
};
