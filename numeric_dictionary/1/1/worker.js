let pairs, index;
async function load(file) {
  const r = await fetch(file);
  if (!r.ok) throw Error(file);
  return r.json();
}
Promise.all(["pairs.json", "hu.json", "en.json"].map(load))
  .then(([p, ...i]) => {
    pairs = p;
    index = i;
    postMessage({ size: p.length });
  })
  .catch(() => postMessage({ error: true }));
function lowerBound(a, q) {
  let l = 0,
    r = a.length;
  while (l < r) {
    const m = Math.floor((l + r) / 2);
    if (a[m][0] < q) l = m + 1;
    else r = m;
  }
  return l;
}
onmessage = ({ data: { seq, col, q } }) => {
  let ids = [],
    exact = false;
  if (col === 0) {
    if (/^\d+$/.test(q) && +q >= 1 && +q <= pairs.length) {
      ids = [+q];
      exact = true;
    }
  } else if (q) {
    const a = index[col - 1],
      start = lowerBound(a, q);
    exact = a[start]?.[0] === q;
    if (exact) ids = a[start][1];
    else
      for (
        let i = start;
        i < a.length && ids.length < 12 && a[i][0].startsWith(q);
        i++
      )
        ids.push(a[i][1][0]);
  }
  postMessage({
    seq,
    col,
    exact,
    rows: ids.map((id) => [id, ...pairs[id - 1]]),
  });
};
