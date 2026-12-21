# Numeric Dictionary 1.0

## 3. adatkiadás

- A korábbi 141 067 horgony megtartásával a 141 068–154 732 tartomány kiosztása, de és hu_aliases oszlopok, saját magyar–német offline indexek.

## 2. adatkiadás

- A kiválasztott gyakori fordítások előresorolása és 26 új pár hozzáadása 141 042 és 141 067 között. Az első adatkiadás összes horgonya változatlan.
- UTF-8 exportok, kereshető szóalakok, offline indexek, telepíthető magyar–angol alkalmazás és ellenőrző tesztek.

## 1. adatkiadás

- A News-szótárak leltára és az első 141 041 azonosító rögzítése a 752365645eae437a8e2d157aafd2984ad289a452 commitban.

## Tesztelés

A numeric_dictionary könyvtárban futtatható a `python3 test_data.py 752365645eae437a8e2d157aafd2984ad289a452` és a `sha256sum -c SHA256SUMS`. Az első parancs a kiadási adatokkal összeveti az azonosítókat, a nyelvi indexeket, a várólistákat és a statisztikákat. A hibatesztek törlést, átszámozást és ismételt kiosztást is megkísérelnek.

A `python3 test_browser.py` Python Playwright csomagot és Chromiumot igényel. A CHROMIUM környezeti változó a böngésző futtatható fájljára mutathat. A teszt ideiglenes helyi HTTP-kiszolgálót indít, majd az első betöltés után letiltja a hálózatot. A beszéd szövegét, nyelvét és sebességét teszteli szimulált beszédkimenettel. A fizikai hangot és a natív telepítést külön kell ellenőrizni.

A `node benchmark.cjs` a worker bináris keresését méri a két valódi indexen és egymillió mesterséges kulcson. Az alkalmazás memóriájában az összes index és szópár egyszerre van jelen. Nagyobb kiadások előtt mérni kell a célkészülékek memóriahasználatát.
