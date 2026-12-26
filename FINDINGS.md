# Wnioski

Co wyszło z symulacji i testów przy kolejnych zmianach. Przydaje się przed strojeniem trudności albo dodawaniem nowych zasad.
Historia zmian jest w [CHANGELOG.md](CHANGELOG.md).

Liczby pochodzą z `npm run balance` (200 gier na poziom dla gracza losowego, 100 dla celującego, 7 klas gwiazd), chyba że
napisano inaczej. Gracz losowy wykonuje dowolny poprawny ruch. Gracz celujący sprawdza każdy ruch jeden krok do przodu
i wybiera ten, który najbardziej rani czarne karły, a potem daje najwięcej punktów.

## Balans

### Gracz losowy nie wystarcza do oceny poziomów z przeszkodami

Na poziomach 1–30 gracz losowy dobrze pokazywał trudność. Przy czarnych karłach przechodzi prawie nigdy, bo nie celuje
w karły, więc jego wynik nic nie mówi. Dlatego `tools/balance.js` ma drugiego, celującego gracza. Człowiek gra zwykle gdzieś
między nimi, bliżej celującego.

Obecna krzywa (gracz losowy / celujący):

| Poziomy | Zdawalność |
|---|---|
| 1–9 | 85–98% / ~100% |
| 10–20 | 30–85% / 90–99% |
| 21–30 | 25–35% / 80–90% |
| 31–36 (2 karły) | ~30% / ~75% |
| 43–48 (4 karły) | ~15% / ~57% |
| 55–60 (6 karłów) | ~7% / ~38% |

### Czarny karzeł rozbijany tylko bonusami był niegrywalny

Pierwotny plan (roadmapa): karzeł pęka tylko od wybuchu gwiazdy neutronowej (2 trafienia), promień pulsara go nie rusza.
Symulacja, 150 gier na ustawienie, gracz celujący (losowy w nawiasie):

| Zasada | 2 karły, 20 ruchów | 4 karły | 6 karłów |
|---|---|---|---|
| tylko gwiazda neutronowa (plan) | 0–1% | 0% | 0% |
| + promień pulsara też trafia | 1% | 0% | 0% |
| 1 trafienie zamiast 2 | 1% | 0% | 0% |
| **+ dopasowanie obok trafia** (wybrane) | **80%** (47%) | 55% (19%) | 43% (9%) |

Gwiazdy neutronowe (układ L lub T) powstają za rzadko, a do tego muszą wybuchnąć tuż obok karła. Nawet 1 karzeł w 28 ruchach
gracz losowy rozbijał w ~1% gier. Tylko dopasowanie obok robi z karła grywalną przeszkodę. Wniosek dla planet i kolejnych
przeszkód: każdą nową zasadę „tylko bonus” najpierw sprawdzić symulacją.

### Poziomy na czas z karłami były za łatwe przy 4 s na ruch

Czas poziomu to budżet ruchów razy 4 s (60–90 s), a cel punktowy zakłada 1 ruch na 3 s. Na poziomach bez przeszkód cel rośnie
razem z czasem, więc zdawalność zgadza się z poziomami na ruchy. Na poziomach z karłami liczba karłów zostaje, a ruchów
przybywa: gracz celujący przechodził poziomy 44–60 na czas w ~70%, a sąsiednie na ruchy w ~50%. Po zmianie na 3 s na ruch
dla poziomów z karłami (60–65 s) obie grupy są równe.

Do sprawdzenia na ludziach: założenie 1 ruch na 3 s (sam czas myślenia, animacje nie liczą się do zegara). Jeśli poziomy
na czas okażą się za trudne, główne pokrętło to `SECONDS_PER_MOVE` w `www/logic.js`.

### Brak ruchów zdarza się często, a z karłami bardzo często

Gry, w których przynajmniej raz zabrakło możliwego ruchu (losowy / celujący): poziomy 21–30 ok. 10–15%, poziomy 31–48
15–25%, poziomy 49–60 25–37%. Karły zajmują pola, na których mogłyby powstać ruchy.

Płatne tasowanie (−2 ruchy, od poziomu 21) obniża zdawalność tylko o kilka punktów procentowych, np. poziomy 55–60 u gracza
celującego z ~42% do ~38%. Roadmapa przewidywała podniesienie kosztu do 3 ruchów, gdyby poziomy były za łatwe; nie są.
Okno „Brak ruchów” będzie się jednak pokazywać w co trzeciej grze na końcowych poziomach. Warto sprawdzić, czy to nie irytuje.

