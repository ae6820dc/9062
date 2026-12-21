"""python extract_de.py DIRECTORY containing Kaikki English and German JSONL."""

from collections import defaultdict
from pathlib import Path
from sources import norm
from build import dump
import hashlib, re, sys

try:
    import orjson as json
except ImportError:
    import json

hashes = {}


def entries(lang, needle):
    sha = hashlib.sha256()
    with (Path(sys.argv[1]) / lang).open("rb") as f:
        for line in f:
            sha.update(line)
            if needle in line:
                yield json.loads(line)
    hashes[lang] = sha.hexdigest()


# Retain a common, explicitly labelled translation sense, never a bare pivot.
groups = defaultdict(dict)
for entry in entries("English", b'"code": "hu"'):
    e = entry["word"]
    if not re.fullmatch(r"[^\W\d_]+(?:[- '][^\W\d_]+)*", e) or not e.islower():
        continue
    bysense = defaultdict(lambda: {"hu": set(), "de": set()})
    for block in [entry, *entry["senses"]]:
        for t in block.get("translations", []):
            lang = t.get("code")
            sense = t.get("sense", "").strip() or " ".join(block.get("glosses", []))
            w = t.get("word", "")
            if (
                t.get("lang") not in ("Hungarian", "German")
                or t.get("raw_tags")
                or lang not in ("hu", "de")
                or not sense
                or t.get("note")
                or t.get("roman")
            ):
                continue
            if set(t.get("tags", [])) - {
                "masculine",
                "feminine",
                "neuter",
                "common-gender",
                "imperfective",
                "perfective",
            }:
                continue
            if not re.fullmatch(r"[^\W\d_]+(?:[- '][^\W\d_]+)*", w):
                continue
            if lang == "hu" and not w.islower():
                continue
            if lang == "de" and entry["pos"] == "noun" and not w[0].isupper():
                continue
            bysense[sense][lang].add(w)
    for sense, d in bysense.items():
        for h in d["hu"]:
            groups[h, e].setdefault((entry["pos"], sense), set()).update(d["de"])
data = []
for (h, e), senses in sorted(groups.items()):
    if len(senses) != 1:
        continue
    (pos, sense), words = next(iter(senses.items()))
    if words:
        data.append([h, e, pos, sense, sorted(words)])

print(len(data), flush=True)

news = {
    norm(w)
    for p in Path("../news/3").rglob("german-dictionary*.txt")
    for w in p.read_text().splitlines()
}
reverse = defaultdict(set)
bases = set()
forms = defaultdict(set)
for entry in entries("German", b'"word":'):
    base = norm(entry["word"])
    if all("form-of" in s.get("tags", []) for s in entry.get("senses", [])):
        continue
    bases.add(base)
    for sense in entry["senses"]:
        for gloss in sense.get("glosses", []):
            for term in re.split("[,;()]+", gloss):
                reverse[entry["word"], entry["pos"]].add(
                    norm(term).removeprefix("to ").rstrip(".")
                )
    for f in entry.get("forms", []):
        w = norm(f.get("form", ""))
        if w in news and set(f.get("tags", [])) & {
            "plural",
            "genitive",
            "dative",
            "accusative",
            "past",
            "present",
            "comparative",
            "superlative",
        }:
            forms[w].add(base)
Path("forms-de.json").write_text(
    dump({w: next(iter(v)) for w, v in forms.items() if len(v) == 1 and w not in bases})
)
Path("kaikki.json").write_text(dump(hashes))

filtered = []
for h, e, pos, sense, ds in data:
    if len(ds) > 1:
        ds = [d for d in ds if e in reverse.get((d, pos), ())]
    if ds and (h, e) not in [("a", "a"), ("vallat", "grill")]:
        filtered.append([h, e, pos, sense, ds])
Path("senses-de.json").write_text(dump(filtered))
