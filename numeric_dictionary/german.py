"""Generate the v3 registry once, then derive and check German exports."""

from build import Path, dump, table, require, central, registry, hashlib, collections
from sources import norm
import csv, json, sys

app = Path("2/1")
BASE = 141067


def read(p):
    return json.loads(Path(p).read_text())


def extend():
    db = read(central)
    rows = db["rows"]
    assert len(rows) == BASE and db["version"] == 2
    groups = collections.defaultdict(list)
    for h, e, pos, sense, ds in read("senses-de.json"):
        groups[e, pos, sense].append((h, ds))
    known = {(h, e): i for i, h, e in rows}
    translations = {}
    aliases = collections.defaultdict(set)
    for i, h, e, d in csv.reader(open("reviewed-de.csv")):
        assert known[h, e] == int(i)
        translations[int(i)] = d
    # Prefer a pre-existing anchor for the entire source sense.
    additions = []
    used = {
        (rows[i - 1][1], d) for i, ds in translations.items() for d in ds.split("|")
    }
    for (e, pos, sense), items in sorted(groups.items()):
        anchors = [known[h, e] for h, _ in items if (h, e) in known]
        if not anchors:
            additions.append((e, items))
            continue
        for h, ds in items:
            i = known.get((h, e))
            if i:
                translations.setdefault(i, "|".join(ds))
                used.update((h, d) for d in translations[i].split("|"))
        if len(anchors) == 1 and translations[anchors[0]] == "|".join(items[0][1]):
            aliases[anchors[0]].update(h for h, _ in items if (h, e) not in known)
            used.update((h, d) for h, ds in items for d in ds)
    old = len(rows)
    for e, items in additions:
        fresh = [h for h, ds in items if not any((h, d) in used for d in ds)]
        if not fresh:
            continue
        ds = items[0][1]
        i = rows[-1][0] + 1
        rows.append([i, fresh[0], e])
        translations[i] = "|".join(ds)
        aliases[i].update(fresh[1:])
        used.update((h, d) for h in fresh for d in ds)
    with registry.open("a") as f:
        f.write(table(rows[old:]))
    for row in rows:
        i = row[0]
        row.extend([translations.get(i, ""), "|".join(sorted(aliases[i]))])
    db.update(version=3, columns=["id", "hu", "en", "de", "hu_aliases"])
    central.write_text(dump(db))


def generate():
    rows = read(central)["rows"]
    files = {}
    words = [{}, {}]
    entries = lines = 0
    sizes = [0, 0]
    for j, (folder, pattern) in enumerate(
        [("1", "*.dic"), ("3", "german-dictionary*.txt")]
    ):
        for p in sorted(Path("../news", folder).rglob(pattern)):
            raw = p.read_bytes()
            ls = raw.decode("utf-8-sig").splitlines()
            sizes[j] += len(raw)
            lines += len(ls)
            files[str(p)] = [len(raw), len(ls), hashlib.sha256(raw).hexdigest()]
            for line in ls[int(not j and ls[0].isdigit()) :]:
                w = line.split("/")[0].split("\t")[0].strip()
                if w:
                    entries += 1
                    words[j].setdefault(norm(w), set()).add(w)
    pairs = []
    synonyms = previous = new = added = 0
    for i, h, e, de, aliases in rows:
        if not de:
            continue
        hu = [h] + (aliases.split("|") if aliases else [])
        ds = de.split("|")
        synonyms += len(hu) + len(ds) - 2
        if i <= BASE:
            previous += 1
            added += len(ds)
        else:
            new += 1
        pairs.extend([i, w, d] for w in hu for d in ds)
    n = sum(map(len, words))
    stats = {
        "Forrássorok": lines,
        "Beolvasott szavak": entries,
        "Ismétlődések": entries - n,
        "Feldolgozott egyedi szavak": n,
    }
    out = {Path("sources-de.json"): dump(files), app / "pairs.json": dump(pairs)}
    processed = 0
    for j, (lang, label, forms) in enumerate(
        [
            ("hu", "Magyar", read("extra-Hungarian.json") | read("forms.json")[0]),
            ("de", "Német", read("extra-German.json") | read("forms-de.json")),
        ]
    ):
        idx = collections.defaultdict(list)
        for k, r in enumerate(pairs):
            idx[norm(r[j + 1])].append(k)
        multiple = sum(len({pairs[k][0] for k in ks}) > 1 for ks in idx.values())
        ws = words[j]
        heads = set(idx)
        for w, b in forms.items():
            if w not in idx and b in heads:
                idx[w] = idx[b]
        pending = ws.keys() - idx.keys()
        processed += len(pending) + len(ws.keys() & idx.keys())
        out[Path("pending-de-" + lang + ".txt")] = "".join(
            "|".join(sorted(ws[w])) + "\n" for w in sorted(pending)
        )
        out[app / (lang + ".json")] = dump(
            [
                w + "\t" + ",".join(map(str, idx[w]))
                for w in sorted(idx, key=lambda w: w.encode("utf-16be"))
            ]
        )
        source = [
            v
            for p, v in files.items()
            if p.startswith("../news/" + ("1" if j == 0 else "3") + "/")
        ]
        for title, count in [
            ("kereshető szóalakok", len(idx) - len(heads)),
            ("forrásfájlok", len(source)),
            ("első fájl mérete (B)", source[0][0]),
            ("első fájl sorai", source[0][1]),
            ("forrásméret (B)", sizes[j]),
            ("egyedi szavak", len(ws)),
            ("szótövek (becslés)", len({forms.get(w, w) for w in ws})),
            ("azonosított szóalakok", len(ws.keys() & forms.keys())),
            ("többjelentésű címszavak¹", multiple),
            ("párosításra vár", len(pending)),
            ("lefedettség (%)", round(100 * (1 - len(pending) / len(ws)), 3)),
        ]:
            stats[label + " · " + title] = count
    stats.update(
        {
            "Kétnyelvű szópárok": len({tuple(p[1:]) for p in pairs}),
            "Szópárok azonosítóval": len(pairs),
            "Szinonimák": synonyms,
            "Egyedi fogalmak": previous + new,
            "Meglévő fogalmak új német fordításai": added,
            "Kibővített régi fogalmak": previous,
            "Új azonosítók": new,
            "Összes központi fogalom": len(rows),
            "Kiosztott azonosítók": len(rows),
            "Német fordítással": previous + new,
            "Háromnyelvű fogalmak": sum(all(r[1:4]) for r in rows),
            "Legkisebb ID": rows[0][0],
            "Legnagyobb ID": rows[-1][0],
            "Feldolgozottság (%)": 100 * processed / n,
        }
    )
    for p, s in out.items():
        if p.parent == app:
            stats[p.name + " (B)"] = len(s.encode())
    out[app / "stats.json"] = dump(list(stats.items()))
    return out


if __name__ == "__main__":
    if "--init" in sys.argv:
        extend()
    for p, s in generate().items():
        if "--write" in sys.argv:
            p.write_text(s)
        else:
            require(p.read_bytes() == s.encode(), str(p))
