# Changelog

Zmiany w grze Stars, od najnowszych. Wnioski z symulacji i testów są w [FINDINGS.md](FINDINGS.md), plany w [ROADMAP.md](ROADMAP.md).
W nawiasie wersja pamięci podręcznej offline (`VERSION` w `www/sw.js`).

## 2026-12-26

### Przewijanie kombo z dźwiękiem (`stars-v51`)

- Gdy gra przewija świetne kombo do tyłu, słychać jego dźwięki odwrócone i od końca. Przewijanie jest trochę wolniejsze, żeby było je widać i słychać.

### Powtórki świetnych kombo (`stars-v50`)

- Wyzwanie dnia: kombo ×5 i dłuższe gra przewija do tyłu i pokazuje drugi raz w zwolnionym tempie. Stuknięcie planszy pomija powtórkę.
- Powtórka nie zmienia wyniku, ruchów ani kolejnych gwiazd. Można ją wyłączyć w oknie przed wyzwaniem dnia. Nie ma jej też, gdy telefon
  ma włączone ograniczanie animacji.

### Angielska wersja i poprawki Comet (`stars-v49`)

- Gra jest też po angielsku. Język bierze z ustawień telefonu: na polskim jest polski, na każdym innym angielski. Przycisk „EN” / „PL”
  na dole menu go zmienia, a gra pamięta wybór.
- Comet: strzał można odwołać. W czasie celowania wróć palcem na wyrzutnię i puść. Drugi palec na planszy nie przerywa już celowania.
- Comet: stojąca plansza rysuje się 30 razy na sekundę, jak na poziomach i w Spin. Przy celowaniu i w locie jest pełna płynność.
- Comet: licznik strzałów nie łamie się w środku „★★★ do 29”.
- „Jak grać”: opis czarnych karłów i odwoływania strzału w Comet, przycisk języka, klasy gwiazd w dwóch równych rzędach.

## 2026-12-25

### Mniej pracy dla telefonu, gdy nic się nie dzieje (`stars-v48`)

- Menu, mapa, tło i stojąca plansza (poziomy, Infinity, Spin) rysują się 30 razy na sekundę, gdy nikt ich nie dotyka. Przy dotyku, ruchu gwiazd, efektach,
  przewijaniu i otwieraniu ekranu wraca pełna płynność. Na ekranach 120 Hz to cztery razy mniej rysowania, na 60 Hz dwa razy mniej.

### Spin 31–60 bez „Brak ruchów” (`stars-v47`)

- Gwarancja co najmniej 6 możliwych obrotów działa teraz na wszystkich poziomach Spin z przeszkodami, od 31 do 99. Na 31–60
  plansza blokowała się w 35–55% gier.
- Poziomy 31–59 na ruchy mają o 4 ruchy więcej przy tym samym celu, więc trudność zostaje podobna.

### Spin 61–80 bez „Brak ruchów” (`stars-v46`)

- Gwarancja co najmniej 6 możliwych obrotów działa w Spin już od poziomu 61. Wcześniej plansza blokowała się tam w ok. 40% gier.
- Poziomy na ruchy mają o 2 ruchy więcej przy tym samym celu, więc trudność zostaje podobna.

### Spin 81–90 bez „Brak ruchów” (`stars-v45`)

- Na poziomach 81–90 w Spin spadające gwiazdy zostawiają co najmniej 6 możliwych obrotów, tak jak już na 91–99. Wcześniej
  w ponad połowie gier plansza się blokowała i trzeba było płacić za tasowanie.
- Poziomy na ruchy mają o 2 ruchy więcej przy tym samym celu. Trudność zostaje podobna.

### Wyzwanie dnia (`stars-v44`)

- Nowy przycisk w menu: Infinity na planszy, którą danego dnia mają wszyscy. Te same ruchy dają te same nowe gwiazdy.
- Można grać wiele razy, liczy się najlepszy wynik dnia. Gra pamięta też najlepszy wynik ze wszystkich dni.
- Wynik zostaje na telefonie i przenosi się razem z zapisem gry.

### Numer wersji w grze (`stars-v43`)

