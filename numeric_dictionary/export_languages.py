"""Rebuild bilingual indexes and the coverage table from the central data."""

import json, re, unicodedata
from collections import defaultdict
from multilingual import targets, Path, dump


def read(p):
    return json.loads(Path(p).read_text())


def norm(word, lang):
    word = unicodedata.normalize("NFC", word).lower()
    if lang == "la":
        return word.translate(str.maketrans("āēīōūȳ", "aeiouy"))
    if lang == "ru":
        return word.replace("\u0301", "")
    return re.sub("[\u064b-\u065f\u0670\u0640]", "", word) if lang == "ar" else word


def export():
    rows = read("concepts.json")["rows"]
    data = read("translations.json")["entries"]
    names = "Angol Német Francia Spanyol Olasz Orosz Japán Latin Arab Kínai".split()
    report = []
    for n, lang in enumerate(["en", "de", *targets], 1):
        app = Path(f"{n}/1")
        if n == 1:
            pairs = [[i, *p] for i, p in enumerate(read(app / "pairs.json"), 1)]
        elif n == 2:
            pairs = read(app / "pairs.json")
        else:
            pairs = [
                [i, h, t]
                for i in sorted(map(int, data))
                for h in data[str(i)][2]
                for t in data[str(i)][3].get(lang, [])
            ]
            (app / "pairs.json").write_text(dump(pairs))
            for col, code in enumerate(["hu", lang], 1):
                idx = defaultdict(list)
                for k, row in enumerate(pairs):
                    idx[norm(row[col], code)].append(k)
                packed = [
                    w + "\t" + ",".join(map(str, idx[w]))
                    for w in sorted(idx, key=lambda w: w.encode("utf-16be"))
                ]
                (app / f"{code}.json").write_text(dump(packed))
        ids = {i for i, h, t in pairs}
        values = [
            len({h for i, h, t in pairs}),
            len({t for i, h, t in pairs}),
            len({(h, t) for i, h, t in pairs}),
            len(ids),
            sum(i > 154732 for i in ids),
        ]
        print(lang, *values)
        if n > 2:
            labels = [
                "Magyar címszavak",
                names[n - 1] + " címszavak",
                "Kétnyelvű szópárok",
                "Egyedi fogalmak",
                "Új fogalmak",
            ]
            (app / "stats.json").write_text(dump(list(zip(labels, values))))
        report.append(
            f'<tr><th><a href="{n}/1/index.html">Magyar–{names[n-1].lower()}</a></th>'
            + "".join(f"<td>{x:,}</td>".replace(",", " ") for x in values)
            + "</tr>"
        )
    page = Path("readme.html")
    summary = f"<p>A központi adatbázis {len(rows)} egyedi fogalmat tartalmaz. Ebből {len(rows)-154732} új.</p>"
    summary += (
        '<div style="overflow:auto"><table><thead><tr><th>Szótár</th><th>Magyar</th><th>Célnyelv</th><th>Szópár</th><th>Fogalom</th><th>Új</th></tr></thead><tbody>\n'
        + "\n".join(report)
        + "</tbody></table></div>"
    )
    page.write_text(
        re.sub(
            "<!-- coverage -->.*?<!-- end -->",
            "<!-- coverage -->\n" + summary + "\n<!-- end -->",
            page.read_text(),
            flags=re.S,
        )
    )


if __name__ == "__main__":
    export()
