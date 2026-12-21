importScripts("release.js");
let pairs, index;
let stored = true;
async function load(file) {
  let cache;
  try {
    cache = await caches.open(cacheId);
    const hit = await cache.match(file);
    if (hit) return await hit.json();
  } catch {
    /* An incomplete entry can be replaced online. */
  }
  const r = await fetch(file, { cache: "reload" });
  if (!r.ok) throw Error(file);
  const bytes = await r.arrayBuffer();
  const result = JSON.parse(new TextDecoder().decode(bytes));
  try {
    await cache.put(
      file,
      new Response(bytes, { headers: { "Content-Type": "application/json" } }),
    );
  } catch {
    stored = false;
  }
  return result;
}
Promise.all(["pairs.json", "hu.json", "fr.json"].map(load))
  .then(([p, ...i]) => {
    // English v1 uses implicit IDs and one-based index entries.
    if (!Array.isArray(p[0]) || typeof p[0][0] === "number") pairs = p;
    else {
      pairs = p.map((row, k) => [k + 1, ...row]);
      i = i.map(list => list.map(([w, ids]) =>
        w + "\t" + ids.map(id => id - 1).join(",")));
    }
    index = i;
    postMessage({ stored, ids: [...new Set(pairs.map((row) => row[0]))] });
  })
  .catch(() => postMessage({ error: true }));
function lowerBound(a, q) {
  let l = 0,
    r = a.length;
  while (l < r) {
    const m = Math.floor((l + r) / 2);
    if ((typeof a[m] === "string" ? a[m] : a[m][0]) < q) l = m + 1;
    else r = m;
  }
  return l;
}
onmessage = ({ data: { seq, col, q } }) => {
  let ids = [],
    exact = false;
  if (col === 0) {
    if (/^\d+$/.test(q)) {
      for (let i = lowerBound(pairs, +q); pairs[i]?.[0] === +q; i++)
        ids.push(i);
      exact = ids.length > 0;
    }
  } else if (q) {
    const a = index[col - 1],
      start = lowerBound(a, q);
    // Each index entry packs a search key and comma-separated row offsets.
    const offsets = (s) =>
      s
        .slice(s.indexOf("\t") + 1)
        .split(",")
        .map(Number);
    exact = a[start]?.startsWith(q + "\t") ?? false;
    if (exact) ids = offsets(a[start]);
    else
      for (
        let i = start;
        i < a.length && ids.length < 12 && a[i].startsWith(q);
        i++
      )
        ids.push(offsets(a[i])[0]);
  }
  postMessage({
    seq,
    col,
    exact,
    rows: ids.map((id) => pairs[id]),
  });
};