- Na dole okna „Jak grać” jest numer wersji gry.

### Promienie gwiazd na iPhonie (`stars-v42`)

- Na iPhonie z gwiazd wychodziły długie, powyginane wstęgi ucięte na końcach. Promienie wyglądają teraz tak jak na Androidzie.
- Tak samo zabezpieczone są promienie pulsara, łuki gwiazdy neutronowej, efekt obrotu w Spin i ikona galaktyki.
- Po wyłączeniu i ponownym włączeniu WebGL pod ikonami trybów w menu nie widać już starych ikon.

## 2026-12-24

### Przenoszenie zapisu i polityka prywatności (`stars-v41`)

- „Jak grać” → „Przenieś zapis”: kod z całym postępem, rekordami i imieniem, który wczytuje się na innym telefonie albo w innej
  wersji gry. Przed zastąpieniem gra pokazuje oba zapisy. Ustawienia dźwięku, rozmycia i WebGL zostają takie, jak na danym urządzeniu.
- Link do polityki prywatności w oknie „Jak grać”.

### Wyraźniejsze kolory gwiazd i żywe promienie (`stars-v40`)

- Żółta i pomarańczowa gwiazda nie zlewają się już ze sobą: żółta jest jaśniejsza i nie ma pomarańczowobrązowych plam,
  a pomarańczowa jest głębsza. Czerwona jest chłodniejsza, żeby pomarańczowa się do niej nie zbliżyła. Zmiana działa we wszystkich
  trybach, z WebGL i bez.
- Promienie gwiazd w WebGL nie są już równe: każdy ma własną długość, grubość i nachylenie i powoli faluje. Liczba promieni
  dalej odróżnia klasy.

## 2026-12-22

### Poprawki po przeglądzie kodu (`stars-v39`)

- Spin: poziom z bonusami z poprzedniego zawsze zaczyna się planszą, na której da się wykonać obrót. Wcześniej gra mogła się zablokować.
- Infinity, Spin bez końca, Comet bez końca i Binary zapisują rekord także wtedy, gdy gra schodzi w tło, więc zamknięcie jej przez
  telefon nie kasuje wyniku.
- „Wróć” tuż po ostatnim ruchu nie wychodzi już do menu przed oknem z wynikiem.
- Błąd serwera nie zastępuje zapisanej gry: strona otwiera wtedy ostatnią dobrą wersję, także offline.
- Pojedynczy błąd rysowania nie zatrzymuje gry.
- Na słabszym telefonie rozdzielczość obniża się także na planszy, a przy oszczędzaniu energii (30 klatek na sekundę) wraca do pełnej.
- Aplikacja na Androida ma numer wersji taki jak strona.

### Nowe „Jak grać”, ikona i spokojny start (`stars-v38`)

- Pomoc jest podzielona na krótkie części, a zasady pozostałych trybów rozwija się stuknięciem.
- Doszło to, czego brakowało: progi gwiazdek, koszt podpowiedzi, przechodzenie bonusów na następny poziom, zamiana gwiazd w Comet,
  kolory na mapie poziomów i opis ustawień „Rozmycie” i „WebGL”.
- Nowa ikona aplikacji i obrazek startowy: ta sama złota gwiazda co w grze, na tle mgławicy.
- Przy starcie nie miga już stare menu 2D. Ekran jest ciemny, dopóki WebGL nie narysuje pierwszego obrazu, a potem menu się rozjaśnia.

### Cała gra w WebGL i nowe menu (`stars-v37`)

- Menu: złoty przycisk „Graj”, a pod nim cztery kafelki trybów z ruchomymi ikonami: wstęga nieskończoności, galaktyka, płonąca
  kometa i dwie gwiazdki.
- Mapa poziomów: przejdziony poziom to gwiazda (złota za 3 gwiazdki, niebieska za 2, czerwona za 1), następny świeci na biało,
  a zablokowane są wypalone.
- Okna, pasek z punktami, ramka planszy i guziki pod nią są ze szkła jak w menu. Pasek postępu wypełnia płynąca plazma,
  a po wygranej zdobyte gwiazdki to świecące kule.
