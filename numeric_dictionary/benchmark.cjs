// Use the actual worker's lookup function, without a network or UI.
const vm = require("node:vm"),
  fs = require("node:fs"),
  assert = require("node:assert/strict");
const context = { fetch: () => new Promise(() => {}) };
vm.runInNewContext(fs.readFileSync("1/1/worker.js", "utf8"), context);
const indexes = ["hu", "en"].map((l) =>
  JSON.parse(fs.readFileSync("1/1/" + l + ".json")),
);
indexes.push(
  Array.from({ length: 1000000 }, (_, i) => [String(i + 1000000), [i + 1]]),
);
for (const a of indexes) {
  const start = performance.now();
  for (let n = 0; n < 100000; n++) {
    const k = (n * 7919) % a.length;
    assert.equal(context.lowerBound(a, a[k][0]), k);
  }
  console.log(a.length, Math.round(performance.now() - start), "ms / 100000");
}
