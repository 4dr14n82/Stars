# Roadmapa

## Zrobione

- 30 poziomów match-3 z 7 klasami widmowymi gwiazd (O, B, A, F, G, K, M).
- Bonusy: pulsar, gwiazda neutronowa, czarna dziura; dwie czarne dziury czyszczą planszę.
- Bonusy, które zostały na planszy, przechodzą na następny poziom w losowe miejsca.
- Imię gracza: gra pyta o nie przy pierwszym „Graj” (można pominąć), wita w menu i gratuluje po wygranej. Zapisane tylko na urządzeniu.
- Płatne podpowiedzi od poziomu 10: do poziomu 9 gra sama podświetla ruch po 7 sekundach bezczynności. Od poziomu 10
  nie podpowiada sama, a przycisk „Podpowiedź −50” zabiera 50 punktów i jest nieaktywny poniżej 50 punktów. Ponowne naciśnięcie,
  gdy para jest już podświetlona, nic nie kosztuje. 50 punktów to mniej więcej jeden ruch, czyli około 5% celu na poziomach 10–30.
- 60 poziomów. Od poziomu 31 czarne karły: przeszkody, których nie da się przesunąć ani dopasować. Pękają od dopasowania obok
  albo wybuchu gwiazdy neutronowej (2 trafienia), czarna dziura wsysa je od razu, promień pulsara przez nie przechodzi.
  Poziom wymaga punktów i rozbicia wszystkich karłów (2 na poziomie 31, 6 na poziomach 55–60). Tasowanie zostawia karły w miejscu.
- Poziomy na czas: od poziomu 16 co drugi poziom (16, 18, … 60) ma zegar zamiast limitu ruchów (60–90 s, 4 s na ruch
  z budżetu poziomu, na poziomach z karłami 3 s). Zegar stoi podczas animacji, przy otwartym oknie i gdy gra jest w tle. W ostatnich 10 sekundach
  licznik jest czerwony, pulsuje i tyka. Cel punktowy zakłada 1 ruch na 3 s, gwiazdki liczą się z pozostałego czasu.
  Na mapie i w oknie startu jest ikona zegara.
- Bez tasowania od poziomu 21: gdy po ruchu nie ma żadnego możliwego ruchu, okno „Brak ruchów” daje wybór „Przetasuj”
  (−2 ruchy, na poziomach na czas −10 s; niedostępne poniżej 3 ruchów albo 15 s) albo „Poddaj się”. Do poziomu 20 i w trybie
  nieskończonym gra nadal tasuje sama za darmo. Symulacja: brak ruchów zdarza się w 10–15% gier na poziomach 21–30
  i w 25–35% na poziomach z czarnymi karłami (zajmują miejsce). Koszt 2 ruchów obniża zdawalność o kilka punktów
  procentowych, więc nie trzeba go podnosić.
- Tryb „∞ Infinity” (wcześniej Nieskończoność): jedna plansza, fale z rosnącym celem i czarnymi karłami od fali 3, za zaliczoną falę dodatkowe
  ruchy, rekord zapisany na urządzeniu. W symulacji gracz losowy dochodzi zwykle do fali 4, gracz celujący do fali 8.
- 99 poziomów. Od poziomu 61 planety: przeszkoda na 1 trafienie, którą zbija też promień pulsara (4 planety na poziomie 61,
  do 8 na 93–99), od poziomu 71 razem z czarnymi karłami (1–3). Gracz celujący przechodzi ok. 80% gier na poziomie 61
  i ok. 40% na końcowych, czyli tyle, co na poziomach 55–60.
- Tryb „⟳ Spin” (wcześniej Twist): stuknięcie obraca blok 2×2 zamiast zamiany. Własna mapa 30 poziomów z zasadami
  poziomów 1–30 i „∞ Spin bez końca” z falami jak w Infinity i osobnym rekordem.
- 199 poziomów. Poziomy 100–199 to rozdziały po 10 z jednym motywem (planety, karły, bez przeszkód z wysokim celem,
  planety z karłami), na mapie z nagłówkiem. Gracz celujący: ok. 60–75% na początku rozdziału, ok. 40% na końcu,
  ostatni rozdział ok. 30–35%.
- Tryb „☄ Comet”: 99 poziomów w stylu bubble shooter (wyrzutnia, odbicia od ścian, opadający sufit, czarne karły od 16).
  Krzywa trudności skalibrowana symulatorem: ok. 70% zdawalności na poziomie 31, ok. 37% na 99.