- Pulsar, gwiazda neutronowa, promienie, fale i iskry są narysowane od nowa.
- Mniej pracy dla telefonu: powolne rzeczy rysują się rzadziej, a gdy urządzenie nie nadąża, spada rozdzielczość, nie płynność.

### Spokojniejsza poświata i pewna aktualizacja w przeglądarce (`stars-v36`)

- Gwiazdy przy włączonym rozmyciu są ciemniejsze i mają mniejszą poświatę, więc widać ich powierzchnię i nie męczą oczu.
- Napisy kombosów są na pierwszym planie: nie chowają się już pod paskiem z punktami i nie ucina ich krawędź planszy.
- Tuż po wydaniu nowej wersji przeglądarka mogła połączyć nowe pliki ze starymi, np. menu nie włączało WebGL. Teraz każde
  wydanie ma własne adresy plików.

### Menu i plansze w WebGL (`stars-v35`)

- Gwiazdy to żywe kule z ruchomą powierzchnią i promieniami, takie same w menu i na planszach wszystkich trybów. Klasy różnią
  się kolorem i liczbą promieni; litera klasy i pierścień białej gwiazdy zniknęły.
- Nowy wygląd czarnej dziury, karłów (pęknięty żarzy się w szczelinach) i planet (gazowa ma pierścień).
- Wybuchy wyginają obraz jak fala, czarna dziura zakrzywia otoczenie, a jasne miejsca świecą.
- Menu: grube litery „Stars” nowym krojem (Titan One), wolno płynące mgławice i guziki z ciemnego szkła, na których krawędziach
  odbija się światło krążących gwiazd. Guziki w oknach, na mapie i pod planszą mają ten sam styl.
- Przycisk „WebGL: wł./wył.” w menu. Po wyłączeniu, a także na urządzeniu bez WebGL, gra rysuje się w 2D jak wcześniej.

### Menu z efektem 3D (`stars-v33`)

- Gwiazdy wszystkich klas krążą wokół napisu „Stars”: z przodu większe, z tyłu mniejsze i zasłonięte literami.
  Napis lekko obraca się w perspektywie, a gwiazdy w tle lecą w stronę gracza. Przy systemowym ograniczaniu ruchu menu stoi.
- Przyciski trybów mają lekki gradient, każdy w innym odcieniu.

### Równe guziki w oknach (`stars-v32`)

- Guziki w oknach przed grą i po niej są tej samej wielkości, na całą szerokość okna, z rogami jak kafelki z celem.

### Czytelniejsze okna przed startem gry (`stars-v31`)

- Wszystkie okna przed grą mają jeden układ: cel dużymi liczbami (punkty, ruchy albo czas, przeszkody z ikoną), pod nim kilka
  krótkich zasad. Rzadziej potrzebne informacje są pod „Szczegóły”, które rozwija się stuknięciem.
- Zniknęła lista liter klas gwiazd, a w pojedynku wyniki z komputerem są obok siebie. Zasady gry bez zmian.

### Spin 91–99: rzadsze „Brak ruchów” (`stars-v30`)

- Na poziomach Spin 91–99 spadające gwiazdy też zostawiają na planszy co najmniej 6 możliwych obrotów. Okno „Brak ruchów”
  pojawiało się tam w ok. 70% gier, teraz w ok. 1%.
- Poziomy bez zegara (91, 93, 95, 97, 99) mają 30 ruchów zamiast 26, przy tym samym celu. Trudność prawie bez zmian.

### Comet bez końca, sekundy za kaskady i rzadsze „Brak ruchów” (`stars-v29`)

- Nowa gra „∞ Comet bez końca” (przycisk na mapie Comet). Co 6 strzałów, a z czasem co 3, z góry wjeżdża nowy rząd gwiazd.
  Od 10. rzędu są czarne karły. Gra kończy się, gdy gwiazdy przekroczą czerwoną linię. Rekord (punkty i rzędy) zapisuje się
  na urządzeniu.
