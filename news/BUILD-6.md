# A 6.0 R1 kiadások karbantartása

Minden belső módosításkor minden érintett `news/<szám>/6/` alkalmazás külön, új Build ID-t kap. Ez a szöveg, az ikon és a gyorsítótárazott fájlok módosítására is vonatkozik. A verzió marad 6.0 R1.

1. Alkalmazásonként külön futtasd az `openssl rand -hex 8` parancsot. Legalább 16 véletlenszerű hexadecimális számjegyet használj. Korábbi azonosítót ne használj újra.
2. Az `index.html` fájlban cseréld a régi Build ID összes előfordulását (a `news-build` metaelem, a Névjegy és a szkriptek `core` paraméterei). A `time` elemben a gépi és a látható dátum is a build napját mutassa.
3. A `sw.js` fájlban a `configureNewsWorker` utolsó argumentuma ugyanez az új azonosító legyen. Tartsd naprakészen az offline fájllistát. Az összetartozó változtatásokat együtt tedd közzé.
4. A Program ID, a meglévő tárolókulcsok, az adatbázis és az objektumtár neve maradjon változatlan. Minden új kulcshoz külön generálj legalább 16 véletlenszerű hexadecimális számjegyet. A `buildKey` az egymást követő kiadások között állandó.
5. Az MP3 és a Névjegy mindig az éppen betöltött dokumentum azonosítóját használja. A szerverről lekért érték csak az elérhető frissítést azonosítja.

## Ellenőrzés a tároló gyökeréből

- `node news/tests/news6.cjs` (Node.js 20 vagy újabb) ellenőrzi a bővített azonosítókészletet, a szintaxist, a szótárakat, a karakterlefedettséget és a Morse-jel előállítását. Az összehasonlításhoz az előző verziók fájljai is szükségesek.
- `python news/tests/morse.py` futtatja a böngészős tesztet. Egyedi kiadásokhoz például `python news/tests/morse.py 1 11 37`. Szükséges a Python 3, a Playwright, a Mutagen, a Pillow, az FFmpeg és a Chromium a `/usr/bin/chromium` útvonalon.
- A helyi HTTP-szerver először egy tesztazonosítót, majd a tényleges buildet szolgálja ki. A teszt ellenőrzi az újratöltés védelmét, a Service Worker cseréjét, az IndexedDB-ben tárolt cikkeket, a Morse-beállításokat, az offline exportot, a dekódolást és az ID3v2.3 mezőket. A 256 MiB-os próba ismételt hangblokkokból összeállított Blob címkézése előtti és utáni JavaScript-memóriahasználatot hasonlít össze. A böngésző teljes folyamatmemóriáját és a pillanatnyi csúcsértéket nem méri.
