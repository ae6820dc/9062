"""python multilingual.py English.jsonl (Kaikki English edition, fresh v3 baseline)."""

import csv
import json
import re
import sys
import unicodedata as ud
from collections import defaultdict
from build import Path, dump, table, hashlib

targets = "fr es it ru ja la ar zh".split()
allowed = set(
    "masculine feminine neuter common-gender imperfective perfective singular traditional simplified".split()
)


def extract(path):
    digest = hashlib.sha256()
    groups = defaultdict(lambda: defaultdict(set))
    with open(path, "rb") as source:
        for line in source:
            digest.update(line)
            if b'"code": "hu"' not in line:
                continue
            entry = json.loads(line)
            en = entry["word"]
            if (
                not re.fullmatch(r"[^\W\d_]+(?:[- '][^\W\d_]+)*", en)
                or not en.islower()
            ):
                continue
            for block in [entry, *entry["senses"]]:
                for t in block.get("translations", []):
                    lang = t.get("code")
                    if lang == "cmn":
                        lang = "zh"
                    if lang != "hu" and lang not in targets:
                        continue
                    sense = t.get("sense", "").strip() or " ".join(
                        block.get("glosses", [])
                    )
                    if not sense or any(
                        t.get(k) for k in ("note", "english", "raw_tags")
                    ):
                        continue
                    if set(t.get("tags", [])) - allowed:
                        continue
                    if lang == "zh" and t.get("lang") not in (
                        "Chinese",
                        "Chinese Mandarin",
                    ):
                        continue
                    for word in (
                        t.get("word", "").split("/")
                        if lang == "zh"
                        else [t.get("word", "")]
                    ):
                        w = ud.normalize("NFC", word.strip())
                        if (
                            not w
                            or not w[0].isalpha()
                            or not all(
                                c.isalpha() or ud.category(c) == "Mn" or c in " -'’・"
                                for c in w
                            )
                        ):
                            continue
                        script = {
                            "ar": "ARABIC",
                            "zh": "CJK",
                            "ru": "CYRILLIC",
                            "ja": "CJK|KATAKANA|HIRAGANA",
                        }.get(lang, "LATIN")
                        if any(
                            c.isalpha() and not re.match(script, ud.name(c, ""))
                            for c in w
                        ):
                            continue
                        if lang == "hu" and not w.islower():
                            continue
                        groups[en, entry["pos"], sense][lang].add(w)
    return digest.hexdigest(), groups


def apply_review(data, rows):
    for row in csv.DictReader(Path("reviewed-multi.csv").read_text().splitlines()):
        i = int(row["id"])
        data[i] = [
            "reviewed",
            rows[i - 1][2],
            [rows[i - 1][1]],
            {lang: [row[lang]] for lang in targets},
        ]


def extend(path):
    db = json.loads(Path("concepts.json").read_text())
    rows = db["rows"]
    db["version"] = 4
    assert len(rows) == 154732 and all(r[0] == n for n, r in enumerate(rows, 1))
    assert Path("concepts.csv").read_text() == table([db["columns"], *rows])
    ledger = list(csv.reader(open("registry.csv")))[1:]
    assert [int(r[0]) for r in ledger] == list(range(1, len(rows) + 1))
    known = defaultdict(set)
    for i, h, e, de, aliases in rows:
        for w in [h, *filter(None, aliases.split("|"))]:
            known[w, e].add(i)
    for i, h, e in ledger:
        known[h, e].add(int(i))
    digest, groups = extract(path)
    senses = defaultdict(set)
    for k, g in groups.items():
        for h in g["hu"]:
            senses[h, k[0]].add(k)
    review = []
    data = {}
    additions = []
    for (e, pos, sense), g in sorted(groups.items()):
        hu = sorted(g["hu"])
        words = {l: sorted(g[l]) for l in targets if g[l]}
        if not hu or not words:
            continue
        ids = set().union(*(known[h, e] for h in hu))
        if len(ids) > 1 or any(len(senses[h, e]) > 1 for h in hu):
            review.append([e, pos, sense, hu, sorted(ids), words])
            continue
        if ids:
            i = ids.pop()
            if rows[i - 1][1] not in hu or rows[i - 1][2] != e or i in data:
                review.append([e, pos, sense, hu, [i], words])
                continue
        else:
            i = len(rows) + 1
            rows.append([i, hu[0], e, "", "|".join(hu[1:])])
            additions.append([i, hu[0], e])
        data[i] = [pos, sense, hu, words]
    apply_review(data, rows)
    assert data and additions
    Path("translations.json").write_text(dump(dict(sha256=digest, entries=data)))
    Path("review.json").write_text(dump(review))
    with open("registry.csv", "a") as out:
        out.write(table(additions))
    Path("concepts.csv").write_text(table([db["columns"], *rows]))
    Path("concepts.json").write_text(dump(db))


if __name__ == "__main__":
    extend(sys.argv[1])
