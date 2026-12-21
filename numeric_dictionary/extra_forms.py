"""Add confirmed inflections from the Kaikki German and Hungarian JSONL files."""

import hashlib, sys, json
from collections import defaultdict
from build import Path, dump
from sources import norm

try:
    import orjson as parser
except ImportError:
    parser = json

pairs = json.loads(Path("2/1/pairs.json").read_text())
hashes = json.loads(Path("kaikki.json").read_text())
for j, lang in enumerate(["Hungarian", "German"], 1):
    targets = {norm(row[j]) for row in pairs}
    forms = defaultdict(set)
    bases = set()
    sha = hashlib.sha256()
    with (Path(sys.argv[1]) / lang).open("rb") as f:
        for line in f:
            sha.update(line)
            entry = parser.loads(line)
            base = norm(entry["word"])
            if all("form-of" in s.get("tags", []) for s in entry.get("senses", [])):
                continue
            bases.add(base)
            if base not in targets:
                continue
            for form in entry.get("forms", []):
                w = norm(form.get("form", ""))
                tags = set(form.get("tags", []))
                if (
                    w.isalpha()
                    and tags
                    & {
                        "plural",
                        "genitive",
                        "dative",
                        "accusative",
                        "past",
                        "present",
                        "comparative",
                        "superlative",
                    }
                    and not tags
                    & {"possessive", "archaic", "obsolete", "rare", "dated"}
                ):
                    forms[w].add(base)
    assert hashes.get(lang, sha.hexdigest()) == sha.hexdigest()
    hashes[lang] = sha.hexdigest()
    dest = Path("extra-" + lang + ".json")
    dest.write_text(
        dump(
            {
                w: next(iter(v))
                for w, v in forms.items()
                if w not in bases and len(v) == 1
            }
        )
    )
    print(dest, dest.stat().st_size, flush=True)
Path("kaikki.json").write_text(dump(hashes))
