# AGENTS.md

Instrukcje dla agentów AI pracujących nad tym repo. Opis gry jest w [README.md](README.md), plany w [ROADMAP.md](ROADMAP.md),
historia zmian w [CHANGELOG.md](CHANGELOG.md), a wnioski z symulacji i testów w [FINDINGS.md](FINDINGS.md).

## Projekt

Stars to kosmiczna gra match-3. Zwykły HTML, CSS i JS na canvasie, bez frameworka, bundlera i zależności w przeglądarce.
Ten sam katalog `www/` trafia do APK na Androida (Capacitor 9) i na GitHub Pages.

- Pliki JS są zwykłymi skryptami, nie modułami ES, żeby gra działała też z `file://`. Nie dodawaj `import` ani `export`.
- `www/logic.js` to czysta logika planszy bez DOM i rysowania. W przeglądarce eksportuje `window.StarsLogic`, a w Node
  `module.exports`. Nowa logika gry trafia tutaj, żeby dało się ją testować w Node.
- `www/lang.js` wybiera język (polski albo angielski: z `progress.lang`, a bez wyboru z języka telefonu) i daje `tr('polski', 'English')`.
- `www/core.js` to rdzeń: stan (`S`), ekrany, dźwięk z WebAudio, animacje (tweeny na Promise) i rejestr trybów
  `Stars.modes`. Każdy tryb ma własny plik: `www/board.js` (match-3, poziomy, Infinity, Spin), `www/comet.js`,
  `www/binary.js` (Binary; stronę komputera w pojedynku rysuje `www/duel.js`, a gra za niego `duelOpponent` z `www/logic.js`). Rdzeń zajmuje się też zapisem postępu (`localStorage`, klucz `stars-progress-v1`).
  Zmiana kształtu zapisu musi czytać stare zapisy albo zmienić klucz.
- WebGL jest dodatkiem, bez niego wszystko rysuje rdzeń w 2D. `www/gl.js`: część wspólna, `www/glass.js`: panele, teksty i ikony,
  `www/menu3d.js`: niebo, menu, mapa i ramka gry, `www/modal3d.js`: okna, `www/board3d.js`: figury i efekty plansz. Nowa figura
  potrzebuje obu wersji, a HTML zostaje pod spodem i daje układ, teksty i dotyk.
- Ikony (`www/icons/`, `mipmap-*` i `splash.png` Androida) rysuje shaderem gwiazdy `python3 tools/make-icons.py`. Nie edytuj ich ręcznie.
- `store/` to opis i obrazy do Google Play. Po zmianie wyglądu albo trybów popraw `store/opis.md` i uruchom `python3 tools/make-store.py`
  i `python3 tools/make-store.py en` (angielskie zrzuty w `store/en/`).
- Do debugowania w przeglądarce służy `window.__starsDebug()`, który zwraca stan gry (plansza, wynik, ruchy, `L` = logika).

## Język

Gra jest po polsku i po angielsku. Każdy tekst dla gracza ma obie wersje obok siebie: w JS `tr('polski', 'English')`, w `www/index.html`
para `<span lang="pl">…</span><span lang="en">…</span>` (atrybuty: `data-en`), odmiana po liczbie przez `plural` z formami obu języków.
Polskich resztek w angielskiej grze szukają `tools/browser-test.py` i `tools/end-screens-test.py`.

README, ROADMAP, CHANGELOG, FINDINGS i komunikaty commitów są po polsku. Komentarze w kodzie, identyfikatory i skille agentów (`.github/skills/`, w `.claude/skills` jako dowiązanie) są po angielsku.

## Polecenia

```bash
npm run serve          # gra na http://localhost:8080
npm run balance        # symulacja: jak często losowy gracz przechodzi każdy poziom
npm run apk            # buduje stars-debug.apk (Android SDK + JDK 21)
npm run aab            # buduje stars-release.aab do Google Play (klucz z android/keystore.properties, poza repo)
npm run install-phone  # adb install na podłączony telefon
```