### Podpowiedź za darmo przy zerowym wyniku

Zasada „wynik nie spada poniżej zera” sprawiała, że na początku poziomu (0 punktów) podpowiedź była darmowa.
Teraz przycisk jest nieaktywny poniżej 50 punktów (w trybie nieskończonym: poniżej 50 punktów w bieżącej fali).

### Tryb nieskończony

300 gier losowych i 100 celujących: gracz losowy dochodzi zwykle do fali 4 (10% do 3, 10% do 6), celujący do fali 7–8
(10% do 4, 10% do 11, najlepiej 13–14). Rekord jest więc do pobicia, ale nie rośnie bez końca, bo od fali 3 dochodzą karły.

### Tryb Twist: obrót bloku 2×2 punktuje jak zamiana

Pierwsza wersja zakładała, że obrót czterech gwiazd łatwiej daje linie, więc fale miały wyższy cel (700, +150 na falę).
Symulacja pokazała, że losowy obrót daje średnio ~65 pkt na ruch, a losowa zamiana ~63 (7 klas). Przy wyższych celach
gracz losowy dochodził do fali 3, celujący do 6, czyli wyraźnie gorzej niż w Nieskończoności. Z tymi samymi celami
co Nieskończoność (300 gier losowych, 100 celujących): losowy fala 4 (10% do 3, 10% do 6), celujący fala 7
(10% do 4, 10% do 11, najlepiej 13), prawie tak samo jak w Nieskończoności (4 i 8).

### Planety: dużo łatwiejsze od karłów, więc mniej ruchów i rosnący cel

Planeta pęka od 1 trafienia, a pulsar ją zbija, więc poziom z 4 planetami (18 ruchów, cel jak na karłach,
trudność 0,8) gracz celujący przechodzi w ~80% gier, losowy w ~40%. Dla porównania poziomy 55–60 z 6 karłami:
~38% i ~7%. Pierwsza wersja (do 10 planet i 4 karłów, 2 dodatkowe ruchy za karła) zostawała łatwa do końca
(~45–50% na poziomie 99), a brak ruchów zdarzał się w 50–60% gier, bo 14 przeszkód zajmuje dużo pól.

Obecnie: do 8 planet i 3 karłów, ruchy = 16 + pół ruchu na planetę + 1 na karła, trudność 0,8 + 0,008 na poziom.
Gracz celujący (100 gier): 61–70 ~75–83%, 71–80 ~55–75%, 81–90 ~45–65%, 91–99 ~37–53%; losowy 30–45% →
3–13%. Brak ruchów: 61–70 10–24%, 91–99 35–47%, czyli nieco częściej niż na 49–60 (25–37%).

### Poziomy 100–199: rozdziały zamiast dalszego wzrostu

Przedłużenie krzywej z poziomów 61–99 nie wchodzi w grę: klas gwiazd nie przybywa, a cel rosnący o 0,008 na poziom
dałby na poziomie 199 trudność ~1,9, czyli poziomy nie do przejścia. Rozdziały po 10 poziomów z jednym motywem
mają piłokształtną krzywą: trudność = podstawa motywu + krok na poziom w rozdziale + 0,025 na rozdział.

Rozdziały „wysoki cel, bez przeszkód” z krokiem 0,02 jak pozostałe nie trudniały wcale (~50% przez cały rozdział),
bo sam cel punktowy mniej zależy od trudności niż cel z przeszkodami. Potrzebują kroku 0,04 i podstawy 1,4. Gracz losowy
przechodzi je tylko w 1–9% gier, więc to rozdziały dla gracza, który celuje w bonusy. Pierwsza wersja z przyrostem
0,01 na rozdział nie dawała różnicy między rozdziałami (planety 180–189 wyszły łatwiejsze niż 100–109, w granicach szumu).

Gracz celujący (100 gier na poziom), od pierwszego do ostatniego poziomu rozdziału: planety 100–109 75→53%,
140–149 74→47%, 180–189 69→47%; karły 110–119 61→41%, 150–159 64→43%; wysoki cel 120–129 60→40%, 160–169 48→21%;
mieszane 130–139 66→49%, 170–179 48→28%, 190–199 47→36%. Brak ruchów: 6–18% w rozdziałach bez przeszkód,
17–38% w pozostałych.

### Comet: gracz losowy nie mówi nic, gracz celujący bez błędu za dużo

