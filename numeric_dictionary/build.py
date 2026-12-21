"""Run from numeric_dictionary. Plain python build.py checks without writing."""

from sources import inventory, extract, Path, collections, hashlib
import csv, io, json, subprocess, sys

app = Path("1/1")
registry = Path("registry.csv")
central = Path("concepts.json")
morph = Path("forms.json")
checks = Path("SHA256SUMS")
languages = ["hu", "en"]


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def dump(obj):
    return (
        json.dumps(obj, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
        + "\n"
    )


def table(rows):
    out = io.StringIO()
    csv.writer(out, lineterminator="\n").writerows(rows)
    return out.getvalue()


def protect(old, new):
    require(
        new[: len(old)] == old,
        "A korábbi fogalomazonosítók vagy jelentések megváltoztak!",
    )
    require(
        all(
            row[0] == i and len(row) == 3 and all(row[1:])
            for i, row in enumerate(new, 1)
        ),
        "Hibás azonosító",
    )
    require(len({tuple(r[1:]) for r in new}) == len(new), "Dupla jelentés")


def ledger(s):
    rows = list(csv.reader(io.StringIO(s)))
    require(rows.pop(0) == ["id", "original_hu", "original_en"], "Sémahiba")
    return [[int(i), h, e] for i, h, e in rows]


def build(mode, base, root):
    write = mode in ("--import", "--export")
    old = ledger(registry.read_text())
    db = json.loads(central.read_text())
    historic = ledger(
        subprocess.check_output(
            ["git", "show", base + ":numeric_dictionary/registry.csv"]
        ).decode()
    )
    require(historic, "Hiányzó előzmény")
    rows = db["rows"]
    require(
        db["columns"][:3] == ["id", "hu", "en"] and db["version"] >= 1, "Hibás séma"
    )
    require(len(rows) == len(old), "Eltérő nyilvántartás")
    preferred = Path("preferred.csv")
    priority = {
        tuple(row): i
        for i, row in enumerate(
            list(csv.reader(preferred.read_text().splitlines()))[1:]
        )
    }
    if mode == "--import":
        maps, pairs = extract(root)
        known = {tuple(r[1:3]) for r in old + rows}
        for h, e in sorted((pairs | priority.keys()) - known):
            old.append([len(old) + 1, h, e])
            rows.append(old[-1].copy() + [""] * (len(db["columns"]) - 3))
    else:
        maps = json.loads(morph.read_text())
    protect(historic, old)
    require(
        all(
            len(r) == len(db["columns"])
            and r[0] == i
            and all(isinstance(s, str) and s.strip() for s in r[1:3])
            for i, r in enumerate(rows, 1)
        ),
        "Hibás fogalom",
    )
    require(len({tuple(r[1:3]) for r in rows}) == len(rows), "Ismétlődő pár")
    previous = json.loads(
        subprocess.check_output(
            ["git", "show", base + ":numeric_dictionary/concepts.json"]
        )
    )
    if mode == "--import" and previous != db and previous["version"] == db["version"]:
        db["version"] += 1
    require(previous == db or db["version"] > previous["version"], "Növeld a verziót")
    # A correction requires a matching, manually reviewed change record.
    changes = json.loads(Path("corrections.json").read_text())
    prior_changes = json.loads(
        subprocess.check_output(
            ["git", "show", base + ":numeric_dictionary/corrections.json"]
        )
    )
    require(changes[: len(prior_changes)] == prior_changes, "Korábbi javítás törlése")
    for i, h, e, *_ in previous["rows"]:
        current = rows[i - 1][1:3]
        if [h, e] != current:
            require(
                [db["version"], i, [h, e], current] in changes
                and (h == current[0] or e == current[1]),
                "Nem igazolt javítás",
            )
    require(
        all(r[:3] == o for r, o in zip(rows[len(historic) :], old[len(historic) :])),
        "Eltérő új fogalom",
    )
    owners = {tuple(r[1:]): r[0] for r in old}
    for _, i, before, after in changes:
        for pair in (before, after):
            require(
                owners.setdefault(tuple(pair), i) == i,
                "Korábbi fogalom újrafelhasználása",
            )
    require(all(owners.get(tuple(r[1:3])) == r[0] for r in rows), "Ismeretlen fogalom")
    words, files, lines, entries = inventory()
    out = {
        registry: table([["id", "original_hu", "original_en"]] + old),
        central: dump(db),
        Path("concepts.csv"): table([db["columns"]] + rows),
        morph: dump(maps),
    }
    # The English 1.0 release is frozen. Later anchors belong to the shared registry.
    rows = rows[:141067]
    data = {"pairs.json": dump([r[1:3] for r in rows])}
    stats = {
        "Forrássorok": lines,
        "Beolvasott szavak": entries,
        "Ismétlődések": entries - sum(map(len, words)),
        "Feldolgozott egyedi szavak": sum(map(len, words)),
    }
    processed = 0
    for j, (lang, label, ws, forms) in enumerate(
        zip(languages, ["Magyar", "Angol"], words, maps)
    ):
        counts = collections.Counter(r[j + 1] for r in rows)
        aliases = {w: b for w, b in forms.items() if w not in counts and b in counts}
        pending = sorted(ws - counts.keys() - aliases.keys())
        processed += len(pending) + len(ws & (counts.keys() | aliases.keys()))
        out[Path("pending-" + lang + ".txt")] = "".join(w + "\n" for w in pending)
        keys = sorted(
            counts.keys() | aliases.keys(), key=lambda w: w.encode("utf-16be")
        )
        ids = collections.defaultdict(list)
        for row in rows:
            ids[row[j + 1]].append(row[0])
        for group in ids.values():
            group.sort(
                key=lambda i: priority.get(tuple(rows[i - 1][1:3]), len(priority))
            )
        data[lang + ".json"] = dump([[w, ids[aliases.get(w, w)]] for w in keys])
        sizes = [
            v for k, v in files.items() if k.startswith("../news/" + str(j + 1) + "/")
        ]
        for title, n in [
            ("forrásfájlok", len(sizes)),
            ("eredeti sorok / fájl", sizes[0][1]),
            ("eredeti méret / fájl (B)", sizes[0][0]),
            ("forrásméret (B)", sum(x[0] for x in sizes)),
            ("egyedi szavak", len(ws)),
            ("szótövek (becslés)", len({forms.get(w, w) for w in ws})),
            ("azonosított szóalakok", len(forms)),
            ("többjelentésű címszavak¹", sum(n > 1 for n in counts.values())),
            ("párosított News-szavak", len(ws) - len(pending)),
            ("párosításra vár", len(pending)),
            ("lefedettség (%)", round(100 * (1 - len(pending) / len(ws)), 3)),
        ]:
            stats[label + " · " + title] = n
    stats.update(
        {
            "Kétnyelvű szópárok": len(rows),
            "Egyedi fogalmak": len(rows),
            "Kiosztott azonosítók": len(rows),
            "Legkisebb ID": rows[0][0],
            "Legnagyobb ID": rows[-1][0],
            "Összevont szinonimák": len(db.get("synonyms", [])),
            "Feldolgozottság (%)": 100 * processed / sum(map(len, words)),
        }
    )
    stats.update({name + " (B)": len(s.encode()) for name, s in data.items()})
    stats["Offline szótár és indexek (B)"] = sum(len(s.encode()) for s in data.values())
    data["stats.json"] = dump(list(stats.items()))
    out.update({app / name: s for name, s in data.items()})
    out[Path("sources.json")] = dump(files)
    out[Path("corrections.json")] = dump(changes)
    out[preferred] = preferred.read_text()
    for name in [
        "senses-de.json",
        "reviewed-de.csv",
        "forms-de.json",
        "kaikki.json",
        "extra-Hungarian.json",
        "extra-German.json",
        "sources-de.json",
        "pending-de-hu.txt",
        "pending-de-de.txt",
        "2/1/pairs.json",
        "2/1/hu.json",
        "2/1/de.json",
        "2/1/stats.json",
    ]:
        out[Path(name)] = Path(name).read_text()
    for name in ["translations.json", "review.json", "reviewed-multi.csv"]:
        out[Path(name)] = Path(name).read_text()
    for n in range(3, 11):
        for p in sorted(Path(f"{n}/1").glob("*.json")):
            out[p] = p.read_text()
    out[checks] = "".join(
        hashlib.sha256(s.encode()).hexdigest() + "  " + str(p) + "\n"
        for p, s in out.items()
    )
    for p, s in out.items():
        if write:
            p.write_bytes(s.encode())
        else:
            require(p.read_bytes() == s.encode(), str(p))
    print(stats)


if __name__ == "__main__":
    args = sys.argv[1:]
    build(
        args[0] if args else "--check",
        args[1] if len(args) > 1 else "HEAD",
        Path(args[2] if len(args) > 2 else "../.."),
    )