Repo nie ma frameworka testów. Logikę trybu Binary sprawdza `node tools/binary-test.js` (czyta `www/logic.js`),
a poziomy komputera w pojedynku `node tools/duel-sim.js`. Comet bez końca, sekundy za kaskady i dosypywanie gwiazd sprawdza
`node tools/comet-test.js`, plansze na starcie poziomu `node tools/board-test.js`, kod do przenoszenia zapisu `node tools/save-test.js`, wyzwanie dnia `node tools/daily-test.js`, zapis w tle, błędy serwera, wolny ekran, angielskie teksty i celowanie w Comet
`python3 tools/browser-test.py` (Playwright, ok. 10 s), a okna końca gry w każdym trybie `python3 tools/end-screens-test.py` (Playwright, ok. 20 s).
Resztę logiki sprawdzaj skryptem w Node, który wczytuje `www/logic.js`. Grę sprawdzaj w przeglądarce
na wąskim, pionowym ekranie, bo to gra na telefon.

## Zasady przy zmianach

- **Zapis:** nowe pole postępu dopisz też do `cleanSave` w `www/logic.js`, bo inaczej zginie przy przenoszeniu kodem.
- **Prywatność:** gra niczego nie wysyła. Zanim zacznie (np. ranking), zmień `www/privacy.html` i ankietę „Bezpieczeństwo danych” w Google Play.
- **Service worker:** po każdej zmianie plików w `www/` podbij `VERSION` w `www/sw.js` i ten sam numer na dole okna
  „Jak grać” w `www/index.html` (zgodność sprawdza `node tools/save-test.js`). Nowy plik, który ma działać offline,
  dopisz do listy `FILES`.
- **Pomoc w grze:** zmiana zasad, przycisku albo ustawienia wymaga poprawki w oknie „Jak grać” (`#howto` w `www/index.html`),
  w oknie przed grą (`intro()` w pliku trybu), w obu językach, i w README.
- **Balans:** po zmianie punktacji, `levelConfig` albo liczby ruchów uruchom `npm run balance` i podaj wyniki.
- **Changelog i wnioski:** każdą zmianę widoczną dla gracza dopisz do `CHANGELOG.md`. To, czego nauczyła symulacja albo test
  (zasada, która nie działała, liczby z balansu), dopisz do `FINDINGS.md`.
- **Wyzwanie dnia:** losowania w match-3 idą przez `S.rng`, nie `Math.random`. Zmiana ich kolejności albo zasad tury zmienia
  dzisiejszą planszę i musi być taka sama w `replayInfinity` (`www/logic.js`); pilnuje tego `tools/browser-test.py`.
- **Dotyk:** `#board` i `#game` mają `touch-action: none`. Bez tego przeciąganie na Androidzie nie zamienia gwiazd.
- **Wersja APK** bierze się z `VERSION` w `www/sw.js` (`android/app/build.gradle`), więc nie zmieniaj jej osobno ani formatu `stars-vN`.
- **Android:** po zmianie w `www/` uruchom `npm run sync` przed budowaniem. Nie edytuj
  `android/app/src/main/assets/public/`, bo to kopia generowana z `www/`.
- **Pliki generowane** (`*.apk`, `*.aab`, katalogi build Androida, `node_modules/`) są w `.gitignore` i nie trafiają do repo.

## Git

- Push na `main` publikuje grę na https://4dr14n82.github.io/Stars/ (`.github/workflows/pages.yml`, dopisuje do adresów skryptów
  i stylów `?v=<commit>`, żeby przeglądarka nie mieszała starych plików z nowymi). Najpierw uruchamia testy w Node: gdy nie przejdą, strona się nie zmienia. Nie pushuj bez prośby.
- Commity w tym repo mają adres noreply GitHuba (lokalne `user.email`). Nie zmieniaj go i nie commituj z innym adresem.