W bubble shooterze losowy kąt prawie nigdy nie czyści planszy (0–34% na poziomach 1–10, 0% od 15), a gracz, który
sprawdza 61 kątów i obie gwiazdy w wyrzutni i trafia idealnie, przechodzi prawie wszystko (60–100%). Dlatego miarą
jest „celujący z błędem”: ten sam wybór, ale kąt odchylony losowo o ~2° (odchylenie standardowe 0,035 rad), jak przy
celowaniu palcem. Jego zdawalność: poziomy 1–10 100%, 11–19 82–100%, 20–30 23–92% (60 gier na poziom).
Poziomy mają stały, losowany z ziarna układ, więc trudność skacze (np. 29: 23%, 30: 62%); słabsze ziarno
można podmienić w `cometLevelConfig`.

Próg trzech gwiazdek 0,62 strzału na gwiazdę na starcie dawał 3★ w ~90% gier na początku, więc jest 0,5
(celujący z błędem potrzebuje na początku ~0,4, przy 6 klasach ~0,6–0,7). Z progiem 0,5 trzy gwiazdki ma
57–97% jego wygranych gier na poziomach 1–10 i 2–78% na 11–30, czyli są nagrodą za dobre strzały, a nie standardem.

### Comet 31–99: kalibracja krzywej trudności (2026-12-17)

Krzywą dla poziomów 31–99 kalibrowano symulatorem „celujący z błędem" (`tools/balance.js`, te same ziarna
układów `n*7919+13`). Cel: poziom 31 w pasmie 60–75% zdawalności, poziom 99 w 30–40%, nigdzie poniżej 10%.

- Trudność zależy głównie od ziarna układu, nie od liczby karłów: sąsiedzi różnią się o 30–40 pkt proc.
  (56 przy 4 karłach: 7,5% w 80 grach, przy 2: 35%). Bez celowych wcieć (łatwiejszy poziom pośród trudnych:
  56, 63, 69, 73–75, 83, 88, 90, 92–95) były poziomy nie do przejścia.
- Sufit jest silniejszym regulatorem niż karły: poziom 99 przy sufcie co 6 strzałów i 6 karłach ≈ 50%,
  a co 5 i 7 karłów ≈ 37,5%.
- Dwa poziomy (64: 22,5%, 77: 18,8%) to twarde dziury ziarna — każdy tańszy regulator zmierzony tam gorzej,
  więc zostały jako najlepsze możliwe.
- Walidacja dwuetapowa: 60–80 gier na poziom daje 95% przedział ufności ±10 pkt proc., za mało by decydować
  o przynależności do pasm. Eksploracja 60–80 gier, potem 320 gier (±5 pkt proc.) na kotwice (31, 99)
  i każdy poziom poza pasmem. Wynik: 31 = 70,3% ±5,0; 99 = 37,5% ±5,3; najniższy poziom 18,8% (77).

### Spin: te same cele co poziomy 1–30

Losowy obrót bloku daje ~65 pkt na ruch, losowa zamiana ~63, więc poziomy Spin używają celów z `levelConfig`
(`SPIN_TARGET = 1`). Zdawalność prawie taka sama jak na poziomach 1–30: Spin 21–30 losowy 27–40%, celujący 77–89%
(zwykłe 21–30: 23–37% i 84–95%). Brak ruchów w Spin od 7 klas (poziom 9) zdarza się w 20–30% gier, a na poziomach
na czas w 30–39%, czyli częściej niż przy zamianie, bo obrotów jest mniej niż zamian. Do 20 tasowanie jest darmowe.

### Spin 31–99: kalibracja pod obrót (2026-12-17)

Konfiguracje odziedziczone po głównym trybie wyszły w Spinie o 5–15 pkt proc. trudniejsze (blok z przeszkodą
w ogóle się nie obraca), a rampa karłów 31–60 załamywała się do 25% zdawalności. Krzywą 31–99 strojono w
osobnym symulatorze z podziałem na rdzenie (kopia pętli z `tools/balance.js` z ziarnem na grę; kontrola:
600 gier identycznych bit w bit z narzędziem repo). Cel: poziom 31 w 75–85%, poziom 99 w 33–43%, nigdzie
poniżej 25% i bez skoku trudności na granicy planet (60→61).

- Ruch to główny regulator: ~+2 pkt proc. na ruch na poziomach z karłami. Planeta waży ~−6 pkt proc.,
  karzeł ~−10 pkt proc. (przy 26 ruchach: 2 karły 77% / 3: 67% / 4: 58%).
