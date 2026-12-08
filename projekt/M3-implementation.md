# M3 · Sterowanie i animacja

**Termin z planu:** 9–22 grudnia 2026 r. **Stan na 8.12.2026:** funkcje są na `main`, trwa przebudowa strony.
Po niej wspólny odbiór i tag `m3`.

Po M2 operator widział wynik doby. W M3 może na nią wpływać: wybiera strategię, steruje magazynem, ustawia awarie
i limit eksportu, porównuje strategie na prawdziwych cenach, a makieta pokazuje przepływ prądu w każdej chwili doby.

## Etapy

A – Michał Zieliński (silnik), B – Michał Wnęk (dane, aplikacja, panel).

| Zakres | Kto | PR |
|---|---|---|
| Przepływ prądu na makiecie i odtwarzanie doby | B | [29](https://github.com/M-zielson/po2026/pull/29) |
| Praca obiektów na makiecie, dzień i noc | B | [30](https://github.com/M-zielson/po2026/pull/30) |
| Strategia cenowa, ceny z pliku CSV | A | [31](https://github.com/M-zielson/po2026/pull/31) |
| Dziennik zdarzeń doby, eksport CSV z dziennikiem | B | [32](https://github.com/M-zielson/po2026/pull/32) |
| Porównanie strategii z korektą o magazyn | B | [33](https://github.com/M-zielson/po2026/pull/33) |
| Prawdziwe ceny RCE z PSE z cache | B | [34](https://github.com/M-zielson/po2026/pull/34) |
| Walidacja ustawień operatora | B | [35](https://github.com/M-zielson/po2026/pull/35) |
| Sterowanie w panelu: tryb magazynu, awarie, limit eksportu | B | [36](https://github.com/M-zielson/po2026/pull/36) |
| Wykonanie ustawień w silniku: `ManualOverride`, `ExportLimit`, `OutageSchedule` | A | [37](https://github.com/M-zielson/po2026/pull/37) |
| Awarie i limit na wykresach, uszkodzone obiekty na makiecie | B | [38](https://github.com/M-zielson/po2026/pull/38) |
| Wspólny zegar odtwarzania panelu i makiety, pauza i reset wyniku | A | [40](https://github.com/M-zielson/po2026/pull/40) |
| Pasek czasu zawsze na ekranie, linia kwadransa na wykresach, stała wysokość makiety | B | [43](https://github.com/M-zielson/po2026/pull/43) |
| Przebudowa panelu: kalendarz z dostępnymi dniami i ciekawymi dobami | B | [44](https://github.com/M-zielson/po2026/pull/44) |
| Przebudowa panelu: przełączniki, czcionka, wspólne kolory panelu i makiety | B | [45](https://github.com/M-zielson/po2026/pull/45) |
| Przebudowa panelu: wynik na żywo bez „Symuluj”, różnica do ustawień domyślnych z przyczyną | B | [46](https://github.com/M-zielson/po2026/pull/46) |
| Przebudowa panelu: oś doby zamiast trzech wykresów, dziennika i paska czasu | B | [47](https://github.com/M-zielson/po2026/pull/47) |
| Jeden ekran: makieta nad osią doby, obok koszt i ustawienia | B | [48](https://github.com/M-zielson/po2026/pull/48) |
| Porównanie strategii na żywo i na wspólnej osi czasu, układ na telefon | B | [48](https://github.com/M-zielson/po2026/pull/48) |

## Decyzje

- **Awaria budynku wyłącza same panele.** Mieszkańcy nadal zużywają prąd, więc awaria pokazuje utratę produkcji,
  a nie zniknięcie odbiorcy.
- **„Trzymaj do 17:00”** liczy się w czasie osiedla. Do tej godziny magazyn może się ładować, ale się nie
  rozładowuje. Od 17:00 decyduje wybrana strategia.
- **Najpierw tryb magazynu, potem limit eksportu.** `ExportLimit` opakowuje `ManualOverride`, a ten wybraną strategię,
  więc limit obowiązuje w każdym trybie. Jeśli magazyn nie przyjmie nadwyżki, silnik zmniejsza produkcję paneli
  i wiatraka. Bilans energii zgadza się wtedy w każdym kroku.
- **Awaria magazynu ma pierwszeństwo** przed trybem „ładuj teraz”. Energia w magazynie nie zmienia się do końca awarii.
- **Przyłącze sieci nie może się zepsuć.** Bez sieci osiedle nie zbilansuje doby, a pracy wyspowej nie modelujemy.
- **Porównanie strategii ma wspólne z widokiem „Doba” ustawienia oprócz trybu magazynu**, bo zastąpiłby on decyzje
  obu strategii. Osobny formularz pozwalał porównywać inny dzień niż ten na głównym ekranie.
- **Kolor znaczy wszędzie to samo.** Oś, dziennik i makieta biorą kolory z jednego pliku (`palette.ts`),
  a czerwony jest tylko dla awarii i błędów. Wcześniej czerwony był też pobór z sieci.
- **Oś i makieta pokazują ustawienia z wyniku**, a nie z formularza. Po błędzie obliczeń na ekranie zostaje
  poprzedni wynik, a formularz ma już nowe ustawienia.
- **Doba liczy się sama po każdej zmianie.** Serwer liczy ją w kilkanaście milisekund, więc przycisk „Symuluj” tylko
  pozwalał oglądać wynik niezgodny z formularzem.
- **Po przeliczeniu zostaje wybrana godzina** (wcześniej wynik wracał do 00:00). Przy liczeniu na żywo powrót
  do północy po każdej zmianie nie pozwalałby zobaczyć jej skutku.
- **Jedna oś doby zamiast trzech wykresów.** Cena, magazyn i sieć są pod sobą na wspólnej osi czasu, więc przyczynę
  i skutek widać bez przewijania. Promieniowanie zniknęło z ekranu, bo prawie powtarza kształt produkcji; jest w CSV.
- **Jeden ekran zamiast panelu i osobnego widoku osiedla.** Skutek ustawień widać naraz w koszcie, na makiecie i na osi.
  Pasek czasu zniknął, bo tę samą rolę ma oś, a dane techniczne obiektów przeszły do rozwijanej tabeli.
- **Kółko i palec w pionie przewijają stronę także nad makietą.** Na osobnym widoku mogły przybliżać i przechylać kamerę,
  ale na głównym ekranie blokowałyby przewijanie. Makietę przybliżają przyciski, Ctrl z kółkiem i dwa palce.
- **Jedna oś czasu w obu widokach zamiast biblioteki wykresów.** Porównanie używa tej samej osi co doba, z tą samą godziną.
  ECharts rysował już tylko dwa wykresy, które na telefonie były nieczytelne, więc zniknął z projektu.
- **Na telefonie koszt jest pod osią, tuż nad ustawieniami.** Nad makietą znikałby z ekranu w chwili zmiany ustawień.
- **Przyczynę różnicy w koszcie strona podaje tylko wtedy, gdy wynika z liczb.** Gdy import i eksport zmieniły koszt
  podobnie, zdania nie ma i wystarczają różnice przy liczbach.

Dokładne zasady są w README: [Sterowanie silnikiem M3](README.md#sterowanie-silnikiem-m3),
[Walidacja zapytania](README.md#walidacja-zapytania) i [Widok Doba](README.md#widok-doba).

## Odbiór całego M3

Odbiór robimy razem na aktualnym `main`. Wszystkie dni ze scenariusza mają pogodę i ceny zapisane w repo,
więc wystarczy komputer bez internetu (po zbudowaniu projektu).

```bash
cd projekt
mvn -B clean verify
java -jar vpp-app/target/vpp-app.jar --serve
```

Strona: <http://localhost:7070/#/doba>. Pogoda prawdziwa, ceny RCE i strategia regułowa są ustawione domyślnie.
Przed każdym punktem kliknij **Wyczyść** pod ustawieniami. Doba przelicza się sama po każdej zmianie.
**Wyczyść** nie zmienia strategii, więc po wierszu ze strategią cenową wróć do regułowej.

### Doba 21.06.2025

| Ustawienie | Produkcja [kWh] | Import [kWh] | Eksport [kWh] | Samowystarczalność | Koszt dnia [zł] |
|---|---:|---:|---:|---:|---:|
| domyślne | 1477,8 | 505,1 | 668,8 | 63,6% | 344,07 |
| strategia cenowa | 1477,8 | 709,1 | 880,0 | 48,9% | 432,25 |
| awaria: Blok 1 (panele) 10:00–14:00 | 1364,7 | 505,1 | 555,8 | 63,6% | 338,67 |
| awaria: Magazyn energii 18:00–20:00 | 1477,8 | 505,1 | 668,8 | 63,6% | 327,94 |
| limit eksportu 50 kW | 1110,9 | 505,1 | 302,0 | 63,6% | 323,07 |
| limit eksportu 0 kW | 809,0 | 505,1 | 0,0 | 63,6% | 311,17 |
| magazyn: ładuj teraz | 1477,8 | 895,5 | 880,0 | 35,5% | 554,80 |
| magazyn: trzymaj do 17:00 | 1477,8 | 600,3 | 774,5 | 56,7% | 392,71 |

**Dlaczego awaria paneli i limit eksportu obniżają koszt?** 21.06 w południe cena RCE jest ujemna, więc za oddawanie
prądu do sieci osiedle płaci. Mniejszy eksport w tych godzinach to mniejsza strata. Awaria magazynu o 18:00
też pomaga, bo energia zostaje na godziny po 20:00, gdy prąd jest droższy. To cecha tego dnia, nie reguła:
w dniu z dodatnimi cenami awaria kosztuje (patrz niżej).

### Inne dni

| Dzień i ustawienie | Kwadranse | Produkcja [kWh] | Koszt dnia [zł] |
|---|---:|---:|---:|
| 18.10.2025, domyślne | 96 | 1145,6 | 257,42 |
| 18.10.2025, awaria: Wiatrak 00:00 – koniec doby | 96 | 738,4 | 430,37 |
| 26.10.2025 (zmiana czasu), domyślne | 100 | 1056,6 | 170,16 |
| 26.10.2025, awaria: Wiatrak 02:00–03:00 | 100 | 1031,5 | 171,22 |

Godzina 02:00–03:00 występuje 26.10.2025 dwa razy, więc ta awaria trwa 8 kwadransów, a nie 4.

### Automatyczne sprawdzanie tabel

`M3AcceptanceTest` uruchamia wszystkie 12 wierszy powyższych tabel przez `SimulationService`,
z prawdziwym silnikiem, pogodą i cenami RCE z repozytorium. Pobieranie danych z sieci jest
zablokowane w testach. Każdy scenariusz sprawdza bilans wszystkich kroków oraz źródło cen,
żeby brak cache nie zastąpił cen RCE danymi syntetycznymi. Dla limitów 0 i 50 kW sprawdza
również eksport w każdym kwadransie.

Tolerancja odpowiada dokładności tabel — 0,05 kWh dla energii, 0,05 punktu procentowego
dla samowystarczalności i 0,005 zł dla kosztu. Testy są częścią standardowego `mvn test`.
Sam zestaw scenariuszy można uruchomić z katalogu `projekt/` poleceniem

```bash
mvn -B -pl vpp-app -am -Dtest=M3AcceptanceTest -Dsurefire.failIfNoSpecifiedTests=false test
```

Odbiór wyglądu strony i animacji wykonujemy wspólnie według poniższej listy.

Sprawdzenie lokalne 8.12.2026 — `test-compile`, `test` i `verify` zakończone sukcesem,
386 testów JVM (w tym 12 scenariuszy odbioru) i 157 testów frontendu. Na lokalnym JDK 27
użyto `-Djacoco.skip=true`, ponieważ obecna wersja agenta JaCoCo nie obsługuje tego JDK.
Pomiar pokrycia pozostaje częścią standardowego CI na JDK 25.

Po poprawkach odtwarzania (PR 43) `mvn -B clean verify` z JaCoCo też przechodzi:
389 testów JVM i 158 testów frontendu.

### Lista kontrolna

- [ ] `mvn -B clean verify` i CI na `main` są zielone.
- [ ] Wyniki na stronie zgadzają się z obiema tabelami.
- [ ] Na ekranie 1440 × 900 przy domyślnych ustawieniach widać naraz koszt, ustawienia, całą makietę i całą oś doby.
- [ ] Dawne adresy `#/panel` i `#/osiedle` otwierają widok „Doba”.
- [ ] Kółko myszy nad makietą przewija stronę, a z klawiszem Ctrl przybliża makietę.
- [ ] Na telefonie palec w pionie przewija stronę i nie przechyla makiety, a w poziomie ją obraca.
- [ ] Awaria Bloku 1 10:00–14:00 dnia 21.06.2025: pod kosztem jest „5,40 zł taniej niż przy ustawieniach domyślnych”,
      a pod wynikiem przyczyna z ujemną ceną i 113,0 kWh mniejszym eksportem.
- [ ] Wybrana godzina 12:00 zostaje po zmianie strategii, limitu i dnia (także 30.03 i 26.10.2025).
- [ ] Po zatrzymaniu serwera zmiana strategii pokazuje błąd i poprzedni wynik, a po jego uruchomieniu działa **Spróbuj ponownie**.
- [ ] Przy awarii Bloku 1 oś doby ma czerwony pasek „10:00–14:00” i czerwone tło za produkcją, a przy limicie 50 kW
      przerywaną linię w wierszu sieci.
- [ ] Przy limicie 50 kW oś i dziennik doby mają zdarzenie „Eksport obcięty do limitu” o 11:15.
- [ ] Na makiecie o 12:00 panele zepsutego Bloku 1 świecą na czerwono, a pasek pod makietą pokazuje „awaria paneli 10:00–14:00”.
      O 14:00 panele znów są niebieskie, a stan to „sprawny”.
- [ ] Odtwarzanie doby na makiecie działa płynnie: prąd płynie, wirnik się kręci, po zmroku zapalają się okna.
- [ ] Przy odtwarzaniu pionowa linia przesuwa się przez wszystkie wiersze osi, a wartości po lewej się zmieniają.
- [ ] Czas na osi da się zmienić kliknięciem, przeciągnięciem i strzałkami; makieta pokazuje od razu tę samą godzinę.
- [ ] Dwie awarie wiatraka, 10:00–14:00 i 12:00–16:00, kończą się komunikatem o nachodzeniu. Poprzedni wynik zostaje na ekranie.
- [ ] Porównanie strategii dla 21.06.2025 bez dodatkowych ustawień: regułowa tańsza o 88,17 zł,
      bo cenowa kupuje z sieci o 204,0 kWh więcej. Wynik pojawia się bez naciskania przycisku.
- [ ] Porównanie tego dnia na cenach syntetycznych: cenowa tańsza o 41,62 zł po korekcie o magazyn.
- [ ] Awaria, limit i godzina wybrane w widoku „Doba” są też w porównaniu, a zmiana dnia w porównaniu zmienia go w „Dobie”.
- [ ] Na telefonie oba widoki mieszczą się na szerokość, bez przewijania w bok.
- [ ] Po przewinięciu strony w dół nic nie zasłania dziennika i tabeli „Obiekty osiedla”.
- [ ] **Pobierz CSV** zapisuje dobę z ekranu razem z dziennikiem.
- [ ] `java -jar vpp-app/target/vpp-app.jar --date 2025-06-21` podaje w konsoli koszt 344,07 zł, taki jak na stronie.

Gdy wszystko się zgadza, zaznaczamy listę, zmieniamy stan M3 w README na gotowe i dajemy tag `m3`.

## Poza M3

- Wpisy o początku i końcu awarii w dzienniku doby (teraz awarie są w opisie ustawień i na osi doby).
- Progi strategii cenowej liczone z cen danej doby zamiast stałych kwot
  (wniosek z [porównania strategii](README.md#m32--porównanie-strategii)).
- Tryb „dziś na żywo”.
