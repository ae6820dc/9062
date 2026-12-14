# Világrengető Hírek – 4.0 · R7

A kiinduló Git-commit `6cc48540a9aa92044a232546974a3cff2bd4344d`. A [teljes leltár](baseline.sha256) a módosítás előtti 226 fájlt sorolja fel. Az ellenőrzött alkalmazáskód commitja `76f116e5e991a7b5f365374e7d74e431e718ca3b`. A 19 önálló alkalmazás a saját könyvtárából tölti be a teljes programot és a szótárat.

## Kiadások

A nyers oszlop a szótári bejegyzések számát adja meg a magyar Hunspell-fejléc nélkül. A használt oszlop az eredeti program szűrése és az ismétlődések kiszűrése után betöltött egyedi bejegyzéseket mutatja. A vietnámi többszavas kifejezés egy bejegyzés. A magyar fejléc 97 663-at ír, a fájlban 97 581 adatsor van. A német kiadás eredeti kisbetűszűrője megmaradt.

A SHA oszlopban a változatlan szótárfájlok száma és az összes szótárfájl száma szerepel. A JS a szintaktikai vizsgálatot, a böngésző a generálást, a felületet és az offline frissítési próbát, az adat az IndexedDB és a localStorage visszaállítását jelöli. A hang oszlopban a Chromium által indított hang nyelvkódja látható.

| Nyelv | Útvonal | Nyers | Használt | SHA | Program ID | JS | Böngésző | Adat | Hang | Verzió |
|---|---|---:|---:|---:|---|---|---|---|---|---|
| Magyar | `news/1/4/` | 97581 | 89580 | 1/1 | `A7E4B92C01D86F35` | OK | OK | OK | hu | 4.0 · R7 |
| Angol | `news/2/4/` | 100000 | 100000 | 1/1 | `E9C271A6B40F853D` | OK | OK | OK | en-US | 4.0 · R7 |
| Német | `news/3/4/` | 250476 | 145868 | 1/1 | `B8F2D76A09C14E53` | OK | OK | OK | de | 4.0 · R7 |
| Francia | `news/4/4/` | 74780 | 74780 | 1/1 | `C6E19B4F82A70D35` | OK | OK | OK | fr-BE | 4.0 · R7 |
| Spanyol | `news/5/4/` | 54961 | 54961 | 1/1 | `9F4C8A2E71D6B035` | OK | OK | OK | es-419 | 4.0 · R7 |
| Olasz | `news/6/4/` | 94411 | 94411 | 1/1 | `4E8B19C7A20F63D5` | OK | OK | OK | it | 4.0 · R7 |
| Orosz | `news/7/4/` | 146261 | 146261 | 1/1 | `83E7C0B19A4D62F5` | OK | OK | OK | ru-CL | 4.0 · R7 |
| Japán | `news/8/4/` | 459040 | 459040 | 1/1 | `F7C2A91E40B68D35` | OK | OK | OK | ja | 4.0 · R7 |
| Latin | `news/9/4/` | 131267 | 131267 | 1/1 | `6BE93D1F8A04C752` | OK | OK | OK | la | 4.0 · R7 |
| Arab | `news/10/4/` | 294137 | 294137 | 1/1 | `D8B27F3C90A614E5` | OK | OK | OK | ar | 4.0 · R7 |
| Kínai | `news/11/4/` | 109837 | 109837 | 1/1 | `A7D3F9C082E64B15` | OK | OK | OK | cmn | 4.0 · R7 |
| Koreai | `news/12/4/` | 365013 | 365013 | 13/13 | `C7F39A0E62B84D15` | OK | OK | OK | ko | 4.0 · R7 |
| Héber | `news/13/4/` | 196227 | 196227 | 10/10 | `9D4F8B2C71A6E305` | OK | OK | OK | he | 4.0 · R7 |
| Perzsa | `news/14/4/` | 100183 | 100183 | 8/8 | `4B9D73E1A6C820F5` | OK | OK | OK | fa | 4.0 · R7 |
| Vietnámi | `news/15/4/` | 71810 | 71810 | 5/5 | `8F1D6A3C9B027E54` | OK | OK | OK | vi-VN-X-CENTRAL | 4.0 · R7 |
| Norvég (bokmål) | `news/16/4/` | 706203 | 706203 | 8/8 | `F7C2A91E6D084B35` | OK | OK | OK | nb | 4.0 · R7 |
| Lengyel | `news/17/4/` | 295903 | 295903 | 8/8 | `A5F9C2E713D84B60` | OK | OK | OK | pl | 4.0 · R7 |
| Brazíliai portugál | `news/18/4/` | 292698 | 292698 | 8/8 | `D0F6A2C91B784E35` | OK | OK | OK | pt-BR | 4.0 · R7 |
| Nepáli | `news/19/4/` | 100000 | 100000 | 8/8 | `B8F024D9A73C61E5` | OK | OK | OK | ne | 4.0 · R7 |

Mind a 79 szótárfájl változatlan. A 19 kiadás együtt 3 828 179 használható bejegyzést tartalmaz. Mind a 114 JavaScript-fájl szintaktikai vizsgálata sikerült. A 19 Program ID és a 133 tárolási azonosító az eredeti kóddal egyezik.