- `difficulty` na poziomach z karłami jest prawie bezużyteczne (0,8→0,72 = +0,9 pkt proc., szum) — te poziomy
  kończą się zablokowaną planszą, nie za wysokim celem. Działa dopiero na planetach i ogonie, jako drobna strojenie.
- Poziomy parzyste (na czas) przycinają liczbę ruchów do {20, 21, 23, 25, 26, 28, 30}; nieparzyste przyjmują
  dowolną — dlatego poziom 31 dostał 27 ruchów jako bufor nad 30.
- Pojedynczy poziom skacze ±8 pkt proc. między runami przy tych samych ustawieniach (99 zmierzony 31–42%).
  Decydować trzeba średnimi segmentów (5–10 poziomów) i potwierdzać 320+ gier na poziom; „dziury" gasi się
  większą liczbą gier i sumowaniem runów, nie kolejnymi zmianami konfiguracji (dwa runy zmarnowane na pościg
  za szumem).
- Na bardzo twardym ogonie (91–99, ~70% zablokowanych planszy) dodatkowe ruchy się kumulują: +1 ruch = +9 pkt
  proc. zamiast ~+2.
- Wynik (320 gier na poziom, gracz celujący): 31 = 81%, 55–60 ≈ 55%, 61 = 56% (+1,5 pkt proc./poziom, bez skoku),
  70 = 60%, 99 = 42,5% (suma trzech runów ~38 ± 2), najniższy poziom 32,8%. Poziomów 1–30 nie zmieniano —
  ich krzywa (100%→85%) była zdrowa. Gracz losowy pada poniżej 25% dopiero od 91; to casual twardo w ogonie.

### „Brak ruchów” na 91–99: gwarancja jednego ruchu pogarszała sprawę (2026-12-22)

Dosypywane gwiazdy losuje się od nowa, gdy plansza zostałaby bez ruchu (`keepMoves`, `gravity` w `www/logic.js`). Okno znika
już przy gwarancji jednego ruchu, ale zdawalność spada: na prawie martwej planszy gracz ma mało do wyboru, a płatne tasowanie
(−2 ruchy) dawało mu świeżą planszę. Gracz celujący, poziomy 91–99, 300 gier na poziom (na ruchy / na czas):

| Gwarantowane ruchy | Zdawalność | Gry z brakiem ruchów |
|---|---|---|
| brak (dotąd) | 44% / 53% | 34% / 40% |
| 1 | 38% / 46% | 0% |
| 3 | 34% / 48% | 0% |
| 5 | 40% / 54% | 0% |
| **6** (wybrane) | **45% / 55%** | 0% |

W 1000 gier na poziom: 45% / 54% bez gwarancji, 43% / 55% z sześcioma ruchami, więc celów i ruchów nie trzeba było zmieniać.
(Kolumna „na czas” już z sekundami za kaskady, ale bez krótszego startu.)

**Spin 91–99.** Ta sama zasada z obrotami usuwa okno (z ok. 70% do ok. 1% gier), ale tu kosztuje więcej. Gracz celujący,
na ruchy / na czas: bez gwarancji 40% / 45%, 1 obrót 28% / 36%, 4 obroty 31% / 41%, 6 obrotów 34% / 46%. Poziomy na czas
wychodzą więc na zero, a poziomom na ruchy trzeba było dołożyć ruchów przy tym samym celu: +2 dają 36%, +4 42% (wybrane),
+5 44%, +6 45%. Obniżenie celu o 7% przy +2 ruchach daje 39%, więc też by wystarczyło.
Przy 1000 gier na wariant +2 wyglądało na 41%, a 2500 gier pokazało 36%: różnic rzędu 3–5 pkt proc. nie da się rozstrzygać na
małej próbie.

**Spin 81–90 (2026-12-25).** Ta sama zasada, gracz celujący, 5 poziomów po 1500 gier na wariant. Poziomy na ruchy: bez gwarancji
47% (brak ruchów w 59% gier), 6 obrotów 44%, +1 ruch 45%, **+2 ruchy 47% (wybrane)**, +3 50%, +4 51%. Na czas: 48% bez gwarancji
(brak ruchów w 60%), 50% z sześcioma obrotami, więc zegar został. Okno znika prawie całkiem (najwyżej 0,2% gier). Krzywa
dalej opada łagodnie: 76–80 ok. 53%, 81–90 ok. 49%, 91–94 ok. 42%.