- Bonusy w tej grze: co najmniej 8 gwiazd strąconych jednym strzałem daje pulsar (czyści rząd trafionej gwiazdy), co najmniej
  14 czarną dziurę (pochłania całą klasę gwiazdy, której dotknie). Bonus czeka w wyrzutni jako następna gwiazda.
  Wyczyszczenie planszy to 200 punktów i trzy nowe rzędy. 99 poziomów Comet bez zmian.
- Poziomy na czas (główne i Spin): każda kaskada i każdy wybuch bonusu dodaje 1 sekundę, najwyżej 3 za ruch. Zegar startuje
  za to o 5 s niżej, a w rozdziałach „bez przeszkód, wysoki cel” o 15 s.
- Poziomy 91–99: spadające gwiazdy zostawiają na planszy co najmniej 6 możliwych ruchów, więc okno „Brak ruchów” praktycznie
  się tam nie pojawia (było w ok. 35–40% gier). Trudność bez zmian.

### Poprawka: okno „Poziom ukończony!” znowu się pokazuje (`stars-v28`)

- Gracz z wpisanym imieniem po wygranej nie widział okna końca poziomu, a plansza i zegar stawały.
  To samo dotyczyło okna nowego rekordu w Infinity i Spin bez końca. Wygrana zapisywała się mimo to,
  więc następny poziom był już odblokowany.

## 2026-12-20

### Binary: pojedynek z komputerem (`stars-v27`)

- Nowy przycisk „Pojedynek” w oknie trybu Binary. Komputer gra na małej planszy obok, tymi samymi parami co gracz.
- Grupy od 6 gwiazd, łańcuchy i supernowa zrzucają przeciwnikowi czarne karły: łańcuch ×2 co najmniej 4, ×3 co najmniej 9,
  supernowa pół karła za gwiazdę. Atak najpierw kasuje karły lecące na atakującego. Reszta spada (do 12 naraz) po parze,
  która niczego nie wyczyściła. Karzeł znika, gdy tuż obok znikają gwiazdy.
- Trzy poziomy: Łatwy, Średni i Trudny. Wygrane i przegrane zapisują się na urządzeniu; przerwany pojedynek się nie liczy,
  a wynik z pojedynku nie wchodzi do rekordu gry bez końca.
- Co 40 ułożonych par ataki rosną o połowę, żeby pojedynki się kończyły.

### Binary: supernowa na żądanie (`stars-v26`)

- Pełny pasek energii nie odpala już supernowej sam. Robi to gracz przyciskiem „✦ Supernowa” pod planszą (Enter na
  klawiaturze). Im więcej gwiazd jednej klasy na planszy, tym więcej punktów, ale pełny pasek nie zbiera dalszej energii.
- Przycisk naciśnięty, gdy gwiazdy jeszcze znikają albo spadają, zadziała zaraz po nich, przed następną parą.

### Binary: większa supernowa (`stars-v25`)

- Przed wybuchem plansza ciemnieje, gwiazdy z niszczonej klasy zapadają się do środka i na moment zapada cisza.
- Fala uderzeniowa odpycha pozostałe gwiazdy, a po wybuchu zostaje gasnąca mgławica w kolorze zniszczonej klasy
  (przy wyłączonym rozmyciu: ostre, rozlatujące się iskry).
- Narastający pomruk, głęboki huk z pogłosem i wibracja w tym samym rytmie.
- Każda kolejna supernowa w tej samej grze jest mocniejsza, aż do szóstej, i ma swój numer w napisie.
- Przy systemowym ograniczaniu ruchu gwiazdy kurczą się w miejscu, a fala ich nie odpycha. Punkty bez zmian.

### Porządki w nazwach trybu Binary (`stars-v24`)

- Pliki, kod i dokumentacja używają już tylko nazwy Binary. Bez zmian w grze; rekord ze starszych wersji przechodzi sam.

### Binary: wolniejsze spadanie (`stars-v23`)

- Para spada na starcie co 0,85 s na pole (było 0,7 s) i przyspiesza łagodniej: najszybsze tempo to 0,25 s na pole
  po 100 parach (było 0,15 s już po 28).