- Spin: 99 poziomów. Poziomy 1–30 bez zmian; poziomy 31–99 wprowadzają karły (od 31) i planety (od 61) z konfiguracją
  skalibrowaną pod obrót — blok z przeszkodą w ogóle się nie obraca, więc te same liczby co w głównym trybie są tu
  o 5–15 pkt proc. trudniejsze. Gracz celujący: ok. 81% na poziomie 31, ok. 55% na 55–60, ok. 38% na 99, nigdzie
  poniżej 30%. Bez skoku trudności na granicy planet (61).
- Tryb „✦ Binary": pary dwóch różnych gwiazd spadają na planszę 6×12; 4 tej samej klasy znika,
  opadające gwiazdy tworzą łańcuchy nabijające energię, a przy pełnym pasku energii gracz sam odpala supernową, która czyści
  najliczniejszą klasę. Gra bez końca z rekordem, sterowanie dotykowe i klawiaturą. Logika przetestowana
  w Node (`tools/binary-test.js`, 89 asercji).
- Pojedynek z komputerem w Binary: mała plansza przeciwnika, ataki czarnymi karłami, trzy poziomy trudności
  (`tools/duel-sim.js`).
- „∞ Comet bez końca”: nowe rzędy z góry, pulsar i czarna dziura za duże strącenia, rekord.
- Poziomy na czas: sekundy za kaskady i wybuchy bonusów. Poziomy 91–99 (główne i Spin): spadające gwiazdy zostawiają co najmniej 6 ruchów.
- Cała gra w WebGL: gwiazdy jako kule, menu z kafelkami, mapa, okna, plansze i efekty; bez WebGL gra rysuje się w 2D.
- APK na Androida (Capacitor) i wersja w przeglądarce na GitHub Pages, którą na iPhonie można dodać do ekranu początkowego.

## Pomysły na później

- Comet: planety i bonusy także na poziomach (wymaga ponownej kalibracji 99 poziomów). Sprawdzić na telefonie, czy celowanie
  palcem jest wystarczająco dokładne (symulacja zakłada błąd ok. 2°).

- „Brak ruchów” w Spin na poziomach 81–90 zdarza się w ok. 58% gier. Na 91–99 pomogła gwarancja 6 obrotów (`keepMoves`) i 4 ruchy
  więcej; tu wymaga osobnej kalibracji.

- WebGL: zmierzyć zużycie baterii na telefonie (menu i mapa mogłyby rysować się 30 razy na sekundę) i sprawdzić Safari na iPhonie
  oraz Firefoksa.

- Poziomy na czas: sprawdzić na ludziach, czy krótszy start z sekundami za kaskady gra się lepiej niż stały czas.

- Ranking graczy online, na początek jako **wyzwanie dnia w Infinity**: wszyscy dostają tego dnia tę samą planszę i 20 ruchów
  na start, a tabela pokazuje najlepsze wyniki dnia. Infinity nie ma limitu czasu, więc do sprawdzenia partii wystarczą ruchy,
  a wspólna plansza sprawia, że restart w poszukiwaniu łatwiejszej nic nie daje. Kolejność prac:
  1. Przenieść liczenie tury (punkty, kaskady, bonusy, fale) z `www/board.js` do `www/logic.js`, żeby dało się odtworzyć partię w Node.
  2. Losować planszę i nowe gwiazdy z ziarna dnia (`mulberry32`) zamiast `Math.random`; funkcje w `www/logic.js` już przyjmują
     własne losowanie. Te dwa kroki nie wymagają serwera.
  3. Serwer: gra wysyła imię, losowy identyfikator i listę ruchów, a serwer odtwarza partię i sam liczy wynik. Nie może ufać
     wynikowi z telefonu, bo zapis w `localStorage` każdy może zmienić. Kandydat: Cloudflare Workers z bazą D1; najpierw sprawdzić,
     czy odtworzenie długiej partii mieści się w limitach darmowego planu. Konto zakłada właściciel gry.
  4. Tabela dnia z miejscem gracza. Bez internetu wynik czeka na wysłanie.
  5. Imiona są publiczne: zgoda gracza, limit długości, filtr wulgaryzmów i usuwanie wpisu.

  Bota, który sam szuka najlepszych ruchów, to nie zatrzyma. Ranking poziomów na czas wymagałby także czasów ruchów.
- Wydanie w Google Play (jednorazowo 25 USD) albo w App Store (99 USD rocznie i Mac do budowania).