**Spin 61–80 (2026-12-25).** Poziomy 77 i 79, po 8000 gier na wariant: bez gwarancji 52% (brak ruchów w 45% gier),
6 obrotów i +1 ruch 50,5%, **+2 ruchy 53% (wybrane)**. Na czas (76, 78, 80, po 1000 gier): 55% bez gwarancji, 57% z nią, zegar został.
Poziomy 61–75 bez gwarancji, po 1000 gier: brak ruchów w 38–45% gier, także na 61–70, gdzie są same planety. Gracz celujący wygrywa
52–61%. Z gwarancją 6 obrotów okno znika i tam: na czas zdawalność zostaje (59% i 60%), na ruchy spada o ok. 3 pkt proc.,
z +1 ruchem o ok. 1, a z +2 rośnie o ok. 1,5 (wybrane, żeby zasada była
ta sama od 61 do 90).

**Spin 31–60 (2026-12-25).** Same czarne karły, brak ruchów w 33–57% gier. Poziomy na ruchy, gracz celujący, 700–1200 gier na poziom:

| Poziomy | bez gwarancji | 6 obrotów | +2 ruchy | +3 | **+4 (wybrane)** | +5 |
|---|---|---|---|---|---|---|
| 31–35 | 80–81% | 77% | 78% | 78% | **79%** | 82% |
| 37–43 | 66–70% | 60% | 65% | 66% | **68%** | 70% |
| 45–49 | 58% | 53% | 55% | 58% | **58%** | 59% |
| 51–59 | 55–57% | 51% | 54% | 55% | **56%** | 58% |

Karły bez gwarancji zyskiwały najwięcej na płatnym tasowaniu, dlatego tu trzeba +4, a przy planetach wystarcza +2. Na czas
gwarancja kosztuje 0–3 pkt proc., więc zegar został.

### Sekundy za kaskady: +8 punktów procentowych, więc zegar startuje niżej (2026-12-22)

1 s za krok kaskady i 1 s za wybuch bonusu (najwyżej 3 s za ruch) podniosły zdawalność poziomów na czas u gracza celującego
o ok. 8 pkt proc. ponad sąsiednie poziomy na ruchy. Start niższy o 5 s zostawia średnio ok. 3–4 pkt proc. różnicy, o 10 s robi
je już trudniejszymi (losowy na 21–30: 26%). Wyjątek to rozdziały „wysoki cel”: gra się tam pod bonusy, więc z −5 s było 63% na
czas wobec 46% na ruchy (120–129) i 59% wobec 38% (160–169). Dopiero −15 s je wyrównuje (46/48% i 41/41%).
Symulacja liczy teraz poziomy na czas w sekundach, a nie w przeliczonych ruchach; `NO_TIME_BONUS=1` wyłącza dodatkowe sekundy.

### Comet bez końca: długość gry i pulsar w pustym rzędzie (2026-12-22)

`npm run balance -- comet endless`, celujący z błędem ~2°: mediana 104–118 strzałów (10% gier poniżej 77–88), 31–37 rzędów,
6–8 tys. punktów, na grę ok. 6 pulsarów, 1–2 czarne dziury i 3 wyczyszczone plansze. Z błędem ~4° gra trwa niewiele krócej
(89–105 strzałów), więc tryb nie karze mocno za niedokładne celowanie palcem.

Pierwsza zasada pulsara (czyści rząd, w którym się zatrzymał) w symulacji wyglądała dobrze, bo symulowany gracz wybierał
kąty, które coś dają. Test w przeglądarce strzelił prosto w górę i pulsar nie zrobił nic: przykleił się pod gwiazdami, w pustym rzędzie.
Teraz wiązka czyści rząd trafionej gwiazdy.

### Oszukiwanie przez wyjście z planszy

Przegląd, co daje wyjście albo pauza (2026-12-14):
- Poziomy na czas: zegar stoi przy otwartym oknie, a plansza była widoczna pod rozmytym tłem (`blur(3px)` wystarcza,
  żeby rozpoznać gwiazdy). „Wróć” → „Zostań” dawało nieograniczony czas. Poprawione zasłonięciem planszy.
- Restart poziomu nic nie kosztuje, ale przegrana też nie (nie ma żyć, przeniesione bonusy wracają), więc wyjście
  nie daje więcej niż przegrana. Bez rankingu nie warto tego ograniczać.
- Infinity / Spin bez końca: wyjście zapisuje wynik jak koniec gry, nic nie daje.
- Zapis w `localStorage` jest edytowalny. Bez znaczenia, dopóki nie ma rankingu online (plan w ROADMAP).

