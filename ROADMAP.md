# Roadmapa

## Zrobione (v0.1)

- 30 poziomów match-3 z 7 klasami widmowymi gwiazd (O, B, A, F, G, K, M).
- Bonusy: pulsar, gwiazda neutronowa, czarna dziura; dwie czarne dziury czyszczą planszę.
- Bonusy, które zostały na planszy, przechodzą na następny poziom w losowe miejsca.
- Imię gracza: gra pyta o nie przy pierwszym „Graj” (można pominąć), wita w menu i gratuluje po wygranej. Zapisane tylko na urządzeniu.
- APK na Androida (Capacitor) i wersja w przeglądarce na GitHub Pages, którą na iPhonie można dodać do ekranu początkowego.

## 1. Płatne podpowiedzi od poziomu 10

Do poziomu 9 gra podpowiada jak teraz. Od poziomu 10 trzeba szukać ruchów samemu, a podpowiedź kosztuje punkty.

### Zasady

- **Bez automatycznej podpowiedzi:** od poziomu 10 gra nie podświetla ruchu po 7 sekundach bezczynności.
- **Przycisk podpowiedzi kosztuje 50 punktów.** Na przycisku widać „−50”. Wynik nie spada poniżej zera.
  - Dlaczego 50, a nie 10: cel na poziomach 10–30 to około 1000–1100 punktów, a jeden ruch daje średnio około 60.
    Kara 10 punktów (1% celu) nic by nie zmieniała. 50 punktów to mniej więcej jeden ruch, czyli około 5% celu: odczuwalne,
    ale podpowiedź nadal się czasem opłaca.
- **Ta sama podświetlona para nie kosztuje drugi raz:** ponowne naciśnięcie, gdy podpowiedź jest już widoczna, nic nie zabiera.
- **Brak możliwych ruchów:** do poziomu 20 gra nadal sama tasuje planszę za darmo, bo to nie jest podpowiedź. Od poziomu 21
  brak ruchów oznacza przegraną (niżej).
- **Poziomy na czas:** podpowiedź kosztuje tyle samo punktów.

### Do zrobienia

- [ ] `www/logic.js`: w `levelConfig` pola `autoHint` (do poziomu 9) i `hintCost` (od poziomu 10: 50).
- [ ] `www/game.js`: wyłączenie automatycznej podpowiedzi, odejmowanie punktów za przycisk, „−50” na przycisku, wyskakujące
      „−50” przy wyniku.
- [ ] `README.md`: opis zasady.

## 2. Poziomy na czas od poziomu 16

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
- **Do rozważenia:** każda kaskada albo bonus daje +1–2 sekundy.

### Do zrobienia

- [ ] `www/logic.js`: w `levelConfig` rodzaj poziomu (ruchy lub czas) i limit czasu.
- [ ] `www/game.js`: zegar w HUD, zatrzymywanie go przy animacjach, oknach i `visibilitychange`, koniec poziomu po upływie czasu,
      ikona zegara na mapie i w oknie startu poziomu.
- [ ] `tools/balance.js`: przeliczać czas na ruchy (np. 1 ruch na 3 s), żeby symulacja oceniała poziomy na czas.
- [ ] Ponowne zbalansowanie poziomów 16–30, bo zmienia się ich zasada. Postęp graczy (gwiazdki, odblokowane poziomy) zostaje.
- [ ] `README.md`: opis poziomów na czas.

## 3. Bez tasowania od poziomu 21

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

## 4. Przeszkody od poziomu 31

Przeszkody to pola, których nie da się dopasować zwykłą linią. Zbija je tylko bonus, więc gracz ma powód, żeby świadomie
budować pulsary i gwiazdy neutronowe.

### Zasady

| | **Planeta** | **Czarny karzeł** |
|---|---|---|
| Od poziomu | 31 | około 38 |
| Jak zbić | promień pulsara, wybuch gwiazdy neutronowej albo czarna dziura | tylko wybuch: gwiazda neutronowa albo czarna dziura; promień pulsara go nie rusza |
| Wytrzymałość | 1 trafienie | 2 trafienia; po pierwszym widać pęknięcie |
| Na planszy | spada razem z gwiazdami, nigdy nie tworzy linii | tak samo |

- **Cel poziomu:** oprócz punktów, np. „zbij 4 planety”. Poziom wygrywasz, gdy spełnisz oba warunki przed końcem ruchów.
- **Czarna dziura wsysa przeszkody:** kiedy się uaktywnia, zabiera też przeszkody z sąsiednich pól. Dwie czarne dziury czyszczą
  całą planszę razem z przeszkodami.
- **Poziom musi dać się przejść:** na planszy jest najwyżej 4–8 przeszkód, a na starcie poziomu zawsze jest możliwy ruch.
  W trakcie gry obowiązuje zasada z poziomu 21: bez tasowania, brak ruchów to przegrana. Przeszkody zabierają miejsce,
  więc brak ruchów będzie częstszy. Liczbę przeszkód trzeba dobrać symulacją.
- **Na następny poziom przechodzą tylko bonusy.** Przeszkody nie przechodzą.
- **Mapa:** rozszerzona do 50 poziomów.

### Do zrobienia

- [ ] `www/logic.js`: typy przeszkód (pola, które nigdy się nie dopasowują, z liczbą trafień), trafianie ich przez efekty bonusów,
      grawitacja i tasowanie z przeszkodami, rozmieszczanie przeszkód na starcie poziomu.
- [ ] `www/logic.js`: `levelConfig` dla poziomów 31–50, czyli liczba i rodzaj przeszkód oraz cel „zbij N”.
- [ ] `www/game.js`: rysowanie planety i czarnego karła (oraz pęknięcia), animacja zbicia, licznik celu w HUD,
      okno startu poziomu z opisem celu, mapa z 50 poziomami.
- [ ] `tools/balance.js`: symulacja z przeszkodami, żeby sprawdzić, jak często poziomy 31–50 dają się przejść.
- [ ] `README.md`: opis przeszkód.

## Pomysły na później

- Ranking graczy online. Imię już jest, ale ranking wymaga serwera (np. darmowy plan Firebase lub Supabase) i ochrony
  przed oszukiwaniem wyników.
- Wydanie w Google Play (jednorazowo 25 USD) albo w App Store (99 USD rocznie i Mac do budowania).
