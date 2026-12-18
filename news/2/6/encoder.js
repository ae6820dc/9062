"use strict";
importScripts("./lame.min.js", "./alphabet.js");

function codesFor(word) {
  const codes = [];
  let text = (alphabet.readings?.[word] || word)
    .normalize(alphabet.form)
    .toUpperCase();
  while (text) {
    let token = text.slice(0, alphabet.longest);
    while (token.length > 1 && !alphabet.codes[token])
      token = token.slice(0, -1);
    const code = alphabet.codes[token];
    if (code) codes.push(...code.split(" "));
    else if (
      !alphabet.ignore?.includes(token) &&
      !/[\u200c\u200d]/u.test(token)
    ) {
      // Preserve unexpected Unicode as U + hexadecimal digits.
      for (const c of "U" + text.codePointAt(0).toString(16).toUpperCase())
        codes.push(alphabet.codes[c]);
      token = String.fromCodePoint(text.codePointAt(0));
    }
    text = text.slice(token.length);
  }
  return codes;
}

function wordsFor(text, lengths) {
  if (!lengths) return text.trim().split(/\s+/u);
  const words = [];
  let offset = 0,
    prefix = "";
  for (const size of lengths.split(",").map(Number)) {
    const token = text.slice(offset, offset + size);
    offset += size;
    if (!token.trim()) continue;
    if (/\p{L}/u.test(token)) words.push([prefix, token]);
    else if (!words.length || /[„“]/.test(token)) {
      prefix += token;
      continue;
    } else words.at(-1).push(token);
    prefix = "";
  }
  if (offset !== text.length || !words.length) return text.trim().split(/\s+/u);
  return words.map((parts) =>
    parts.map((p) => alphabet.readings?.[p] || p).join(""),
  );
}

self.onmessage = ({
  data: {
    story,
    settings: { speed, hz, volume },
  },
}) => {
  const rate = 22050,
    unit = (rate * 1.2) / speed;
  const encoder = new lamejs.Mp3Encoder(1, rate, 64);
  const block = new Int16Array(1152);
  const chunks = [];
  let pos = 0,
    fraction = 0;
  function flush() {
    const bytes = encoder.encodeBuffer(block.subarray(0, pos));
    if (bytes.length) chunks.push(bytes);
    pos = 0;
    if (chunks.length === 1024)
      chunks.splice(0, chunks.length, new Blob(chunks));
  }
  function segment(units, tone = false) {
    fraction += units * unit;
    const count = Math.round(fraction);
    fraction -= count;
    const ramp = rate * 0.004;
    for (let i = 0; i < count; i++) {
      block[pos++] = tone
        ? Math.round(
            volume *
              81.91 *
              Math.min(1, i / ramp, (count - 1 - i) / ramp) *
              Math.sin((2 * Math.PI * hz * i) / rate),
          )
        : 0;
      if (pos === block.length) flush();
    }
  }
  const words = [
    ...wordsFor(story.title, story.titleLengths),
    ...wordsFor(story.body, story.bodyLengths),
  ]
    .flatMap((word) => word.split(/\s+/u))
    .filter(Boolean);
  words.forEach((word, index) => {
    if (index) segment(7);
    codesFor(word).forEach((code, j) => {
      if (j) segment(3);
      for (let k = 0; k < code.length; k++) {
        if (k) segment(1);
        segment(code[k] === "-" ? 3 : 1, true);
      }
    });
    postMessage(Math.min(99, Math.floor(((index + 1) * 100) / words.length)));
  });
  if (pos) flush();
  chunks.push(encoder.flush());
  postMessage(new Blob(chunks, { type: "audio/mpeg" }));
};
