// Run from the repository root with Node.js. No network or dependencies required.
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const original = new Map(
  fs
    .readFileSync("news/r7-audit/baseline.sha256", "utf8")
    .trim()
    .split("\n")
    .map((line) => [line.slice(66), line.slice(0, 64)]),
);
const shared = new Map();
const keys = new Set();

for (let i = 1; i <= 19; i++) {
  const path = "news/" + i + "/4/";
  const read = (file) => fs.readFileSync(path + file, "utf8");
  const files = fs.readdirSync(path);
  for (const file of files.filter((name) => name.endsWith(".js")))
    new vm.Script(read(file), { filename: path + file });
  const config = vm.runInNewContext(read("config.js") + ";newsConfig");
  const html = read("index.html");
  const ids = Array.from(html.matchAll(/ id="(.*?)"/g), (match) => match[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const [, name] of html.matchAll(/data-(?:label|accessible)="(.*?)"/g))
    assert(config.ui[name], path + name);
  assert(html.includes("4.0 · R7") && read("readme.html").includes("4.0 · R7"));
  for (const key of [config.programId, ...Object.values(config.keys)]) {
    assert.match(key, /^[0-9A-F]{16}$/i);
    assert(!keys.has(key), key);
    keys.add(key);
  }
  const manifest = html.match(/rel="manifest" href="\.\/(.*?)"/)[1];
  assert.deepEqual(
    JSON.parse(read(manifest)),
    JSON.parse(read("manifest.webmanifest")),
  );
  const assets = vm.runInNewContext(read("sw.js"), {
    importScripts() {},
    configureNewsWorker: (files) => files,
  });
  assert.deepEqual(
    Array.from(assets).sort(),
    files.filter((f) => !["index.html", "sw.js"].includes(f)).sort(),
  );
  const dictionaries = Array.from(original.keys())
    .filter(
      (name) =>
        name.startsWith(path) &&
        /\.(dic|txt)$/.test(name) &&
        !name.endsWith("dictionary-source.txt"),
    )
    .sort();
  assert.deepEqual(
    Array.from(config.files, (file) => path + file).sort(),
    dictionaries,
  );
  let lines = config.hunspell ? -1 : 0;
  for (const file of dictionaries) {
    const data = fs.readFileSync(file);
    assert.equal(sha(data), original.get(file), file);
    lines += data.toString().trimEnd().split(/\r?\n/).length;
  }
  for (const file of [
    "style.css",
    "news.js",
    "reading-state.js",
    "pwa-install.js",
    "pwa-worker.js",
  ]) {
    const digest = sha(fs.readFileSync(path + file));
    if (!shared.has(file)) shared.set(file, digest);
    assert.equal(shared.get(file), digest, path + file);
  }
  console.log(
    path,
    config.lang,
    lines,
    config.size,
    config.programId,
    dictionaries.length,
  );
}
for (const [file, digest] of shared) console.log(digest, file);