## Testy i narzędzia

- **Test okien końca gry (2026-12-22).** `python3 tools/end-screens-test.py` rozgrywa w Chromium ostatni ruch każdego trybu
  (23 przypadki) na zapisie z imieniem i bez; `--save backups/…` używa prawdziwego zapisu. Na kopii gry z usuniętym `escapeHtml` pada
  8 przypadków z imieniem (wygrane i rekordy) i żaden bez imienia, czyli łapie dokładnie ten błąd, który przeszedł wcześniej.
  Przypadki idą równolegle: ok. 20 s zamiast ponad 2 minut.
- **Binary (do v20 „Supernowa”): logika testowana w Node od pierwszego dnia (2026-12-17).** Czysta logika trybu
  (pary, kolizje, obrót z kopniakami, grawitacja, grupowanie) od razu trafiła do `www/logic.js`,
  więc testy dało pisać bez przeglądarki: `node tools/binary-test.js`, 89 asercji, w tym determinizm
  z ziarna `mulberry32`. Późniejsza zmiana „pary z dwóch różnych klas" objęła tylko `binaryPair`,
  `binaryLock` i testy — reszta logiki bez zmian.
- **Pojedynek: poziomy komputera w symulacji (2026-12-20).** `node tools/duel-sim.js` puszcza przeciw sobie dwóch komputerowych
  graczy tym samym kodem, którego używa gra (po 30 gier). Średni wygrywa z łatwym 100%, trudny ze średnim 100%, a równe poziomy
  37–57%. Mediana długości: 96 s (trudny z łatwym) do 301 s (średni ze średnim), bez remisów. To porównuje poziomy między sobą;
  jak trudne są dla człowieka, trzeba sprawdzić w grze.
- **Testy w przeglądarce na pustym zapisie przeoczyły błąd (2026-12-22).** Po podziale na pliki trybów `www/board.js`
  używał `escapeHtml`, ale nie brał go z `Stars`. Wywołanie jest tylko w oknie wygranej i rekordu, gdy gracz ma imię,
  więc na świeżym zapisie wszystko działało. U gracza wyjątek w `endTurn` zostawiał `S.over = true` bez okna:
  plansza i zegar stawały. Wyszło to dopiero po wczytaniu w Playwright kopii zapisu z telefonu (`backups/`).
  Testy okien końca gry warto robić na prawdziwym zapisie, z imieniem.
- **Zielone testy logiki nie wystarczyły (2026-12-20).** 66 asercji przechodziło, a w grze połówka pary wisiała nad
  pustką (grawitacja ruszała dopiero po wyczyszczeniu grupy) i gra nie czekała na animację spadania (`await` na
  tablicy obietnic nie czeka, trzeba `Promise.all`). Kaskada w `www/binary.js` powtarza kroki `binaryResolve` z animacją,
  więc zmianę kolejności trzeba robić w obu miejscach i sprawdzać w przeglądarce.
- **Losowanie pary „przesuń o 1, gdy klasy równe” nie jest równe:** sąsiednie klasy wypadały w ok. 19% par, pozostałe
  w ok. 12%. Druga klasa losowana z pozostałych `n − 1` daje równe szanse.
