# A 7.0 · R1 kiadások ellenőrzése

A [nyelvi katalógus](readme.html) első húsz nyelvéhez tartozik 7-es kiadás.
Minden nyelv a saját 6-os kiadásának szótárait, Morse-ábécéjét és nyelvi beállításait használja.
A közös számláló és az olvasássegítő referenciája az [1/7/news.js](1/7/news.js).

Az új oldal gomb és minden újonnan kiemelt szó eggyel növeli a főszámlálót.
Az első automatikus betöltés, az oldal visszaállítása, a szó következő sorba átnyúló része és ugyanazon szó folytatása nem növeli az értéket.
A főszámláló helyi tárhelyen marad meg, a cikkek és az utoljára számolt szó pozíciója az IndexedDB-ben.
Az öt kijelző jobbról balra 512, 16 384, 524 288, 16 777 216 és 536 870 912 értékenként fordul át és ad át egy egységet a következő helyi értéknek.

## Tesztek

A tároló gyökeréből, a [6-os kiadás tesztfüggőségeivel](BUILD-6.md) futtathatók.

```sh
NEWS_VERSION=7 node news/tests/news6.cjs
python news/tests/counter7.py
NEWS_VERSION=7 python news/tests/morse.py
```

- A Node.js teszt a korábbi verziókkal is összeveti az azonosítókat, a szótárakat a 6-oshoz hasonlítja, és ellenőrzi a Morse-jeleket és az offline fájllistákat.
- A számlálóteszt közös böngészőprofilban nyitja meg a húsz alkalmazást. Ellenőrzi a generálást, a szünetet és folytatást, az újratöltést, a lap újranyitását, a több sorba törő szót és az öt átfordulást.
- A Morse-teszt egy korábbi buildet szimulál, frissít, ellenőrzi az IndexedDB megőrzését, majd offline MP3-at készít és dekódol.
- A két közös teszt a NEWS_VERSION változó nélkül továbbra is a 6-os kiadásokat vizsgálja.

## Frissítés

Azonos alkalmazás frissítésekor tartsd meg a Program ID-t, az összes tárolókulcsot, a buildKey értékét és a manifest azonosítóját.
A [buildváltás lépéseit](BUILD-6.md) a megfelelő 7-es mappában végezd el, a verziószám 7.0 · R1 marad.
Az indexben és a service workerben azonos, új, véletlenszerű Build ID szerepeljen.
A gyorsítótár neve a service worker hatókörét és a Build ID-t is tartalmazza.
