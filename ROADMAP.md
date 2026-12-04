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
- Tryb „∞ Nieskończoność”: jedna plansza, fale z rosnącym celem i czarnymi karłami od fali 3, za zaliczoną falę dodatkowe
  ruchy, rekord zapisany na urządzeniu. W symulacji gracz losowy dochodzi zwykle do fali 4, gracz celujący do fali 8.
- APK na Androida (Capacitor) i wersja w przeglądarce na GitHub Pages, którą na iPhonie można dodać do ekranu początkowego.

## 1. Poziomy na czas od poziomu 16

Część poziomów od 16 zamiast limitu ruchów ma limit czasu. Ruchy są wtedy nieograniczone i liczy się tempo.

### Zasady

- **Który poziom:** od 16 co drugi poziom jest na czas (16, 18, 20…), pozostałe zostają na ruchy. Dzięki temu rytm gry się zmienia,
  a nie robi się tylko trudniej.
- **Zegar:** około 60–90 sekund, a cel punktowy wylicza się z czasu. Na mapie i w oknie startu poziomu widać ikonę zegara.
- **Zegar stoi:** kiedy trwają animacje (spadanie, kaskady, wybuchy), kiedy otwarte jest okno albo gra jest w tle (np. gdy przyjdzie
  telefon). Długa kaskada nie zjada więc czasu, a przerwa nie przegrywa poziomu.
- **Ostatnie 10 sekund:** licznik w HUD robi się czerwony i pulsuje, a gra cicho tyka.
- **Gwiazdki:** liczą się z pozostałego czasu tak samo jak teraz z pozostałych ruchów (≥35% to 3, ≥15% to 2).
- **Bonusy przechodzą dalej** tak samo jak na poziomach na ruchy.
- **Podpowiedź** kosztuje tyle samo punktów co na poziomach na ruchy.
- **Do rozważenia:** każda kaskada albo bonus daje +1–2 sekundy.

### Do zrobienia

- [ ] `www/logic.js`: w `levelConfig` rodzaj poziomu (ruchy lub czas) i limit czasu.
- [ ] `www/game.js`: zegar w HUD, zatrzymywanie go przy animacjach, oknach i `visibilitychange`, koniec poziomu po upływie czasu,
      ikona zegara na mapie i w oknie startu poziomu.
- [ ] `tools/balance.js`: przeliczać czas na ruchy (np. 1 ruch na 3 s), żeby symulacja oceniała poziomy na czas.
- [ ] Ponowne zbalansowanie poziomów 16–30, bo zmienia się ich zasada. Postęp graczy (gwiazdki, odblokowane poziomy) zostaje.
- [ ] `README.md`: opis poziomów na czas.

## 2. Bez tasowania od poziomu 21

Do poziomu 20 gra sama tasuje planszę, gdy nie ma żadnego możliwego ruchu. Od poziomu 21 tasowania nie ma i brak ruchów
oznacza przegraną.

### Zasady

- **Okno „Brak ruchów”:** gdy po ruchu i kaskadach nie ma żadnego możliwego ruchu, gra to wykrywa (gracz nie musi sam szukać)
  i daje dwie opcje:
  - **„Przetasuj (−2 ruchy)”:** plansza się tasuje, a gracz traci 2 ruchy (na poziomach na czas −10 s). Opcja jest niedostępna,
    gdy zostały mniej niż 3 ruchy (albo mniej niż 15 s).
  - **„Poddaj się”:** poziom przegrany, przycisk „Spróbuj jeszcze raz”.

  Bez tej opcji około 10% gier kończyłoby się przegraną z czystego pecha (niżej). Z nią brak ruchów nadal boli, ale gracz decyduje sam.
- **Ostrzeżenie zawczasu:** okno startu poziomu i ekran zasad mówią, że od poziomu 21 plansza nie tasuje się sama.
- **Czarna dziura jako ubezpieczenie:** zamiana czarnej dziury z dowolną gwiazdą zawsze jest ruchem, więc dopóki czarna dziura jest
  na planszy, brak ruchów nie grozi. Daje to dodatkowy powód, żeby ją zachować na później.
- **Start poziomu:** plansza na starcie zawsze ma ruch, także po rozstawieniu bonusów z poprzedniego poziomu i przeszkód.
- **Bonusy z poprzedniego poziomu** czekają dalej, tak jak po każdej przegranej.

### Jak często to się zdarza

Symulacja (5000 gier na poziom, losowe ruchy, 7 klas gwiazd, 16 ruchów): na poziomach 21–30 brak ruchów pojawia się
w **około 10% gier**. To sporo i zależy od losowych nowych gwiazd, a nie od gracza. Dobry gracz trafi na to rzadziej,
bo przegra wcześniej albo wygra szybciej, ale nie da się tego całkiem uniknąć.

Dlatego w oknie „Brak ruchów” jest opcja tasowania za 2 ruchy. Jej koszt warto sprawdzić symulacją: jeśli poziomy 21+
okażą się za łatwe, karę można podnieść do 3 ruchów.

### Do zrobienia

- [ ] `www/logic.js`: w `levelConfig` pole `autoShuffle` (do poziomu 20).
- [ ] `www/game.js`: okno „Brak ruchów” z opcjami „Przetasuj (−2 ruchy)” i „Poddaj się”, informacja w oknie startu poziomu.
- [ ] `tools/balance.js`: przy braku ruchów tasować kosztem 2 ruchów i sprawdzić zdawalność poziomów 21+.
- [ ] `README.md`: opis zasady.

## 3. Planety

Czarne karły są już w grze (poziomy 31–60). Planeta to druga, łatwiejsza przeszkoda.

### Zasady

- **Planeta:** 1 trafienie, nigdy nie tworzy linii, spada razem z gwiazdami. Zbija ją promień pulsara, wybuch gwiazdy
  neutronowej, czarna dziura i (jak czarnego karła) dopasowanie na sąsiednim polu.
- **Cel poziomu:** „zbij N planet”, tak jak teraz „rozbij wszystkie czarne karły”.
- **Gdzie:** np. nowe poziomy 61+ albo zamiast części karłów na poziomach 31–40, żeby wejście w przeszkody było łagodniejsze.

### Czego nauczyły czarne karły

Pierwotnie karła miał rozbijać tylko bonus. Symulacja pokazała, że to niegrywalne: nawet gracz, który celuje w karły,
rozbijał 2 karły w 20 ruchach w 0–1% gier, bo gwiazdy neutronowe powstają za rzadko. Dlatego karzeł pęka też od dopasowania
obok. Przy planecie trzeba to od razu sprawdzić `npm run balance`.

### Do zrobienia

- [ ] `www/logic.js`: drugi rodzaj przeszkody (1 trafienie, pulsar ją zbija), `levelConfig` z planetami.
- [ ] `www/game.js`: rysowanie planety i animacja zbicia, licznik w HUD.
- [ ] `tools/balance.js`: zdawalność poziomów z planetami.
- [ ] `README.md`: opis planety.

## Pomysły na później

- Ranking graczy online. Imię już jest, ale ranking wymaga serwera (np. darmowy plan Firebase lub Supabase) i ochrony
  przed oszukiwaniem wyników.
- Wydanie w Google Play (jednorazowo 25 USD) albo w App Store (99 USD rocznie i Mac do budowania).
