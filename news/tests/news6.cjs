// Run with Node.js 20+ from any directory. No network or dependencies required.
process.chdir(require("node:path").join(__dirname, ".."));
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const version = process.env.NEWS_VERSION === "7" ? 7 : 6;
const ids = new Set(),
  legacy = new Set();
for (const n of fs.readdirSync(".").filter((x) => /^\d+$/.test(x))) {
  for (let v = 1; v < version; v++) {
    const dir = n + "/" + v;
    if (!fs.existsSync(dir)) continue;
    for (const file of fs
      .readdirSync(dir)
      .filter((x) => /\.(js|html)$/.test(x))) {
      const source = fs.readFileSync(dir + "/" + file, "utf8");
      for (const id of source.match(/[0-9a-f]{16}/g) || []) legacy.add(id);
    }
  }
}
for (const n of fs.readdirSync(".").filter((x) => /^\d+$/.test(x))) {
  const dir = n + "/" + version + "/";
  const read = (f) => fs.readFileSync(dir + f, "utf8");
  for (const file of fs.readdirSync(dir).filter((x) => x.endsWith(".js")))
    new vm.Script(read(file));
  const context = { importScripts() {}, self: {}, Blob };
  const cfg = vm.runInNewContext(read("config.js") + ";newsConfig", context);
  const { alphabet, codesFor, wordsFor } = vm.runInNewContext(
    read("alphabet.js") +
      read("encoder.js") +
      ";({alphabet,codesFor,wordsFor})",
    context,
  );
  if (version === 7)
    assert.equal(read("news.js"), fs.readFileSync("1/7/news.js", "utf8"), dir);
  const html = read("index.html");
  const build = html.match(/name="news-build" content="([a-f0-9]+)"/)?.[1];
  const key = read("pwa-install.js").match(/const buildKey = '([a-f0-9]+)'/)?.[1];
  assert(html.includes('id="news-build-id">' + build + '</b>'));
  assert(read("sw.js").includes('"' + build + '"'));
  for (const [, revision] of html.matchAll(/\?core=([^"]+)/g))
    assert.equal(revision, build);
  for (const id of [build, key]) {
    assert.match(id, /^[a-f0-9]{16,}$/);
    assert(!ids.has(id) && !legacy.has(id), id);
    ids.add(id);
  }
  for (const id of [cfg.programId, ...Object.values(cfg.keys)]) {
    assert.match(id, /^[a-f0-9]{16}$/);
    assert(!ids.has(id) && !legacy.has(id), id);
    ids.add(id);
  }
  assert(read("readme.html").includes(cfg.programId));
  for (const [, name] of html.matchAll(/data-(?:label|accessible)="(.*?)"/g))
    assert(cfg.ui[name], n + name);
  for (const [, name] of html.matchAll(/(?:href|src)="\.\/([^"?]+)/g))
    assert(
      fs.existsSync(dir + name) && read("sw.js").includes('"' + name + '"'),
    );
  for (const name of fs
    .readdirSync(dir)
    .filter((x) => x.endsWith("webmanifest"))) {
    const manifest = JSON.parse(read(name));
    assert(manifest.id.includes("/news/" + dir));
    if (version === 7) {
      assert.equal(manifest.id, "/9062/news/" + dir + "index.html");
      assert.equal(manifest.start_url, "./index.html");
      assert.equal(manifest.scope, "./");
      assert.equal(manifest.display, "standalone");
      for (const size of ["192x192", "512x512"])
        assert(manifest.icons.some(icon => icon.type === "image/png" && icon.sizes === size), dir);
    }
    for (const icon of manifest.icons)
      assert(fs.existsSync(dir + icon.src.split("?")[0]));
  }
  let missing = new Set(),
    entries = new Set();
  for (const file of cfg.files) {
    const data = read(file);
    assert(data === fs.readFileSync(n + "/" + (version - 1) + "/" + file, "utf8"));
    for (let word of data
      .trim()
      .split(/\r?\n/)
      .slice(cfg.hunspell ? 1 : 0)) {
      if (cfg.hunspell) word = word.split(/[/\t ]/)[0];
      if (!cfg.strict) word = word.trim();
      if (cfg.lowercase) word = word.toLowerCase();
      if (cfg.nfc) word = word.normalize("NFC");
      if (
        !(cfg.validateParts
          ? word.split("-").every((part) => cfg.pattern.test(part))
          : cfg.pattern.test(word))
      )
        continue;
      entries.add(word);
      const text = (alphabet.readings?.[word] ?? word)
        .normalize(alphabet.form)
        .toUpperCase();
      for (const c of text)
        if (
          !alphabet.codes[c] &&
          !alphabet.ignore?.includes(c) &&
          !/[\u200c\u200d ]/.test(c)
        )
          missing.add(c);
      assert(codesFor(word).length, word);
    }
  }
  assert.equal(entries.size, cfg.size, cfg.lang);
  assert.equal([...missing].join(""), "", cfg.lang);
  assert(html.includes(version + ".0 · R1") && read("readme.html").includes(version + ".0 · R1"));
  for (const name of fs
    .readdirSync(dir)
    .filter((x) => !["sw.js", "index.html"].includes(x)))
    assert(read("sw.js").includes('"' + name + '"'), dir + name);
  console.log(cfg.lang, entries.size);
}
console.log(ids.size);

// Inspect PCM boundaries before MP3 padding and compression. A E / T has
// a dot, internal gap, dash, letter gap, dot, word gap, dash.
const events = [],
  samples = [];
const worker = {
  self: {},
  Blob,
  importScripts() {},
  postMessage(value) {
    events.push(value);
  },
  lamejs: {
    Mp3Encoder: class {
      constructor(...options) {
        assert.deepEqual(options, [1, 22050, 64]);
      }
      encodeBuffer(buffer) {
        samples.push(...buffer);
        return new Uint8Array(0);
      }
      flush() {
        assert.deepEqual(events, [50, 99]);
        return new Uint8Array([1]);
      }
    },
  },
};
vm.runInNewContext(
  fs.readFileSync("1/" + version + "/alphabet.js", "utf8") +
    fs.readFileSync("1/" + version + "/encoder.js", "utf8"),
  worker,
);
worker.self.onmessage({
  data: {
    story: { title: "AE", body: "T" },
    settings: { speed: 20, hz: 600, volume: 50 },
  },
});
assert.equal(events[2].type, "audio/mpeg");
const unit = 1323;
let offset = 0;
for (const [i, length] of [1, 1, 3, 3, 1, 7, 3].entries()) {
  const block = samples.slice(offset, offset + unit * length);
  assert.equal(block.length, unit * length);
  if (i % 2) assert(block.every((value) => value === 0));
  else {
    const peak = Math.max(...block);
    assert(peak > 4090 && peak <= 4096);
    assert.equal(
      block.filter((x, j) => x > 0 && block[j - 1] <= 0).length,
      36 * length,
    );
  }
  offset += block.length;
}
assert.equal(samples.length, offset);
console.log("Morse timing, frequency, volume and progress OK");
