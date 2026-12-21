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
assert (
    stats["Egyedi fogalmak"]
    == len(pairs)
    == len(json.loads(central.read_text())["rows"])
)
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