A brazil portugál kiadás első frissítési próbáján a második újratöltés túllépte a 30 másodperces időkorlátot. A konzolban nem volt JavaScript-hiba. Ugyanazon kód két elkülönített ismétlése sikerült, először 90, majd az eredeti 30 másodperces korláttal. Az egyszeri időtúllépés oka nem bizonyított. A végleges próbákban nem maradt ismert funkcionális hiba.

## Közös fájlok

A 19 példány minden sorban bájtról bájtra azonos.

| Fájl | SHA-256 |
|---|---|
| `style.css` | `cb5103a3ae2c5c26ca7140ca89b813d9b4cd070f01469615e3fc8eb6e2b2bbef` |
| `news.js` | `56f0be4a681eec34ae468809828aee565179fe1970d8eac28ea6e7b02c0858de` |
| `reading-state.js` | `231fdb6424b311c281b598e42aeb1bf26557782a7676a6e0f9a7b51cd5aa19da` |
| `pwa-install.js` | `7d56cd68b7ff59731d732d423b3a27065f1e96a484068aee94f6c6fd03a384f0` |
| `pwa-worker.js` | `6d956bf1ff845c0299df8f1be200983f03984fb6fb3464b038035a9e5c3149aa` |

## Megőrzött viselkedés

- A generátor egy adagban 12 cikket készít. A törzs 374 mondatból áll, mondatonként 5–18 véletlenül választott bejegyzéssel. A cím 68–170 bejegyzésből áll. Az írásjelek, az idézőjelek, a nagybetűsítés, a koreai írásjelkapcsolás és a japán, illetve kínai szóköz nélküli tördelés konfigurálható. A rögzített véletlenszám-sorozattal készült teljes cikkrekordok [SHA-256-listája](generated.sha256) a cím, a törzs, a kategória, az ábra és a szóhatárok egyezését is ellenőrzi.
- Az eredeti két megjelenéshez közös stíluslap tartozik. A konfiguráció adja meg a tipográfiát, a szövegirányt, a feliratokat, a keresési szabályokat és a hangválasztást. Az arab, a héber és a perzsa kiadás jobbról balra olvasható.
- Minden kiadás saját 1-es verziójú IndexedDB-adatbázist és egyetlen, változatlan nevű objektumtárat használ. A cikkek tömbben, a szópozíciók `{signature, positions}` alakban maradnak. A localStorage őrzi az olvasási sebességet, a számlálót és a `{query, top, article}` állapotot. A régi cikktömböt a program csak hiányzó IndexedDB-adat esetén importálja. A régi címhez tartozó szóindex továbbra is olvasható. Az eredeti rekordokat az import nem törli. Új tárolási kulcs nincs.
- A korábbi manifest-, ikon-, szótár- és service worker URL-ek megmaradtak. A külön dictionary és icons alkönyvtárak helyett az eredeti elérési utakat használjuk. Az angol kiadás régi, magyar feliratú manifest-aliasát az aktív angol manifesthez igazítottuk, azonos telepítési azonosítóval. A belső gyorsítótár-verzió `core-20261214-2`. A látható verzió javításkor változatlan marad. A közös fájlok jövőbeli módosításakor minden példányt együtt kell frissíteni, a service worker belső revízióját is beleértve.

## Ellenőrzések és korlátok

A tesztek Chromium 154 alatt, helyi HTTP-kiszolgálóval és elkülönített tesztprofilokkal futottak. A felhasználók valódi eszközadataihoz nem fértek hozzá. A vizsgált nézetek 1280 × 800, 375 × 812 és 390 × 844 képpontosak.

- A régi R7-ből induló próba valódi service worker frissítést és hálózat nélküli újranyitást végez. Ellenőrzi a keresést, a beállításokat, a névjegyet, a sebességet, a cikkmegnyitást, a lebegő gombot, a kiemelést, a mentett szópozíciót és az oldal elhagyásakor történő leállítást. A megosztásnál a teszt a Web Share API-nak átadott tartalmat vizsgálja. Külső címzettnek nem küld cikket.
- Mind az öt átfordulási határt vizsgáljuk. A 511-ről 512-re lépést valódi generálás is ellenőrzi. Az eredeti 13–19. kiadásban az első generálás után a cikkállapot mentése csak újratöltéskor aktiválódott. Az egységes kód már első indításkor aktiválja. A korábban el nem mentett állapot utólag nem rekonstruálható.
- A telepíthetőséget a Chromium normál ideiglenes profiljának DevTools ellenőrzése vizsgálja. Az inkognitóprofil önmagában kizárja a telepítést. Az operációs rendszer telepítési párbeszédablakát és fizikai készüléket nem teszteltünk.
- A Web Speech API tényleges indítási eseményét és megszakítását Speech Dispatcher és eSpeak NG segítségével vizsgáljuk. Az automatikus teszt hangtalan kimenetet használ, a hangminőségről nem ad eredményt.

## Ismétlés

A tároló gyökeréből futtatható Node.js, Python 3.12, Playwright és Chromium használatával. A frissítési teszthez a kiinduló commitnak elérhetőnek kell lennie a helyi Git-adatbázisban. A hangteszthez a Chromium által elérhető, nyelvhez illeszkedő rendszerhangok szükségesek. A Python-szkriptek argumentumként a kiadások sorszámait is elfogadják.

```sh
node news/r7-audit/verify.cjs
python -B news/r7-audit/legacy.py
python -B news/r7-audit/upgrade.py
python -B news/r7-audit/fresh.py
```