- **Klawiaturę testuje się syntetycznym `KeyboardEvent`** (`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))`):
  gra nasłuchuje `keydown` na `window`, więc wystarczy wywołanie z skryptu testowego, bez fokusu.
  W syntetycznych testach przeglądarki komunikat `navigator.vibrate` w konsoli („user hasn't
  tapped") jest nieistotny — po prawdziwym dotyku wibracje działają.
- **Stan planszy na żądanie:** `window.__starsDebug().L` to ten sam obiekt logiki, którego używa gra. Podmiana np.
  `L.findPossibleMove` na jedno wywołanie pozwala wymusić „brak ruchów” bez kodu testowego w grze. Funkcje wewnątrz
  `logic.js` (np. `shuffle`) wołają swoje lokalne wersje, więc dalej działają.
- **Przeglądarka:** testy w Chromium bez okna (Playwright w Pythonie) na ekranie 390×844, ze zrzutami. Stary zapis bez nowych
  pól (`infinity`) wczytuje się poprawnie, bo `loadProgress` uzupełnia brakujące pola wartościami domyślnymi.
- **Telefon:** `adb` nie jest w `PATH` (`~/Android/Sdk/platform-tools/adb`). Po podłączeniu telefon bywa `unauthorized`,
  dopóki ktoś nie zaakceptuje na nim debugowania USB. Gradle buduje APK w niecałą sekundę; zawartość warto sprawdzić
  (`unzip -p stars-debug.apk assets/public/game.js | grep …`), czy na pewno ma nowy kod.
- **WebGL na planszy (2026-12-22):** tryby dalej rysują przez kontekst 2D, a `board3d.js` raz na klatkę maluje po jednym kafelku
  każdej figury i kopiuje je do zwykłego canvasa. Rysowanie wiele razy bierze się z tej kopii, więc koszt nie rośnie z liczbą gwiazd,
  a kolejność rysowania, przezroczystość i przycinanie zostają bez zmian. Gotowa plansza idzie potem jako tekstura przez efekty.
- **Szum w shaderze:** hash z samego iloczynu współrzędnych dawał lustrzane wzory („twarze”) na kulach. Pomógł hash z mieszaniem
  osi (`dot(p, p.zyx + 31.32)`).
- **WebGL na telefonie (Xperia 1 II, 2026-12-22):** v37 trzyma 60 kl./s w menu, na mapie, w oknie, na planszy i przy 4 promieniach,
  4 falach i 160 iskrach naraz; najdłuższa klatka 17 ms, rozdzielczość 2,5. Zużycia baterii nie zmierzono.
- **Optymalizacja WebGL:** szum 3D czytany z tekstury 256×256 (jeden odczyt zamiast ośmiu hashy na piksel), chmury 10 razy
  na sekundę w 1/4 rozdzielczości, figury 30 razy na sekundę, niebo za otwartym oknem co drugą klatkę, bez pytania GPU w trakcie
  klatki. Rozdzielczość spada, gdy klatki są za długie przez ponad sekundę, i nie wraca, żeby nie skakała. Zysku z pojedynczych
  zmian nie mierzono, bo telefon miał 60 kl./s już wcześniej w menu.
- **Stare pliki po publikacji (2026-12-22):** GitHub Pages wysyła `max-age=600`, a `fetch()` w service workerze korzysta z pamięci
  HTTP. Przez 10 minut po wydaniu nowy `index.html` działał ze starym `core.js` i WebGL się nie włączał. Samo `cache: 'no-cache'`
  w workerze nie pomogło (próba z podmianą plików przy odświeżeniu dalej dawała stary skrypt). Pomógł numer wersji w adresie,
  który dopisuje `pages.yml` przy publikacji (`core.js?v=…`); w repo i APK adresy są bez numeru.

### Przegląd kodu 2026-12-22: czego nie widziały testy

- Każda funkcja, która układa planszę, musi dostać regułę ruchu swojego trybu (`hasMove`). `placeSpecials` sprawdzała zawsze zamianę,
  więc Spin z 1–3 bonusami z poprzedniego poziomu zaczynał się bez żadnego obrotu w ok. 1,3% gier na poziomach 81–99 i 0,4% na 61–80.
  Okno „Brak ruchów” pojawia się dopiero po udanym ruchu, więc gra stała. Pilnuje tego `tools/board-test.js`.
- Długi czas klatki nie znaczy, że jest za dużo pikseli: telefon oszczędzający energię pokazuje 30 klatek na sekundę niezależnie od
  rozdzielczości. Dlatego gra sprawdza, czy niższa rozdzielczość coś dała, i jeśli nie, wraca do pełnej.

### Kolory gwiazd w WebGL (2026-12-24)

- W WebGL wszystkie klasy to kule, więc kolor znaczy więcej niż w 2D, gdzie pomagają kształt i litera. Liczy się średni kolor kuli
  razem z ciemnymi plamami: żółta (`#ffd23f`) miała plamy `#b77a00`, czyli pomarańczowe. Odległość w OKLab (×100) między żółtą
  a pomarańczową wzrosła z 9,6 do 17,0 (w 2D z 6,5 do 13,8).
- Sama głębsza pomarańczowa zbliżała się do czerwonej (z 10,6 do 7,6), dlatego czerwona też się przesunęła i ta para ma dalej 10,6.
  To teraz najbliższe dwa kolory na planszy; pomaga to, że czerwona jest większa i nie ma promieni.
- Kolory mierz, gdy plansza stoi (`S.busy` = false). Zrzut w trakcie spadania zaniżał wyniki.
- Wygięcie promieni trzeba liczyć w kącie, a nie w części wycinka: przy 3–5 promieniach wycinek jest szeroki i wychodziły macki.
- Na telefonie (Xperia 1 II, v40) nowe promienie nie kosztują płynności: 60 kl./s w menu i na stojącej planszy, najdłuższa klatka 17 ms
  (po 5 s pomiaru, przy wyłączonym rozmyciu).

### Wstęgi zamiast promieni na iPhonie (2026-12-25)

- Zgłoszenie: Chrome na iPhonie, v41, na jednym z dwóch telefonów. Przyczyna (wartości na samym GPU nie zmierzono): `cos` na GPU Apple schodzi odrobinę poniżej −1,
  `pow` z ujemnej liczby daje NaN, a `min(NaN, 1.0)` daje 1, czyli pełną jasność bez zanikania. Wymuszenie jasnej wartości
  w tych samych pikselach w Chromium dało ten sam obraz. Po poprawce (v43) wstęgi zniknęły także na tym iPhonie.
- W shaderach podstawa `pow` nie może być ujemna: kwadrat przez `sq()`, fala z `cos` przez `wave()` (oba w `NOISE`, `www/gl.js`),
  reszta przez `max(…, 0.0)`. Chromium i drugi iPhone tego błędu nie pokazują.

### Wyzwanie dnia: czy dni są równie trudne (2026-12-25)

- 60 dni po 150 gier gracza losowego: mediana wyniku dnia od 3060 do 4320 (80% dni w przedziale 3440–3920). Przy losowej planszy
  w każdej grze te same grupy dają 3280–4200 (3510–3830). Stała plansza dnia prawie nie zmienia trudności, więc dni nie trzeba dobierać.
- Partia rozegrana w przeglądarce (z podpowiedzią i czarnymi karłami) i odtworzona z listy ruchów kończy się tą samą planszą i wynikiem.

### Od jakiego kombo pokazywać powtórkę (2026-12-26)

Wyzwanie dnia, 60 gier gracza celującego (77 ruchów na grę) i 300 losowego (54 ruchy), średnia liczba kombo na grę:

| Kombo | Celujący | Losowy |
|---|---|---|
| ×4 i dłuższe | 1,57 | 1,09 |
| ×5 i dłuższe | 0,47 | 0,24 |
| ×6 i dłuższe | 0,10 | 0,06 |

- Próg to ×5 (`REPLAY_COMBO`): powtórka raz na 2–4 gry. Przy ×4 byłaby w prawie każdej grze, przy ×6 mało kto by ją zobaczył.
- Powtórka kombo ×7 trwa 9,5 s, dlatego można ją pominąć.

### Tło 30 razy na sekundę (2026-12-25)

Liczba obrazów i wywołań rysowania na sekundę na płótnie menu, mapy i tła, zmierzona w Chromium na sterowanym zegarze klatek (v47 → v48):

| Ekran w spoczynku | Obrazy | Wywołania rysowania |
|---|---|---|
| menu, 60 Hz | 60 → 30 | 2410 → 1210 |
| menu, 120 Hz | 120 → 30 | 4811 → 1210 |
| mapa, 60 Hz | 60 → 30 | 5530 → 2770 |
| tło wokół planszy, 60 Hz | 60 → 30 | 430 → 220 |

- Na telefonie (Xperia 1 II, Chrome, 60 Hz, rozdzielczość 2,5; dwie rundy po 9 s, w odwrotnej kolejności) zajętość karty graficznej
  i procesora, v47 → v48: menu 71 → 45% i 12,6 → 9,8%, mapa 58 → 29% i 16,3 → 11,1%, plansza z samym wolniejszym tłem
  62 → 53% i 15,8 → 15,5%. Rundy różniły się najwyżej o 3 punkty. To nie prąd: telefon ładował się przez USB, a zegara karty nie da się odczytać bez roota.
- Samo tło pomogło planszy mało, bo stojąca plansza co klatkę wysyła obraz 2D do karty graficznej. Gdy i ona rysuje się 30 razy
  na sekundę (`rests` w `www/board.js`), karta graficzna spada z 61 do 33% (pomiar 2026-12-26, dwie rundy: 60,5 i 60,7 → 32,7 i 32,5%).
  Procesor w tym pomiarze za bardzo się wahał (12–21%), żeby coś z niego wnioskować.
- Próg to 30 ms, a nie 33,3: przy 60, 90 i 120 Hz daje równe 30 obrazów, a drobne wahania klatek nie gubią co drugiego.