### Rozmycie można wyłączyć (`stars-v22`)

- Nowy przycisk w menu „Rozmycie: wł./wył.”. Po wyłączeniu znikają poświaty wokół gwiazd, karłów, przycisków i napisów
  oraz rozmycie tła pod oknami. Gwiazda neutronowa ma wtedy równe koło zamiast miękkiej poświaty, a ładowanie supernowej
  w Binary pokazują ostre linie na brzegach. Ustawienie zapisuje się na urządzeniu; domyślnie rozmycie jest włączone.

### Android: ekran nie gaśnie podczas gry

- W aplikacji na Androida (APK) ekran nie wygasza się sam, dopóki gra jest na wierzchu. Wersja w przeglądarce bez zmian.

### Tryb Supernowa nazywa się teraz Binary (`stars-v21`)

- Nowa nazwa w menu i opisach: układ podwójny (ang. *binary star*) to para gwiazd krążących wokół siebie, jak pary,
  które spadają w tym trybie. „Supernowa” to odtąd tylko wybuch przy pełnym pasku energii. Rekord zostaje.

### Supernowa: nowy tryb ze spadającymi parami gwiazd (`stars-v20`)

- Nowy tryb z menu (przycisk „✦ Supernowa"): pary dwóch różnych gwiazd spadają na planszę 6×12.
  Połączenie 4 gwiazd tej samej klasy je czyści, a gwiazdy, które opadły, tworzą łańcuchy —
  każdy dalszy łańcuch daje więcej punktów i więcej energii. Pełny pasek energii (60) odpala
  supernową, która czyści najliczniejszą klasę na planszy. Gra bez końca; rekord zapisuje się
  na urządzeniu.
- Para położona na krawędzi nie wisi: połówka bez podparcia spada i może tam domknąć grupę.
- Efekty: smuga za parą zrzuconą w dół, rozbłysk i wstrząs planszy rosnące z łańcuchem, poświata na brzegach
  od połowy paska energii, a supernowa najpierw się ładuje, potem wybucha falami uderzeniowymi. Gdy system
  ma włączone ograniczanie ruchu, wstrząsów i rozbłysków nie ma.
- Sterowanie dotykowe: stuknięcie obraca parę, przeciągnięcie w bok przesuwa, w dół przyspiesza
  spadek, szybki ruch w dół lokuje parę natychmiast, przeciągnięcie w górę obraca w drugą stronę.
  Klawiatura: ← → ruch, ↓ przyspieszony spadek (na dole lokuje), spacja natychmiastowe lądowanie,
  ↑ lub X obrót, Z obrót odwrotny.
- Logika trybu (pary, kolizje, obrót, grawitacja, łańcuchy) siedzi w `www/logic.js` i ma testy
  w Node: `node tools/binary-test.js` (73 asercje).
- Refaktoryzacja bez zmian dla gracza: `www/game.js` rozłożone na `www/core.js` (rdzeń: stan,
  ekrany, dźwięk, rejestr trybów), `www/board.js` (match-3, poziomy, Infinity, Spin), `www/comet.js`
  i `www/binary.js` (Supernowa).

## 2026-12-17

### Spin: 99 poziomów ze skalibrowaną krzywą trudności (`stars-v18`)

- Mapa Spin ma 99 poziomów zamiast 30. Poziomy 1–30 są bez zmian. Poziomy 31–99: czarne karły od 31
  (2–4), planety od 61 (7 na 61–70), od 71 mieszane jak w głównym trybie, ale z konfiguracją skalibrowaną
  pod obrót — blok z przeszkodą w ogóle się nie obraca, więc te same liczby co w głównym trybie są tu
  o 5–15 pkt proc. trudniejsze.
- Krzywą skalibrowano symulatorem (gracz celujący, 320 gier na poziom kluczowy): poziom 31 przechodzi ok. 81%
  gier, 55–60 ok. 55%, poziom 61 ok. 56% (bez skoku trudności na granicy planet), poziom 99 ok. 38%,
  nigdzie poniżej 30%. Stary zapis postępu sam rozszerza się o nowe poziomy; „∞ Spin bez końca” bez zmian.

### Comet: 99 poziomów ze skalibrowaną krzywą trudności (`stars-v17`)

- Mapa Comet ma 99 poziomów zamiast 30. Poziomy 1–30 są bez zmian. Poziomy 31–99: 6 klas, 8 rzędów,
  sufit opada co 5–6 strzałów, a czarne karły są głównym regulatorem trudności (od 2 na poziomie 31,
  do 7 na poziomie 99).
- Krzywą skalibrowano symulatorem „celujący z błędem" (`tools/balance.js`): poziom 31 przechodzi ok. 70%
  gier, poziom 99 ok. 37%, nigdzie mniej niż 10% (320 gier na poziom kluczowy). Pojedyncze łatwiejsze
  poziomy (56, 63, 69 i inne) to celowe wcięcia ratujące układy o trudnym ziarnie.
- `npm run balance -- comet 31 99` symuluje wybrany zakres poziomów Comet.

## 2026-12-14

### Pauza zasłania planszę na poziomach na czas (`stars-v15`)

- Na poziomach na czas zegar stoi, gdy otwarte jest okno albo gra jest w tle. Dotąd plansza była wtedy widoczna
  (pod lekko rozmytym tłem okna), więc „Wróć” → „Zostań” dawało dowolnie dużo czasu na szukanie ruchu. Teraz plansza
  jest wtedy zasłonięta napisem „Pauza”. Na poziomach z limitem ruchów i w innych trybach nic się nie zmienia.

### Tryb Comet (`stars-v14`)

- Nowy przycisk „☄ Comet” w menu otwiera mapę 30 poziomów w stylu „bubble shooter”. Celujesz palcem i puszczasz:
  gwiazda leci z wyrzutni, odbija się od ścian i przykleja do innych. 3+ połączone gwiazdy tej samej klasy znikają,
  a odcięte od sufitu spadają za podwójne punkty.
- Linia celownika pokazuje tor do drugiego odbicia. Stuknięcie wyrzutni albo podglądu „następna” zamienia gwiazdy.
- Sufit opada co 10–6 strzałów (licznik „do sufitu” w HUD). Gwiazda za czerwoną linią kończy poziom.
- Od poziomu 16 czarne karły: nie znikają od dopasowania, spadają po odcięciu.
- Gwiazdki za liczbę strzałów, postęp w zapisie w polu `cometLevels`.
- `tools/balance.js`: `npm run balance -- comet`.

### 199 poziomów (`stars-v13`)

- Mapa ma 199 poziomów. Kto ukończył poziom 99, ma od razu odblokowany 100.
- Poziomy 100–199 to rozdziały po 10 poziomów, każdy z jednym motywem: same planety (6–9), same czarne karły (3–5),
  bez przeszkód z wysokim celem albo planety z karłami (4–6 i 2–3). Kolejność: planety, karły, wysoki cel, mieszane,
  i tak dalej, a ostatni rozdział (190–199) jest mieszany.
- Rozdział zaczyna się łatwiej, niż kończy poprzedni, i trudnieje z każdym poziomem. Kolejne rozdziały są nieco trudniejsze.
- Na mapie nad każdym rozdziałem jest nagłówek z zakresem poziomów i motywem.
- Menu: przycisk „Graj” pokazuje drugą linię z odblokowanym poziomem i gwiazdkami (np. „Poziom 100 · ★ 297 / 597”),
  pod hasłem jest rząd 7 klas gwiazd, które lekko się unoszą (bez ruchu przy ustawieniu „ogranicz animacje”).
  „Jak grać” i nowy przełącznik dźwięku są obok siebie jako mniejsze przyciski. Hasło nie łamie się na wąskim ekranie.
- Tryb „∞ Nieskończoność” nazywa się teraz „∞ Infinity” (jak „⟳ Spin”). Rekord zostaje.

### 99 poziomów i planety, Twist zmienia nazwę na Spin i dostaje poziomy (`stars-v12`)

- Mapa ma 99 poziomów zamiast 60. Kto ukończył poziom 60, ma od razu odblokowany 61.
- Planeta (od poziomu 61): przeszkoda, której nie da się przesunąć ani dopasować, spada razem z gwiazdami. Pęka od jednego
  trafienia: dopasowania na sąsiednim polu, promienia pulsara, wybuchu gwiazdy neutronowej albo czarnej dziury obok.
  Trzy wyglądy: oceaniczna, pustynna, gazowy olbrzym.
- Poziomy 61–70: 4–5 planet. Od 71 dochodzą czarne karły (1 na 71–80, 2 na 81–90, 3 na 91–99), planet jest do 8.
  Cel punktowy rośnie z każdym poziomem. Co drugi poziom jest nadal na czas.
- HUD pokazuje osobne liczniki planet i karłów. Okno startu, przegranej i „Jak grać” opisują planety.
- Tryb „⟳ Twist” nazywa się teraz „⟳ Spin”. Przycisk w menu otwiera mapę Spin z 30 poziomami (zasady poziomów 1–30:
  poziomy na czas od 16, płatne tasowanie od 21, przenoszenie bonusów) i przyciskiem „∞ Spin bez końca”, czyli dawnym
  trybem Twist. Rekord Twist przechodzi do Spin (pole `spin` w zapisie, postęp poziomów Spin w `spinLevels`).
- Gra bez końca w Spin kończy się powrotem na mapę Spin.
- `tools/balance.js`: planety, `npm run balance -- spin` (poziomy Spin i gra bez końca).

## 2026-12-05

### Menu: przyciski trybów w jednym kolorze, „Jak grać” w osobnym oknie (`stars-v11`)

- „∞ Nieskończoność” i „⟳ Twist” mają ten sam błękitny kolor.
- Opis zasad nie wisi już pod przyciskami w menu. Przycisk „Jak grać” otwiera go w osobnym, przewijanym oknie.
  Zamyka je „Zamknij”, stuknięcie obok okna albo przycisk wstecz na Androidzie.
- Przycisk „Jak grać” ma szerokość przycisków trybów, a całe menu jest wyśrodkowane w pionie.

### Tryb Twist (`stars-v9`)

- Nowy przycisk „⟳ Twist” w menu. Stuknięcie punktu, w którym stykają się cztery gwiazdy, obraca blok 2×2 zgodnie
  z ruchem wskazówek zegara. Obrót bez linii wraca na miejsce i nie zabiera ruchu.
- Kropki w narożnikach pól pokazują punkty obrotu, obracany blok ma fioletową ramkę.
- Blok z czarnym karłem się nie obraca. Czarna dziura w bloku pochłania klasę gwiazdy, która zajmie jej miejsce.
- Fale, ruchy na start (20), cele i karły jak w Nieskończoności. Rekord Twist zapisuje się osobno (pole `twist` w zapisie,
  stare zapisy dostają je z wartością domyślną) i jest widoczny w przycisku w menu.
- Podpowiedź (−50 pkt) podświetla cały blok.
- `tools/balance.js`: `npm run balance -- twist`.

## 2026-12-04

### Bez tasowania od poziomu 21, poprawki menu (`stars-v8`, commit `5c24619`)

- Od poziomu 21 plansza bez możliwych ruchów nie tasuje się sama. Okno „Brak ruchów” daje wybór: „Przetasuj (−2 ruchy)”
  (na poziomach na czas −10 s; niedostępne poniżej 3 ruchów albo 15 s) albo „Poddaj się”. Zegar stoi, gdy okno jest otwarte.
- Do poziomu 20 i w trybie nieskończonym tasowanie zostaje darmowe.
- Okno startu poziomu i „Jak grać” ostrzegają o tej zasadzie.
- Menu: „Graj” i „∞ Nieskończoność” mają tę samą szerokość, rekord jest drugą linią w przycisku trybu nieskończonego.
- Przycisk powrotu w grze to okrąg z rysowaną strzałką (wcześniej znak „←”, różny na różnych telefonach). „‹ Menu” na mapie
  ma tę samą strzałkę.
- `tools/balance.js`: płatne tasowanie i kolumna `stuck` (jak często brakuje ruchów).

### Poziomy na czas od poziomu 16 (`stars-v7`, commit `5af4d9c`)

- Co drugi poziom od 16 (16, 18, … 60) ma zegar zamiast limitu ruchów: 65–75 s na poziomach 16–30, 60–65 s na poziomach
  z czarnymi karłami.
- Zegar stoi podczas animacji, przy otwartym oknie i gdy gra jest w tle. W ostatnich 10 s licznik jest czerwony, pulsuje i tyka.
- Cel punktowy zakłada 1 ruch na 3 s (`SECONDS_PER_MOVE` w `www/logic.js`). Gwiazdki liczą się z pozostałego czasu.
- Ikona zegara na mapie i w oknie startu poziomu. Wygrana pokazuje pozostały czas, przegrana „Koniec czasu”.
- Cele punktowe parzystych poziomów 16–60 się zmieniły. Postęp graczy (gwiazdki, odblokowane poziomy) zostaje.

### 60 poziomów, czarne karły i tryb nieskończony (`stars-v6`, commit `06c9f56`)

- Mapa ma 60 poziomów zamiast 30.
- Czarny karzeł (od poziomu 31): przeszkoda, której nie da się przesunąć ani dopasować, spada razem z gwiazdami.
  Pęka od dopasowania na sąsiednim polu albo wybuchu gwiazdy neutronowej (2 trafienia, po pierwszym widać pęknięcia).
  Czarna dziura wsysa sąsiednie karły od razu, promień pulsara przez nie przechodzi, dwie czarne dziury czyszczą wszystko.
- Poziomy 31–60 wymagają punktów i rozbicia wszystkich karłów: 2 na poziomie 31, do 6 na poziomach 55–60.
  Mają więcej ruchów (18–22) i niższy cel punktowy.
- Licznik karłów w HUD, opis w oknie startu poziomu i w „Jak grać”. Tasowanie zostawia karły w miejscu.
- Tryb „∞ Nieskończoność”: jedna plansza, kolejne fale z rosnącym celem (500, +100 na falę, najwyżej 1500), czarne karły
  od fali 3, za zaliczoną falę 10 ruchów plus jeden na karła. Na start 20 ruchów. Rekord (wynik i najdalsza fala) w menu.
- `tools/balance.js`: drugi symulowany gracz (patrzy jeden ruch do przodu i celuje w karły), wybór zakresu poziomów
  (`npm run balance -- 31 60`) i symulacja trybu nieskończonego (`npm run balance -- infinity`).

### Płatne podpowiedzi od poziomu 10 (`stars-v5`, commit `f3a44c1`)

- Do poziomu 9 gra sama podświetla ruch po 7 s bezczynności.
- Od poziomu 10 nie podpowiada sama, a przycisk „Podpowiedź −50” zabiera 50 punktów. Przy mniej niż 50 punktach przycisk
  jest nieaktywny. Ponowne naciśnięcie, gdy para jest już podświetlona, nic nie kosztuje.
- Wyskakujące „−50” przy wyniku, informacja o koszcie w oknie startu poziomu.

## 2026-12-03

### Imię gracza, roadmapa, instrukcje dla agentów (commit `46b9379`)

- Gra pyta o imię przy pierwszym „Graj” (można pominąć), wita w menu i gratuluje po wygranej. Imię zostaje na urządzeniu.
- `ROADMAP.md` i `AGENTS.md`.

### Wersja na iPhone'a i GitHub Pages (commit `4f9086d`)

- PWA: manifest, ikony, service worker z grą offline. Na iPhonie można ją dodać do ekranu początkowego.
- Push na `main` publikuje grę na GitHub Pages.

### MVP na Androida (commit `d9ec753`)

- 30 poziomów match-3 z 7 klasami widmowymi gwiazd, bonusy (pulsar, gwiazda neutronowa, czarna dziura).
- Bonusy, które zostały na planszy, przechodzą na następny poziom.
- APK przez Capacitor, `tools/balance.js` do strojenia celów punktowych.
