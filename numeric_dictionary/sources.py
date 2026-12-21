"""Reproduce the News inventory and extract FreeDict translation candidates."""

from pathlib import Path
import re, hashlib, unicodedata, collections, json


def norm(s):
    return unicodedata.normalize("NFC", s.strip().lower())


def release_sources(manifest, folder):
    """Use the recorded release inputs, not dictionaries from newer News editions."""
    recorded = json.loads(Path(manifest).read_text(encoding="utf-8"))
    prefix = f"../news/{folder}/"
    paths = sorted(Path(name) for name in recorded if name.startswith(prefix))
    if not paths:
        raise ValueError(f"{manifest}: no recorded News inputs for {folder}")
    return paths


def inventory():
    words = [set(), set()]
    files = {}
    lines = entries = 0
    for i, folder in enumerate(("1", "2")):
        for p in release_sources("sources.json", folder):
            raw = p.read_bytes()
            rows = raw.decode("utf-8-sig").splitlines()
            lines += len(rows)
            files[str(p)] = [len(raw), len(rows), hashlib.sha256(raw).hexdigest()]
            if not i and rows[0].isdigit():
                rows.pop(0)
            for row in rows:
                w = norm(row.split("\t")[0].split("/")[0])
                if w:
                    entries += 1
                    words[i].add(w)
    return words, files, lines, entries


def morphology(root, words):
    am = [
        s
        for s in (root / "hu.aff").read_text(errors="replace").splitlines()
        if s.startswith("AM ")
    ]
    forms = [{}, {}]
    for path in release_sources("sources.json", "1"):
        for row in path.read_text().splitlines():
            word, _, code = row.partition("\t")
            if not code.isdigit():
                continue
            tags = am[int(code)]
            m = re.search(r" st:(\S+)", tags)
            w = norm(word.split("/")[0])
            if (
                m
                and "noun_pron" not in tags
                and " ds:" not in tags
                and norm(m[1]) != w
                and norm(m[1]) in words[0]
            ):
                forms[0][w] = norm(m[1])
    wn = root / "wordnet"
    roots = set()
    candidates = collections.defaultdict(set)
    for pos, rules in [
        ("noun", "s: ses:s xes:x zes:z ches:ch shes:sh men:man ies:y"),
        ("verb", "s: ies:y es:e es: ed:e ed: ing:e ing:"),
        ("adj", "er: est: er:e est:e"),
        ("adv", ""),
    ]:
        lex = {
            s.split()[0]
            for s in (wn / ("index." + pos)).read_text().splitlines()
            if not s.startswith(" ")
        }
        roots.update(lex)
        exc = {
            w: ls
            for w, *ls in map(str.split, (wn / (pos + ".exc")).read_text().splitlines())
        }
        for w in words[1]:
            for base in exc.get(
                w,
                [
                    w[: -len(a)] + b
                    for a, b in (r.split(":") for r in rules.split())
                    if w.endswith(a)
                ],
            ):
                if base in lex:
                    candidates[w].add(base)
    forms[1] = {
        w: next(iter(ls))
        for w, ls in candidates.items()
        if w not in roots and len(ls) == 1
    }
    return forms, roots


def translations(root, d):
    result = set()
    for block in (root / d / (d + ".tei")).read_text().split("<entry>")[1:]:
        head = re.search("<orth>([^<]+)</orth>", block)
        if not head:
            continue
        quotes = re.findall("<quote>([^<]+)</quote>", block)
        for q in quotes:
            h, e = (head[1], q) if d == "hun-eng" else (q, head[1])
            h = norm(h).translate(str.maketrans("ôûõ", "őűő"))
            e = norm(e)
            if e.startswith("to "):
                e = e[3:].split(",")[0]
            if all(re.fullmatch(r"[^\W\d_]+(?:[- '][^\W\d_]+)*", x) for x in (h, e)):
                result.add((h, e))
    return result


def extract(root):
    words, *_ = inventory()
    forms, roots = morphology(root, words)
    hu, en = [ws | set(f.values()) for ws, f in zip(words, forms)]
    a = translations(root, "hun-eng")
    b = translations(root, "eng-hun")
    pairs = {
        p
        for p in a & b
        if p[0] in hu or p[1] in en or (" " not in p[0] + p[1] and p[1] in roots)
    }
    return forms, pairs
