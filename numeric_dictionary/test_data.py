import json, struct, sys
from build import protect, build, app, central, Path
from sources import inventory

build("--check", sys.argv[1] if len(sys.argv) > 1 else "HEAD", None)
old = [[1, "alma", "apple"], [2, "ház", "house"]]
protect(old, old + [[3, "kutya", "dog"]])
for invalid in [
    old[::-1],
    old[:1],
    old + [[2, "kutya", "dog"]],
    old + [[3, "alma", "apple"]],
    [[1, "kutya", "dog"], old[1]],
]:
    try:
        protect(old, invalid)
    except ValueError:
        continue
    raise AssertionError(invalid)
pairs = json.loads((app / "pairs.json").read_text())
for (
    pair
) in "alma/apple víz/water macska/cat vár/castle vár/wait ég/burn ég/sky autó/car iskola/school kenyér/bread fut/run fa/tree könyv/book".split():
    assert pair.split("/") in pairs
stats = dict(json.loads((app / "stats.json").read_text()))
words, files, lines, entries = inventory()
assert stats["Forrássorok"] == sum(v[1] for v in files.values())
assert stats["Ismétlődések"] == entries - sum(map(len, words))
assert stats["Egyedi fogalmak"] == len(pairs) == 141067
for j, lang in enumerate(["hu", "en"]):
    idx = dict(json.loads((app / (lang + ".json")).read_text()))
    pending = set(Path("pending-" + lang + ".txt").read_text().splitlines())
    assert pending == words[j] - idx.keys()
    for i, pair in enumerate(pairs, 1):
        assert i in idx[pair[j]]
manifest = json.loads((app / "manifest.webmanifest").read_text())
# Chromium resolves manifest IDs against the origin, not the manifest folder.
assert manifest == json.loads((app / "manifest-v2.webmanifest").read_text())
assert manifest["id"] == "/9062/numeric_dictionary/1/1/index.html"
assert manifest["display"] == "standalone" and (app / manifest["start_url"]).exists()
for icon in manifest["icons"] + [{"src": "apple.png", "sizes": "180x180"}]:
    png = (app / icon["src"]).read_bytes()
    assert (
        png[:8] == b"\x89PNG\r\n\x1a\n"
        and "%dx%d" % struct.unpack(">II", png[16:24]) == icon["sizes"]
    )
print("IDs, translations, inventory, indexes, PWA OK")

import subprocess, csv
from german import read, generate

db = read(central)
rows = db["rows"]
prior = json.loads(
    subprocess.check_output(
        [
            "git",
            "show",
            (sys.argv[1] if len(sys.argv) > 1 else "HEAD")
            + ":numeric_dictionary/concepts.json",
        ]
    )
)
assert db["columns"][: len(prior["columns"])] == prior["columns"]
assert len(rows) >= len(prior["rows"])
for old, new in zip(prior["rows"], rows):
    assert old[0] == new[0]
    assert all(not a or a == b for a, b in zip(old[3:], new[3:]))
assert [r[1:3] for r in rows[: len(pairs)]] == pairs
for p, s in generate().items():
    assert p.read_bytes() == s.encode(), p
de = Path("2/1")
data = read(de / "pairs.json")
assert len(set(map(tuple, data))) == len(data)
assert all(
    row in data
    for row in [
        [1, "alma", "Apfel"],
        [2, "ház", "Haus"],
        [8, "ég", "Himmel"],
        [9, "ég", "brennen"],
        [10, "vár", "Burg"],
        [11, "vár", "warten"],
    ]
)
for lang, col in [("hu", 1), ("de", 2)]:
    idx = {
        w: list(map(int, v.split(",")))
        for w, v in (s.split("\t") for s in read(de / (lang + ".json")))
    }
    for k, row in enumerate(data):
        assert k in idx[row[col].lower()]
assert all(
    d[0].isupper()
    for h, e, pos, sense, ds in read("senses-de.json")
    if pos == "noun"
    for d in ds
)
print("German anchors, coverage, forms, indexes and exports OK")

# All releases share the same namespace. The original two exports stay frozen.
import re
from export_languages import norm, targets

entries = read("translations.json")["entries"]
tokens = set()
for n, lang in enumerate(["en", "de", *targets], 1):
    folder = Path(f"{n}/1")
    for filename, pattern in [
        ("index.html", r"<code>([0-9a-f]{16})</code>"),
        ("app.js", r'key = "([0-9a-f]{16})"'),
        ("release.js", r'cacheId = "([0-9a-f]{16})"'),
    ]:
        token = re.search(pattern, (folder / filename).read_text()).group(1)
        assert token not in tokens
        tokens.add(token)
    manifest = read(folder / "manifest-v2.webmanifest")
    assert manifest["id"] == f"/9062/numeric_dictionary/{n}/1/index.html"
    if n < 3:
        continue
    export = read(folder / "pairs.json")
    assert len(set(map(tuple, export))) == len(export)
    assert export == [
        [i, h, word]
        for i in sorted(map(int, entries))
        for h in entries[str(i)][2]
        for word in entries[str(i)][3].get(lang, [])
    ]
    for i, h, word in export:
        assert rows[i - 1][0] == i and rows[i - 1][1] in entries[str(i)][2]
    for col, code in enumerate(["hu", lang], 1):
        packed = read(folder / (code + ".json"))
        assert packed == sorted(packed, key=lambda w: w.encode("utf-16be"))
        seen = []
        for record in packed:
            key, offsets = record.split("\t")
            for offset in map(int, offsets.split(",")):
                assert norm(export[offset][col], code) == key
                seen.append(offset)
        assert sorted(seen) == list(range(len(export)))
assert all(str(i) in entries for i in range(154733, len(rows) + 1))
print("Multilingual anchors, exports, IDs and indexes OK")
