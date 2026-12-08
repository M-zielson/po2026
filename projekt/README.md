# Symulator VPP – Osiedle Słoneczne

Symulator wirtualnej elektrowni (VPP, *Virtual Power Plant*) jednego osiedla w Krakowie.
Osiedle ma panele fotowoltaiczne na dachach, wiatrak i magazyn energii, a operator decyduje,
jak nimi zarządzać, i widzi skutki na wykresach oraz na animowanej makiecie 3D.

Program odpowiada na pytanie: **ile prądu osiedle wyprodukuje samo, ile musi kupić, ile sprzeda
i ile to kosztuje** – przy prawdziwej pogodzie z danego dnia i przy wybranej strategii sterowania.

Projekt zaliczeniowy z Programowania Obiektowego (AGH, 2026/27).

## Autorzy

| Kto | Zakres |
|---|---|
| **Michał Zieliński** | silnik symulacji (`vpp-engine`): panele, wiatrak, magazyn, odbiorcy, strategie, wykonanie ustawień operatora, pętla symulacji; makieta 3D: bryły, kamera, wybór obiektu |
| **Michał Wnęk** | dane i aplikacja (`vpp-data`, `vpp-app`): pogoda z Open-Meteo, ceny RCE z PSE, wczytywanie osiedla, metryki, dziennik zdarzeń, porównanie strategii, eksport CSV, serwer HTTP; strona z ustawieniami, wynikiem i osią doby; na makiecie: przepływ prądu, praca i awarie obiektów, dzień i noc, odtwarzanie doby |
| wspólnie | kontrakt `vpp-domain`, plik osiedla, diagramy UML, tryb konsolowy |

## Stan projektu

| Kamień milowy | Cel | Stan |
|---|---|---|
| M0 Start | kontrakt `vpp-domain`, szkielet modułów, CI, diagramy | ✅ gotowe |
| [M1 Szkielet end-to-end](M1-implementation.md) | tryb konsolowy liczy dobę z danych syntetycznych i zapisuje CSV | ✅ gotowe |
| [M2 Bateria i aplikacja](M2-implementation.md) | prawdziwa pogoda, bateria i wiatrak, panel z wykresami, makieta 3D | ✅ gotowe |
| [M3 Sterowanie i animacja](M3-implementation.md) | zmiana strategii, sterowanie magazynem, awarie, animowana scena | 🔄 funkcje gotowe, trwa przebudowa strony; potem wspólny odbiór według scenariusza i tag `m3` |
| M4 Stabilizacja | pokrycie testami ≥ 80%, dokumentacja, poprawki | ⏳ po odbiorze M3 |

Termin oddania: 27.01.2027.

## Architektura

Wielomodułowy projekt Maven w czystej Javie 25. Silnik nie wie nic o plikach, HTTP ani interfejsie
użytkownika, a moduły silnika i danych **nie zależą od siebie** – rozmawiają wyłącznie przez wspólny
kontrakt w `vpp-domain`.

```
              vpp-domain  (kontrakt: rekordy i interfejsy)
               ▲        ▲
               │        │
        vpp-engine    vpp-data
               ▲        ▲
               └── vpp-app ──┘   (składa wszystko w całość)
```

| Moduł | Zawartość | Zależy od |
|---|---|---|
| `vpp-domain` | rekordy przepływające między modułami (`EstateConfig`, `OperatorSettings`, `Timeline`, `Conditions`, `StepResult`, `AssetFlow`…) i interfejsy (`WeatherProvider`, `PriceProvider`, `SimulationListener`, `DispatchStrategy`…) | – |
| `vpp-engine` | modele elementów osiedla, magazyn, strategie sterowania, awarie i limit eksportu, pętla symulacji | `vpp-domain` |
| `vpp-data` | pogoda (Open-Meteo, dane syntetyczne), ceny energii (RCE z PSE, syntetyczne, CSV), wczytywanie osiedla, metryki, porównanie strategii, dziennik zdarzeń, eksport CSV | `vpp-domain` |
| `vpp-app` | tryb konsolowy (`Main`) i serwer HTTP (`WebServer`, Javalin) z API i stroną z `vpp-frontend` | wszystkie powyższe |
| `vpp-frontend` | strona w przeglądarce: widok doby (ustawienia, makieta 3D i oś doby) i porównanie strategii (Vite, React, TypeScript); budowana przez Mavena do jara | API z `vpp-app` |

Kontrakt `vpp-domain` zmieniamy tylko osobnym Pull Requestem, który zatwierdzają obaj autorzy.

### Struktura katalogów

```
projekt/
├── pom.xml          parent Maven
├── data/            estate.json, weather-cache/ i price-cache/ (dni pogody i cen do pracy bez internetu)
├── uml/             diagramy PlantUML
├── vpp-domain/
├── vpp-engine/
├── vpp-data/
├── vpp-frontend/    strona (React + TypeScript)
└── vpp-app/
```

## Konwencje

- **Jednostki:** moc w kW, energia w kWh, czas przez `java.time` (`Instant` dla chwil, `LocalTime`
  dla godzin w ciągu doby). Nazwy pól mówią o jednostce: `powerKw`, `capacityKwh`, `pricePlnPerKwh`.
- **Krok symulacji:** domyślnie 15 minut, doba od lokalnej północy do północy – zwykle 96 kroków,
  w dni zmiany czasu 92 albo 100.
- **Znaki** na poziomie całego osiedla (`StepResult`):

  | Pole | `+` | `−` |
  |---|---|---|
  | `batteryKw` | ładowanie magazynu | rozładowanie |
  | `gridKw` | import z sieci (kupujemy) | eksport do sieci (sprzedajemy) |

  `productionKw` (panele + wiatrak) i `consumptionKw` (budynki) są zawsze ≥ 0.
- **Bilans energii** w każdym kroku:

  ```
  productionKw + gridKw = consumptionKw + batteryKw
  ```

- **Moc pojedynczego elementu** (`AssetFlow`) to dwie nieujemne wartości z punktu widzenia sieci
  osiedla: `productionKw` (oddaje) i `consumptionKw` (pobiera). Budynek ma obie naraz – panele na
  dachu i zużycie mieszkań.
- Kod po angielsku, Javadoc, komentarze i dokumentacja po polsku.

## Model fizyczny i strategie

Wszystkie wzory liczą moc w jednym kroku doby. Źródła prądu dziedziczą po klasie abstrakcyjnej
`AbstractGenerator` (wzorzec Template Method): metoda `powerKw(Conditions)` sprawdza stan zasobu
(`RUNNING`, `FAILED`, `DISABLED`), a moc surową `rawPowerKw(Conditions)` z klasy pochodnej przycina
do przedziału $[0, P_{\text{rated}}]$.

### Panele fotowoltaiczne (`SolarPanel`)

Moc zależy od promieniowania padającego na panel i od temperatury powietrza:

$$P_{\text{raw}} = P_{\text{peak}} \cdot \frac{G}{1000} \cdot \max\left(0,\ 1 + \gamma \cdot (T - 25)\right)$$

$$P_{\text{PV}} = \min\left(P_{\text{peak}}, P_{\text{raw}}\right)$$

- $P_{\text{peak}} = A \cdot \eta \cdot 1\ \text{kW/m}^2$ – moc szczytowa w warunkach STC (1000 W/m², 25°C), w pliku osiedla `pvPeakKw`,
- $G$ – promieniowanie na płaszczyznę panelu [W/m²],
- $T$ – temperatura powietrza [°C],
- $\gamma = -0{,}004$ na °C – spadek mocy paneli krzemowych o 0,4% na każdy stopień powyżej 25°C.

### Turbina wiatrowa (`WindTurbine`)

Moc zależy od prędkości wiatru $v$ na wysokości 80 m:

```math
P_{\text{wind}}(v) = \begin{cases}
0 & v \le v_{\text{in}} \ \text{lub}\ v \ge v_{\text{out}} \\
P_{\text{rated}} \cdot \dfrac{v^3 - v_{\text{in}}^3}{v_{\text{r}}^3 - v_{\text{in}}^3} & v_{\text{in}} < v < v_{\text{r}} \\
P_{\text{rated}} & v_{\text{r}} \le v < v_{\text{out}}
\end{cases}
```

Domyślne progi (`WindThresholds`):

| Próg | Prędkość | Znaczenie |
|---|---:|---|
| $v_{\text{in}}$ | 3 m/s | start turbiny |
| $v_{\text{r}}$ | 12 m/s | moc znamionowa (`ratedPowerKw`) |
| $v_{\text{out}}$ | 25 m/s | odłączenie przy zbyt silnym wietrze |

### Odbiorcy (`ApartmentBlock`, `House`, `School`)

Zużycie bloków i domów ma szczyt poranny i wieczorny, rośnie w chłodne dni i jest mnożone przez liczbę
lokali (`dwellings`). Szkoła pobiera najwięcej w godzinach lekcji w dni robocze. Wzór i parametry:
[Model poboru](#model-poboru-m1).

### Magazyn energii (`Battery`)

Magazyn ma pojemność $E_{\text{cap}}$ (`capacityKwh`), moc $P_{\text{max}}$ w obu kierunkach
(`ratedPowerKw`) i sprawność całego cyklu $\eta_{\text{rt}}$ (domyślnie 0,90), rozłożoną po równo na
ładowanie i rozładowanie: $\eta = \sqrt{\eta_{\text{rt}}}$. Domyślnie pracuje w zakresie 0–100% pojemności
i zaczyna dobę naładowany w 50%.

Żądaną moc magazyn najpierw przycina do $[-P_{\text{max}}, P_{\text{max}}]$, a potem do tego, co się
w nim zmieści albo co jest w nim dostępne ($\Delta t$ – długość kroku w godzinach).

Ładowanie ($P_{\text{req}} \ge 0$):

$$P_{\text{bat}} = \min\left(P_{\text{req}}, \frac{E_{\text{max}} - E}{\eta \cdot \Delta t}\right), \qquad E' = E + P_{\text{bat}} \cdot \eta \cdot \Delta t$$

Rozładowanie ($P_{\text{req}} < 0$):

$$P_{\text{bat}} = -\min\left(-P_{\text{req}}, \frac{(E - E_{\text{min}}) \cdot \eta}{\Delta t}\right), \qquad E' = E + \frac{P_{\text{bat}} \cdot \Delta t}{\eta}$$

Zbyt duże żądanie nie jest błędem: magazyn zwraca moc, którą naprawdę zrealizował, a resztę bilansuje
przyłącze sieciowe. Magazyn liczy też równoważne pełne cykle: $\text{EFC} = \sum |\Delta E| / (2 \cdot E_{\text{cap}})$.

### Strategie sterowania (`DispatchStrategy`)

W każdym kroku silnik liczy bilans osiedla bez magazynu, strategia podaje żądaną moc magazynu, a po jej
przycięciu przez `Battery` z bilansu wynika moc na przyłączu:

$$P_{\text{net}} = P_{\text{produkcja}} - P_{\text{zużycie}}, \qquad P_{\text{grid}} = P_{\text{bat}} - P_{\text{net}}$$

- **Regułowa** (`RuleBasedStrategy`): nadwyżka ładuje magazyn, niedobór go rozładowuje
  z mocą ograniczoną do mocy znamionowej magazynu
  ($P_{\text{req}} = \min(P_{\text{max}}, \max(-P_{\text{max}}, P_{\text{net}}))$).
  Przy braku magazynu żądana moc wynosi 0. Dopiero to, czego magazyn nie przyjmie albo nie odda,
  trafia do sieci lub jest z niej kupowane.
- **Cenowa** (`PriceBasedStrategy`): poniżej dolnego progu ceny ładuje z pełną mocą, także z sieci;
  powyżej górnego rozładowuje z pełną mocą, także na sprzedaż. Między progami i na samych progach działa
  jak regułowa. Progi i wyniki: [Strategia cenowa](#m31--strategia-cenowa).

Ustawienia operatora to dwie kolejne strategie, które opakowują wybraną (wzorzec Decorator):

- **`ManualOverride`** – tryb magazynu: `AUTO` (decyduje strategia), `CHARGE_NOW` (ładuj z pełną mocą, także
  z sieci) albo `HOLD_FOR_EVENING` (do 17:00 bez rozładowania, ładowanie dozwolone),
- **`ExportLimit`** – limit eksportu: zwiększa ładowanie magazynu, żeby $-P_{\text{grid}}$ nie przekroczyło limitu.
  Jeśli magazyn nie przyjmie całej nadwyżki, `VirtualPowerPlant` zmniejsza produkcję paneli i wiatraka.

Dokładne zasady, razem z awariami: [Sterowanie silnikiem M3](#sterowanie-silnikiem-m3).

## Plik osiedla `estate.json`

Osiedle jest opisane w pliku [`data/estate.json`](data/estate.json) – zmiana liczb nie wymaga
zmiany kodu. Wczytuje go klasa `EstateLoader` z modułu `vpp-data`.

```json
{
  "name": "Osiedle Słoneczne",
  "location": { "latitude": 50.0717, "longitude": 20.0377, "zone": "Europe/Warsaw" },
  "assets": [
    { "id": "block-1", "type": "APARTMENT_BLOCK", "name": "Blok 1", "pvPeakKw": 30, "dwellings": 40, "position": { "x": -60, "z": -40 } },
    { "id": "wind-1",  "type": "WIND_TURBINE",    "name": "Wiatrak", "ratedPowerKw": 50 },
    { "id": "battery", "type": "BATTERY",         "ratedPowerKw": 100, "capacityKwh": 200 },
    { "id": "grid",    "type": "GRID",            "ratedPowerKw": 250 }
  ]
}
```

### Lokalizacja

| Pole | Opis |
|---|---|
| `latitude` | szerokość geograficzna, od −90 do 90 |
| `longitude` | długość geograficzna, od −180 do 180 |
| `zone` | strefa czasowa w formacie IANA, np. `Europe/Warsaw` |

### Elementy osiedla

| Pole | Opis | Dotyczy |
|---|---|---|
| `id` | unikalny identyfikator, np. `block-1` | wszystkich (wymagane) |
| `type` | rodzaj elementu – patrz niżej | wszystkich (wymagane) |
| `name` | nazwa do wyświetlenia; domyślnie równa `id` | wszystkich |
| `pvPeakKw` | moc szczytowa paneli na dachu [kW] | budynków |
| `ratedPowerKw` | moc znamionowa [kW] | wiatraka, magazynu (moc ładowania/rozładowania), przyłącza |
| `capacityKwh` | pojemność [kWh] | magazynu |
| `dwellings` | liczba mieszkań, skaluje zużycie | budynków |
| `position` | położenie na makiecie 3D w metrach (`x` na wschód, `z` na południe); domyślnie `(0, 0)` | wszystkich |

Pominięte pola liczbowe mają wartość 0.

| `type` | Element |
|---|---|
| `APARTMENT_BLOCK` | blok mieszkalny |
| `HOUSE` | dom jednorodzinny |
| `SCHOOL` | szkoła |
| `WIND_TURBINE` | wiatrak |
| `BATTERY` | magazyn energii |
| `GRID` | przyłącze do sieci |

### Reguły walidacji

Plik niespełniający którejkolwiek reguły jest odrzucany z wyjątkiem `InvalidEstateException`,
którego komunikat wskazuje plik, element i problem (przy błędzie składni także numer linii):

- osiedle ma nazwę, lokalizację i co najmniej jeden element,
- `id` elementów są niepuste i unikalne,
- żadna wartość liczbowa nie jest ujemna,
- wiatrak ma `ratedPowerKw > 0`, magazyn ma `capacityKwh > 0` i `ratedPowerKw > 0`,
- jest **dokładnie jedno** przyłącze `GRID` i **najwyżej jeden** magazyn `BATTERY`,
- nieznane pola są błędem – literówka typu `ratedPowerKW` nie zostanie po cichu zignorowana.

## Prawdziwa pogoda (Open-Meteo)

`OpenMeteoWeatherProvider` z modułu `vpp-data` (pakiet `weather`) pobiera prawdziwą pogodę z
[Open-Meteo](https://open-meteo.com) – bez klucza, do użytku niekomercyjnego. To druga
implementacja interfejsu `WeatherProvider`, wymienna z pogodą syntetyczną bez zmian w silniku.

| Źródło | Zakres dat | Rozdzielczość |
|---|---|---|
| Forecast API (`api.open-meteo.com`) | ok. 92 dni wstecz do 15 dni naprzód | co 15 minut (`minutely_15`) |
| Historical Weather API (`archive-api.open-meteo.com`) | starsze dni | co godzinę (`hourly`) |

Pobierane wielkości: `global_tilted_irradiance` (promieniowanie na panel nachylony pod kątem
`PANEL_TILT_DEG` = 35°, zwrócony na południe), `wind_speed_80m` [m/s], `temperature_2m` [°C],
`cloud_cover` [%].

**Dopasowanie do kroków doby.** Zapytanie obejmuje wszystkie dni UTC, w które wpada lokalna doba
(np. doba 1.10 czasu letniego zaczyna się 30.09 o 22:00 UTC), więc dni zmiany czasu (92 i 100
kroków) wychodzą poprawnie. Promieniowanie w Open-Meteo to średnia z okresu **kończącego się**
o podanej godzinie – krok 12:00–12:15 dostaje wartość z 12:15 (przy danych godzinowych: z pełnej
godziny, w której leży krok). Temperatura, wiatr i zachmurzenie to wartości chwilowe; przy danych
godzinowych interpolujemy je liniowo.

**Błędy.** Brak sieci (limit 10 s), błąd HTTP, odrzucone zapytanie (np. data poza zakresem),
brakująca wartość albo dzień dalej niż 15 dni naprzód kończą się wyjątkiem
`WeatherUnavailableException` z czytelnym komunikatem.

**Testy** nie łączą się z internetem: interfejs `HttpFetcher` pozwala podstawić prawdziwe
odpowiedzi Open-Meteo nagrane w `vpp-data/src/test/resources/open-meteo/`.

### Cache pogody i praca bez internetu

`CachingWeatherProvider` (wzorzec **Decorator**) sam jest `WeatherProvider` i opakowuje inny
`WeatherProvider` – w trybie konsolowym `OpenMeteoWeatherProvider`. Dzień zapisany w pliku
`data/weather-cache/<szerokość>_<długość>/<data>.json` czyta z dysku, bez wołania Open-Meteo;
w przeciwnym razie pobiera pogodę i zapisuje plik.

- Zapisuje tylko doby, które już się skończyły – prognoza na dziś i jutro jeszcze się zmienia.
- Uszkodzony albo niepasujący plik (inne miejsce, strefa, krok) oznacza ponowne pobranie,
  a błąd zapisu tylko ostrzeżenie w logu – cache nigdy nie psuje wyniku.
- Zapis przez plik tymczasowy i przeniesienie, żeby nikt nie odczytał pliku zapisanego do połowy.

**Dni zapisane w repo** – działają bez internetu (sprawdza to `SavedWeatherDaysTest`):

| Dzień | Dlaczego |
|---|---|
| 2025-06-21 | słoneczne przesilenie letnie – najwięcej produkcji PV |
| 2025-10-18 | najbardziej wietrzny dzień jesieni 2025 |
| 2026-02-01 | pochmurny i mroźny dzień zimy – prawie brak PV, dużo ogrzewania |
| 2025-03-30, 2025-10-26 | dni zmiany czasu (92 i 100 kroków) |
| 2026-10-27 | słoneczny jesienny dzień z danych co 15 minut (Forecast API) |

Katalog `data/weather-cache/` jest w `.gitignore`, żeby dni pobierane przy zwykłej pracy nie
zaśmiecały repo. Nowy dzień demo dodaje się jawnie: `git add -f projekt/data/weather-cache/...`.

## Prawdziwe ceny (PSE RCE)

`PseRcePriceProvider` z modułu `vpp-data` (pakiet `price`) pobiera **Rynkową Cenę Energii (RCE)**
z publicznego [API raportów PSE](https://api.raporty.pse.pl) – bez klucza. To kolejna implementacja
interfejsu `PriceProvider`, obok cen syntetycznych i pliku CSV, wymienna bez zmian w silniku.
Ceny RCE są domyślnym źródłem cen na stronie, w API i w konsoli.

- **Zapytanie:** `GET https://api.raporty.pse.pl/api/rce-pln?$filter=business_date eq 'RRRR-MM-DD'` –
  jedna doba handlowa (czas polski), notowania co 15 minut. Odpowiedź może mieć kilka stron (`nextLink`).
- **Jednostki:** `rce_pln` jest w PLN/MWh – dzielimy przez 1000 (PLN/kWh). Ceny bywają **ujemne**:
  21.06.2025 o 13:00 RCE wynosiło −87,46 zł/MWh, czyli za oddanie energii do sieci się płaci.
- **Czas:** `dtime_utc` to **koniec** kwadransu w UTC, więc krok zaczyna się 15 minut wcześniej.
  Lokalnego pola `dtime` nie używamy – w dniu zmiany czasu ma postać „02a:15”. Dni zmiany czasu mają
  92 i 100 kwadransów i wychodzą poprawnie.
- **Zakres dat:** kwadransowe RCE jest od **2024-06-14**; dobę D PSE publikuje ok. 14:00 dnia D−1.
  Dla dni wcześniejszych i dalszych niż jutro provider od razu zgłasza brak notowań, bez zapytania do API.
- **Uproszczenie:** RCE to cena **hurtowa** – po niej prosumenci w net-billingu sprzedają nadwyżki.
  Nie zawiera opłat dystrybucyjnych, akcyzy ani VAT, więc koszt dnia w symulatorze to koszt energii
  po cenach rynkowych, a nie rachunek osiedla. Tę samą cenę stosujemy przy imporcie i eksporcie.

![Cena RCE na osi doby – 21.06.2025, ujemna cena w słoneczne południe](docs/img/ceny-rce.png)

**Cache.** `CachingPriceProvider` (wzorzec **Decorator**, jak `CachingWeatherProvider`) zapisuje dobę
w `data/price-cache/<data>.csv` – w formacie pliku cen `time,pricePlnPerKwh` (patrz
[Strategia cenowa](#m31--strategia-cenowa)), więc taki plik można też podać w `--prices-csv`.
Zapisuje tylko pełną dobę, przez plik tymczasowy; uszkodzony plik oznacza ponowne pobranie, a błąd zapisu
tylko ostrzeżenie w logu. W repo są ceny dla tych samych dni co pogoda (sprawdza to `SavedPriceDaysTest`),
katalog jest w `.gitignore` – nowy dzień dodaje się przez `git add -f projekt/data/price-cache/...`.

**Zapas syntetyczny.** Brak cen – inaczej niż brak pogody – nie przerywa symulacji. Gdy RCE nie ma
(dzień przed 2024-06-14, za dwa dni, brak internetu dla dnia spoza cache, błąd PSE), `SimulationService`
liczy dobę na cenach syntetycznych z seeda, a w odpowiedzi zwraca `priceSource` z powodem. Strona pokazuje
wtedy komunikat pod wyborem cen, a konsola wypisuje go w linii `Ceny:`. Kolejność: `--prices-csv` (plik),
potem wybrane źródło (`pse` albo `synthetic`).

**Certyfikat TLS.** Serwer PSE ma certyfikat wystawiony przez *Certum Trusted Root CA*. Ten certyfikat
główny jest w magazynach systemów (macOS, Windows, Linux), ale `cacerts` zależy od dystrybucji JDK:
Temurin (lista Mozilli, z niego korzysta CI) go ma, a w Oracle JDK 25 **go nie ma** – wtedy Java odrzuca
połączenie (`PKIX path building failed`). Dołączamy publiczny certyfikat główny Certum
(`vpp-data/src/main/resources/tls/certum-trusted-root-ca.pem`, SHA-256
`FE:76:96:57:…:E1:AE:78:FD`) i `TrustedRoots` dokłada go do domyślnych certyfikatów JDK – **tylko**
w kliencie HTTP dla PSE, więc ceny działają na każdej dystrybucji. Zaufanie całej JVM i połączenia
z Open-Meteo się nie zmieniają.

**Testy** nie łączą się z internetem: prawdziwe odpowiedzi PSE (zwykła doba i oba dni zmiany czasu)
są nagrane w `vpp-data/src/test/resources/pse/`.

## Format pliku CSV z wynikami

Wyniki symulacji doby zapisuje klasa `CsvExporter` z modułu `vpp-data`: nagłówek i jeden wiersz
na krok (zwykle 96 wierszy). Separator przecinek, kropka dziesiętna, kodowanie UTF-8, liczby z
3 miejscami po przecinku.

| Kolumna | Opis |
|---|---|
| `time` | początek kroku, czas lokalny z przesunięciem strefy, np. `2026-11-13T17:45+01:00` |
| `production_kw` | produkcja paneli i wiatraka [kW] |
| `consumption_kw` | zużycie budynków [kW] |
| `battery_kw` | moc magazynu [kW]: + ładowanie, − rozładowanie |
| `grid_kw` | wymiana z siecią [kW]: + import, − eksport |
| `import_kw`, `export_kw` | import i eksport osobno, oba ≥ 0 [kW] |
| `battery_soc_kwh` | stan naładowania magazynu na końcu kroku [kWh] |
| `price_pln_per_kwh` | cena energii [PLN/kWh] |
| `irradiance_wm2` | promieniowanie na nachylony panel [W/m²] |
| `wind_ms` | prędkość wiatru na 80 m [m/s] |
| `temperature_c` | temperatura powietrza [°C] |
| `cloud_pct` | zachmurzenie [%] |
| `events` | zdarzenia z [dziennika doby](#dziennik-zdarzeń-doby) w tym kwadransie, rozdzielone `; `; zwykle puste |

Pole `events` z przecinkiem (np. `"Szczyt poboru z sieci: 42,3 kW"`) jest w cudzysłowie, zgodnie z RFC 4180 –
Excel i biblioteki CSV czytają je jako jedną kolumnę.

Przesunięcie strefy w kolumnie `time` sprawia, że w dniu zmiany czasu powtórzona godzina 02:00–03:00
jest jednoznaczna (`02:15+02:00` i `02:15+01:00`). W polskim Excelu plik otwiera się przez
*Dane → Z tekstu/CSV* (separator: przecinek).

## Dziennik zdarzeń doby

Dziennik zbiera najważniejsze chwile doby, np. „17:45 Magazyn rozładowany”. Robi to klasa
`EventLogListener` z `vpp-data` – **słuchacz symulacji (wzorzec Observer)**: implementuje
`SimulationListener` z kontraktu, a silnik powiadamia go o każdym kroku tak samo jak pasek postępu
w konsoli. `SimulationService` tworzy nowy dziennik dla każdej doby, więc dostaje go i API, i tryb konsolowy.

| Zdarzenie (`EventType`) | Skąd | Kiedy |
|---|---|---|
| `BATTERY_FULL` | `onBatteryFull` silnika | magazyn właśnie się zapełnił |
| `BATTERY_EMPTY` | `onBatteryEmpty` silnika | magazyn właśnie się rozładował |
| `EXPORT_LIMIT` | `onExportLimitReached` silnika | eksport obcięty do limitu operatora; kilka kwadransów z rzędu to jedno zdarzenie (silnik zgłasza każdy ograniczony krok) |
| `GRID_IMPORT_START` | `onStep` | osiedle zaczyna pobierać z sieci po okresie oddawania |
| `GRID_EXPORT_START` | `onStep` | osiedle zaczyna oddawać do sieci po okresie poboru |
| `PEAK_IMPORT` | `onFinished` | kwadrans z największym poborem z sieci, z mocą w opisie |

Wymiana z siecią poniżej **1 kW** w obie strony liczy się jako „bez wymiany” i nie zmienia kierunku –
dzięki temu drobne wahania wokół zera nie zaśmiecają dziennika. Pierwszy kwadrans doby tylko ustala
stan początkowy (pobór o północy nie jest „początkiem poboru”). Czas zdarzenia to początek kwadransu,
w którym zaszło – ten sam co `StepResult.time`.

## Metryki doby (KPI)

Metryki całej doby liczy `MetricsCalculator` z modułu `vpp-data` (pakiet `metrics`) i zwraca je
jako rekord `DayMetrics`. Z nich korzystają podsumowanie trybu konsolowego i wynik doby na stronie.
Energia kroku to moc × długość kroku (15 min = 0,25 h); sumy liczymy po wszystkich krokach doby.

| Metryka | Wzór | Jednostka |
|---|---|---|
| produkcja, zużycie | Σ `production_kw`, Σ `consumption_kw` × 0,25 h | kWh |
| import, eksport | Σ `import_kw`, Σ `export_kw` × 0,25 h | kWh |
| ładowanie, rozładowanie magazynu | Σ dodatniego i ujemnego `battery_kw` × 0,25 h | kWh |
| **samowystarczalność** | (zużycie − import) / zużycie, przycięte do 0–1 | % |
| autokonsumpcja | (produkcja − eksport) / produkcja, przycięte do 0–1 | % |
| koszt importu | Σ import × cena | PLN |
| przychód z eksportu | Σ eksport × cena × współczynnik ceny sprzedaży | PLN |
| **koszt dnia** | koszt importu − przychód z eksportu (ujemny = osiedle zarobiło) | PLN |
| szczyt importu / eksportu | największy chwilowy import / eksport | kW |

- Samowystarczalność mówi, jaka część zużycia nie musiała przyjść z sieci; autokonsumpcja – jaka
  część własnej produkcji została w osiedlu.
- Gdy nie da się policzyć wskaźnika (np. autokonsumpcja w dobie bez produkcji), ma on brak wartości
  (`null` w JSON, „—” w konsoli), a nie 0%.
- Przycięcie do 0–1 jest potrzebne, bo np. ładowanie magazynu z sieci daje import większy niż zużycie.
- Kontrakt ma jedną cenę energii na krok. Współczynnik ceny sprzedaży (domyślnie 1,0 – sprzedaż po
  cenie zakupu) pozwala uwzględnić tańszą sprzedaż energii przez prosumenta, np. 0,5.
- Poprawność metryk sprawdza test na małym scenariuszu liczonym ręcznie (`MetricsCalculatorTest`)
  oraz test właściwościowy jqwik: bilans energii całej doby zawsze się zgadza.

## Wymagania i budowanie

- Java 25 (JDK)
- Maven 3.9+

Budowanie i testy wszystkich modułów (to samo uruchamia CI na GitHubie):

```bash
cd projekt
mvn -B verify
```

Raport pokrycia testami (JaCoCo) dla każdego modułu: `<moduł>/target/site/jacoco/index.html`.

Budowanie tworzy też jeden plik wykonywalny ze wszystkimi zależnościami i zbudowaną stroną:
`vpp-app/target/vpp-app.jar`. Node do budowy frontendu Maven pobiera sam (nie trzeba go instalować).

## Uruchomienie trybu konsolowego

Tryb konsolowy liczy jedną dobę osiedla – domyślnie z prawdziwą pogodą z Open-Meteo (przez cache),
albo z pogodą syntetyczną. Ceny to domyślnie RCE z PSE (przez cache, a gdy notowań brak – syntetyczne),
ceny syntetyczne z seeda albo plik CSV. Program rysuje pasek postępu i wypisuje metryki doby (energia, samowystarczalność, koszt – patrz
[Metryki doby](#metryki-doby-kpi)), dziennik doby (patrz [Dziennik zdarzeń doby](#dziennik-zdarzeń-doby))
i zapisuje wyniki do CSV. Uruchamiamy z
katalogu `projekt/`, bo stamtąd liczona jest domyślna ścieżka do `data/estate.json`:

```bash
cd projekt
mvn -B -q package -DskipTests
java -jar vpp-app/target/vpp-app.jar --date 2025-06-21                     # prawdziwa pogoda i ceny RCE
java -jar vpp-app/target/vpp-app.jar --date 2026-06-21 --weather synthetic --prices synthetic # bez internetu, dowolny dzień
java -jar vpp-app/target/vpp-app.jar --date 2025-06-21 --compare           # obie strategie, tabela różnic
```

| Opcja | Znaczenie | Domyślnie |
|---|---|---|
| `--date RRRR-MM-DD` | dzień symulacji | dzisiaj |
| `--weather ŹRÓDŁO` | `openmeteo` – prawdziwa pogoda przez cache; `synthetic` – pogoda z seeda | `openmeteo` |
| `--cache-dir KATALOG` | katalog cache prawdziwej pogody | `data/weather-cache` |
| `--serve` | uruchom serwer HTTP z API zamiast liczyć jedną dobę (patrz [Serwer i API](#serwer-i-api)) | |
| `--port NUMER` | port serwera HTTP | `7070` |
| `--seed LICZBA` | ziarno danych syntetycznych (pogody i cen przy `synthetic` albo cen zapasowych); ten sam seed i dzień dają ten sam wynik | `42` |
| `--prices ŹRÓDŁO` | `pse` – ceny RCE z PSE przez cache (bez notowań: syntetyczne); `synthetic` – ceny z seeda (patrz [Prawdziwe ceny](#prawdziwe-ceny-pse-rce)) | `pse` |
| `--price-cache-dir KATALOG` | katalog cache cen RCE | `data/price-cache` |
| `--prices-csv PLIK` | plik cen dla konsoli lub serwera HTTP; zastępuje `--prices` | – |
| `--strategy TYP` | strategia w trybie konsolowym: `RULE_BASED` albo `PRICE_BASED` (wielkość liter bez znaczenia) | `RULE_BASED` |
| `--compare` | policz dobę obiema strategiami i wypisz tabelę różnic zamiast zapisywać CSV (patrz [Porównanie strategii](#m32--porównanie-strategii)); nie łączy się z `--serve` | |
| `--estate PLIK` | plik opisu osiedla | `data/estate.json` |
| `--out PLIK` | plik wynikowy CSV | `wynik-<data>.csv` |
| `--help` | pomoc | |

Kody wyjścia: `0` sukces, `1` błąd danych (plik osiedla, zapis CSV, brak pogody – np. brak internetu
dla dnia spoza cache), `2` błędne argumenty,
`3` błąd symulacji w silniku (np. niezgodny bilans) – wtedy pełny ślad błędu trafia do logu.
Logi (SLF4J + Logback) trafiają na standardowe wyjście błędów, wyniki na standardowe wyjście.

`EngineDaySimulator` składa osiedle przez `EstateBuilder` i uruchamia `Simulation`.
Silnik M2.3 liczy budynki, PV, turbiny wiatrowe i pojedynczy magazyn energii.
Strategia regułowa kieruje nadwyżki do magazynu, a deficyt pokrywa jego rozładowaniem.
Po ograniczeniu mocy i energii przez baterię wyznaczana jest wymiana z siecią.
Moc baterii jest dodatnia przy ładowaniu, ujemna przy rozładowaniu.
Początkowy SoC wynosi 50% pojemności, zakres roboczy 0–100%, sprawność cyklu 90%.
Stan początkowy i sprawność można przekazać do EstateBuilder przez BatteryConfiguration.
Każdy przebieg Simulation.run przywraca początkowy SoC i zeruje licznik cykli.
Zdarzenia pełnego i pustego magazynu pojawiają się przy przejściu do granicy fizycznej,
ze znacznikiem czasu początku kroku, po onStep.
Osiedle bez magazynu nadal bilansuje się przez GRID. Import pozostaje nieograniczony;
eksport respektuje opcjonalny `exportLimitKw`.
Pogoda pochodzi z wybranego providera syntetycznego lub Open-Meteo z cache.

### M3.1 · Strategia cenowa

W widoku „Doba” wybierz strategię **cenowa**, a doba przeliczy się sama. W konsoli służy do tego
`--strategy PRICE_BASED`. Poniżej 0,50 PLN/kWh magazyn żąda ładowania mocą znamionową,
powyżej 0,90 PLN/kWh żąda rozładowania. Pomiędzy progami i dokładnie na obu granicach
obowiązuje strategia regułowa. Progi można przekazać do `EstateBuilder` jako `PriceThresholds`.
Faktyczna moc zależy od pojemności, stanu i sprawności baterii.

Opcjonalny plik UTF-8 z cenami ma nagłówek `time,pricePlnPerKwh`. Przykładowy wiersz
to `2025-06-20T22:00:00Z,0.42`. Podaj po jednym notowaniu na początek każdego kroku,
w kolejności rosnącej, z przesunięciem UTC lub oznaczeniem Z. Ceny mogą być ujemne.
Plik może obejmować wiele dób. Wybrana doba w strefie osiedla musi być kompletna,
również przy zmianie czasu. Przed importem cen w PLN/MWh podziel je przez 1000.

Porównuj strategie dla tej samej daty, pogody, cen i początkowego SoC. Koszt netto
uwzględnia energię wymienioną z siecią w każdym kroku i jego cenę. Końcowy SoC
może być różny, więc przy interpretacji kosztu sprawdź także magazyn na osi doby –
albo użyj [porównania strategii](#m32--porównanie-strategii), które robi to automatycznie.

### M3.2 · Porównanie strategii

Zakładka **Porównanie strategii** na stronie (`#/porownanie`), opcja `--compare` w konsoli i
[`POST /api/compare`](#post-apicompare) liczą ten sam dzień obiema strategiami. Pogodę i ceny serwer
pobiera **raz** i podaje obu strategiom (`SimulationService.compare`), więc różnica wyników wynika tylko
ze strategii – także dla bieżących dni, dla których prognoza Open-Meteo mogłaby się zmienić między pobraniami.

![Porównanie strategii – doba 2025-06-21](docs/img/porownanie-strategii.png)

Przykład dla 21.06.2025 – prawdziwa pogoda i ceny RCE z cache (od −0,087 do 0,752 zł/kWh, średnio 0,337 zł/kWh):

| | regułowa | cenowa | różnica |
|---|---|---|---|
| Koszt dnia | 344,07 zł | 432,25 zł | +88,17 zł |
| Koszt z korektą o magazyn | 344,07 zł | 432,25 zł | +88,17 zł |
| Import / eksport | 505 / 669 kWh | 709 / 880 kWh | +204 / +211 kWh |
| Samowystarczalność | 63,6% | 48,9% | −14,7 pp |
| Magazyn na koniec doby | 0 kWh | 0 kWh | 0 kWh |

Na prawdziwych cenach strategia cenowa **przegrywa o 88 zł**. Jej progi są stałe (ładuj poniżej 0,50,
oddawaj powyżej 0,90 zł/kWh), a RCE tego dnia przez większość doby jest poniżej 0,50 i ani razu nie
przekracza 0,90. Magazyn ładuje się więc z sieci już w nocy i rano, a w południe – gdy RCE spada poniżej
zera – jest pełny i nadwyżka z paneli idzie do sieci po ujemnej cenie. Strategia regułowa w tym czasie
ładuje magazyn za darmo, z własnej produkcji. Wynik zależy od dnia: 1.02.2026 strategia cenowa wygrywa
po korekcie o 6,57 zł, a 18.10.2025 przegrywa o 19,26 zł. Do tego poziom RCE zmienia się z sezonem
(30.11.2026: od 0,59 do 1,86 zł/kWh), więc stałe progi znaczą co innego latem i zimą. Wniosek dla
strategii: progi względne (np. percentyle cen doby) zamiast stałych kwot.

Ten sam dzień na cenach syntetycznych (`--prices synthetic`, seed 42) daje odwrotny wynik:

| | regułowa | cenowa | różnica |
|---|---|---|---|
| Koszt dnia | 42,55 zł | 56,66 zł | +14,10 zł |
| Koszt z korektą o magazyn | 42,55 zł | 0,93 zł | −41,62 zł |
| Magazyn na koniec doby | 0 kWh | 94,9 kWh | +94,9 kWh |

Sam koszt dnia mówi „regułowa taniej o 14 zł”, ale regułowa zużyła energię, z którą magazyn zaczął dobę,
a cenowa zostawiła w nim prawie 95 kWh na następny dzień. Dlatego `StrategyComparison` (moduł `vpp-data`)
liczy też **koszt z korektą o magazyn**:

```
koszt z korektą = koszt dnia − energia w magazynie na koniec doby × średnia cena doby
```

Obie strategie zaczynają dobę z tym samym stanem magazynu, więc na różnicę wpływa tylko stan końcowy.
Wycena po średniej cenie to założenie upraszczające: energia z magazynu zastąpi następnego dnia zakup
z sieci, a nie wiemy, w której godzinie. Tańszą strategię wybieramy po koszcie z korektą; różnica poniżej
1 grosza to remis. Wszystkie różnice to **cenowa − regułowa** (ujemna różnica kosztu = cenowa taniej).

W zakładce porównania:
- **wynik bez przycisku** – strona liczy obie strategie po otwarciu zakładki i po każdej zmianie. Dzień, pogoda, ceny,
  awarie i limit eksportu są wspólne z widokiem „Doba”: zmiana w jednym miejscu działa w obu. Tryb magazynu jest pomijany,
  bo zastąpiłby decyzje obu strategii,
- **tańsza strategia** z różnicą i przyczyną, np. „Cenowa wychodzi drożej, bo osiedle kupuje z sieci o 204,0 kWh więcej”.
  Gdy strategie kończą dobę z inną ilością energii w magazynie, zamiast przyczyny jest wyjaśnienie korekty,
- **tabela** z wartościami obu strategii i różnicą; lepsza wartość jest wyróżniona (dla kosztu, importu,
  samowystarczalności i szczytu importu – eksport i magazyn na koniec doby nie są oceniane). Koszt z korektą i stan
  magazynu na koniec doby są w tabeli tylko wtedy, gdy ten stan się różni; wtedy to koszt z korektą jest oceniany,
- **oś czasu** (`ComparisonAxis`) działająca jak w widoku „Doba”, z tą samą wybraną godziną. Koszt od początku doby
  pokazuje, o której strategie się rozchodzą, a magazyn i cena pod nim – dlaczego: cenowa ładuje magazyn w nocy,
  więc w południe nie ma już miejsca na własny prąd. Niżej są zdarzenia obu strategii,
- **dzienniki obu strategii** obok siebie (rozwijane); kliknięcie zdarzenia wybiera jego kwadrans.

Porównanie liczy się tylko przy otwartej zakładce, a po powrocie do niej bez zmian w ustawieniach zostaje poprzedni wynik.

### Model poboru M1

`AbstractLoad` odpowiada za strefę czasową i stan; `ApartmentBlock`, `House` i `School`
wyznaczają profil. Dachowy `SolarPanel` jest składnikiem budynku; produkcja i pobór
mają jeden `AssetFlow` pod id budynku. `FAILED` i `DISABLED` całego budynku
wyłączają pobór i PV; awaria ustawiona przez operatora dotyczy samych paneli
(patrz [Sterowanie silnikiem M3](#sterowanie-silnikiem-m3)).

Model mieszkalny na lokal:

```
P = baza + rano*g(t, szczyt, 1h) + wieczór*g(t, 19.5h, 2h)
    + H*max(T_balance-T_out, 0)/COP
g = exp(-0.5*(d/sigma)^2)
```

`d` jest najkrótszą odległością godzinową na dobie. Poranny szczyt: 7:30 w dni robocze,
8:30 w weekend. Całość mnożymy przez `dwellings` (0 oznacza zerowy pobór mieszkalny).
Składnik cieplny korzysta z bilansu strat ciepła; nie modeluje bezwładności ani chłodzenia.

| Parametr na lokal | Blok | Dom |
|---|---:|---:|
| Baza [kW] | 0.15 | 0.20 |
| Amplituda poranna [kW] | 0.35 | 0.45 |
| Amplituda wieczorna [kW] | 0.65 | 0.85 |
| H [kW/°C] | 0.025 | 0.08 |
| Temperatura bilansowa [°C] | 16 | 16 |
| COP | 3 | 3 |

To założenia demonstracyjne, nie parametry pomiarowe. Własny `ResidentialProfile`
można przekazać konstruktorem bez zmiany kontraktu konfiguracji. Szkoła pobiera 10 kW
w dni robocze [8:00, 15:00), poza tym 1 kW; obie moce można przekazać konstruktorem.
Szkoła jest całym obiektem, nie mnożymy jej przez `dwellings`; bez ferii i ogrzewania.

`Simulation` sprawdza długości danych, chwile pogody i skończoność wartości przed
pierwszym krokiem. Obsługuje DST (92/100 kroków), `onStep` po każdym kroku i jedno
`onFinished` po powodzeniu. Wyjątek słuchacza przerywa przebieg.
`EnergyBalanceValidator` sprawdza agregaty i przepływy, oddzielając GRID od OZE;
wymaga `abs(balanceErrorKw * stepHours) < 1e-6 kWh`.

Podział przeglądów: [M1 — podział prac](M1-implementation.md).

## Serwer i API

Serwer HTTP (`WebServer`, Javalin 7) serwuje stronę (pod `/`) i API dla niej.
Liczy dokładnie to samo co tryb konsolowy – oba korzystają z `SimulationService`.
Po uruchomieniu wystarczy otworzyć w przeglądarce `http://localhost:7070`.

```bash
cd projekt
java -jar vpp-app/target/vpp-app.jar --serve              # http://localhost:7070
java -jar vpp-app/target/vpp-app.jar --serve --port 8080
```

### `GET /api/estate`

Opis osiedla z `data/estate.json` (nazwa, lokalizacja, elementy z pozycjami na makiecie 3D) –
format jak w sekcji [Plik osiedla](#plik-osiedla-estatejson).

### `GET /api/days`

Dni do wyboru w kalendarzu strony, razem z oboma końcami:

```json
{ "first": "2024-06-14", "last": "2026-12-08" }
```

`first` to pierwszy dzień kwadransowych notowań RCE, a `last` to dziś w strefie osiedla (`DayRange`).
To podpowiedź dla strony, a nie walidacja: `POST /api/simulate` i konsola przyjmują też inne dni, np. na danych
syntetycznych. Zakres nie zależy od opcji `--prices-csv`.

### `POST /api/simulate`

Liczy jedną dobę. Wymagana jest tylko data; pozostałe pola mają wartości domyślne.

```json
{
  "date": "2025-06-21",
  "weather": "openmeteo",
  "prices": "pse",
  "seed": 42,
  "strategy": "RULE_BASED",
  "batteryMode": "AUTO",
  "outages": [ { "assetId": "wind-1", "from": "14:00", "to": "18:00" } ],
  "exportLimitKw": 50
}
```

| Pole | Wartości | Domyślnie |
|---|---|---|
| `date` | `RRRR-MM-DD` | **wymagane** |
| `weather` | `openmeteo` (prawdziwa pogoda przez cache), `synthetic` | `openmeteo` |
| `prices` | `pse` (ceny RCE przez cache, bez notowań – syntetyczne), `synthetic` | `pse` |
| `seed` | liczba całkowita | `42` |
| `strategy` | `RULE_BASED`, `PRICE_BASED` | `RULE_BASED` |
| `batteryMode` | `AUTO`, `CHARGE_NOW`, `HOLD_FOR_EVENING` (ręczne tryby tylko w osiedlu z magazynem) | `AUTO` |
| `outages` | lista awarii `{assetId, from, to}`: id elementu z `/api/estate` (bez `grid`), godziny `GG:MM`, przedział `[from, to)`, `to = 00:00` = do końca doby; awarie jednego elementu nie mogą na siebie nachodzić | brak |
| `exportLimitKw` | limit eksportu [kW], skończona liczba ≥ 0 (`0` = bez eksportu) | brak limitu |

Odpowiedź: `{"result": SimulationResult, "metrics": DayMetrics, "events": [...], "priceSource": {...}}` – wszystkie kroki doby
z mocą każdego elementu (`result.steps[].flows`) do wykresów i sceny, metryki do kart KPI
(patrz [Metryki doby](#metryki-doby-kpi)) i dziennik doby w kolejności czasu, np.
`{"time": "2025-06-21T15:45:00Z", "type": "BATTERY_EMPTY", "description": "Magazyn rozładowany"}`
(patrz [Dziennik zdarzeń doby](#dziennik-zdarzeń-doby)). `priceSource` mówi, skąd naprawdę są ceny:
`{"origin": "PSE_RCE", "note": null}`, a przy zapasie `{"origin": "SYNTHETIC", "note": "Brak notowań RCE dla …"}`
(`origin`: `PSE_RCE`, `SYNTHETIC` albo `CSV` z nazwą pliku w `note`).
Czas w formacie ISO-8601 UTC, krok jako `PT15M`.
Na dniu z cache odpowiedź trwa ok. 0,1 s (wymaganie z planu: poniżej 2 s – sprawdza to test).

### `POST /api/simulate/csv`

Ta sama doba jako plik do pobrania: treść zapytania jak w `POST /api/simulate`, odpowiedź `text/csv`
z nagłówkiem `Content-Disposition: attachment; filename="wynik-<data>.csv"`, w formacie z sekcji
[Format pliku CSV](#format-pliku-csv-z-wynikami) (z kolumną `events`). Serwer liczy dobę od nowa –
przy tym samym zapytaniu wynik jest ten sam (stały seed, pogoda i ceny z cache), więc niczego nie przechowuje
między zapytaniami. Błędy jak niżej, jako JSON.

### `POST /api/compare`

Ten sam dzień policzony strategią regułową i cenową – treść zapytania jak w `POST /api/simulate`,
pole `strategy` jest pomijane. Odpowiedź:

```json
{
  "ruleBased":  { "result": ..., "metrics": ..., "events": [...], "priceSource": {...} },
  "priceBased": { "result": ..., "metrics": ..., "events": [...], "priceSource": {...} },
  "comparison": {
    "averagePricePlnPerKwh": 0.337,
    "ruleFinalSocKwh": 0.0, "priceFinalSocKwh": 0.0,
    "ruleAdjustedCostPln": 344.07, "priceAdjustedCostPln": 432.25,
    "netCostDifferencePln": 88.17, "adjustedCostDifferencePln": 88.17,
    "importDifferenceKwh": 204.0, "exportDifferenceKwh": 211.1,
    "selfSufficiencyDifference": -0.147, "peakImportDifferenceKw": 0.0,
    "finalSocDifferenceKwh": 0.0, "cheaper": "RULE_BASED"
  }
}
```

Obie doby mają ten sam format co odpowiedź `/api/simulate` i te same ceny (pobrane raz); różnice to cenowa − regułowa, a `cheaper`
to tańsza strategia po korekcie o magazyn (`null` = remis) – patrz [Porównanie strategii](#m32--porównanie-strategii).
Błędy jak niżej.

### Błędy

Każdy błąd wraca jako JSON `{"error": "czytelny komunikat"}`:

| Kod | Kiedy |
|---|---|
| `400` | złe zapytanie (JSON, wartości, ustawienia operatora – z listą `problems`), brak cen CSV dla doby albo niepoprawne ustawienia operatora |
| `503` | brak pogody: bez internetu dla dnia spoza cache albo dzień dalej niż 15 dni naprzód |
| `500` | błąd silnika (np. niezgodny bilans) albo konfiguracji – szczegóły w logu serwera |

Brak cen RCE nie jest błędem: doba liczy się na cenach syntetycznych, a mówi o tym `priceSource`.

#### Walidacja zapytania

Złe zapytanie dostaje `400` z listą `problems` – każdy problem ma ścieżkę pola (`field`) i opis po polsku
(`message`). Pole `error` zostaje, więc klient, który zna tylko je, dalej działa. Sprawdzanie ma dwa etapy:

1. **Odczyt JSON** (Jackson, `JsonRequestErrors`) – zatrzymuje się na pierwszym błędzie: zepsuty JSON
   (z wierszem i kolumną), pusta treść, nieznane pole (z listą dozwolonych), nieznana wartość enuma
   (z listą dozwolonych), zły format daty `RRRR-MM-DD` lub godziny `GG:MM`, tekst zamiast liczby,
   ułamek w `seed`, a także reguły rekordów kontraktu (np. brak daty, awaria kończąca się przed początkiem).
2. **Ustawienia operatora razem z osiedlem** (`SettingsValidator`, przed pobraniem pogody i cen) – zbiera
   **wszystkie** problemy naraz:

| Pole | Zasada |
|---|---|
| `outages[i].assetId` | element istnieje w osiedlu (komunikat podaje dostępne id) |
| `outages[i].assetId` | to nie przyłącze `grid` – bez sieci osiedle nie zbilansuje doby (praca wyspowa nie jest modelowana) |
| `outages[i]` | nie nachodzi na wcześniejszą awarię tego samego elementu (stykające się, np. 10–12 i 12–14, są dozwolone) |
| `exportLimitKw` | skończona liczba ≥ 0 |
| `batteryMode` | tryb inny niż `AUTO` wymaga magazynu w osiedlu |

```json
{
  "error": "Niepoprawne ustawienia operatora (2 problemy)",
  "problems": [
    { "field": "outages[0].assetId", "message": "Nie ma elementu „wiatrak-9” – dostępne: block-1, …, wind-1, battery" },
    { "field": "exportLimitKw", "message": "Limit eksportu nie może być ujemny: -5.0 (0 = bez eksportu, brak pola = bez limitu)" }
  ]
}
```

Silnik obsługuje ręczne tryby magazynu, awarie i limit eksportu. Walidacja przed silnikiem
nadal odrzuca niepoprawne ustawienia. Strona pokazuje każdy problem w osobnej linii
pod komunikatem błędu (`ApiError.problems` w `api.ts`).

### Sterowanie silnikiem M3

- `AUTO`: decyduje strategia regułowa lub cenowa.
- `HOLD_FOR_EVENING`: przed 17:00 w strefie osiedla blokuje ujemne polecenie mocy baterii,
  ale dopuszcza ładowanie (również z sieci, jeżeli proponuje je strategia). Od 17:00 deleguje
  decyzję do strategii. Zasada dotyczy chwili początku kroku.
- `CHARGE_NOW`: żąda ładowania mocą znamionową, także z sieci. Fizyczne limity mocy,
  pojemności i dostępność baterii mają pierwszeństwo.
- Awaria budynku wyłącza wyłącznie jego dachowe PV; zużycie pozostaje aktywne. Awaria
  wiatraka lub baterii zeruje ich moc. SoC i licznik cykli baterii podczas awarii nie zmieniają się.
  Przedziały są lokalne, `[from,to)`; koniec `00:00` oznacza koniec doby. W powtórzonej
  godzinie DST przedział obowiązuje dla obu wystąpień. Po awarii wraca wcześniejszy stan
  zasobu, a ponowne uruchomienie symulacji odtwarza stan początkowy.
- `ExportLimit` opakowuje `ManualOverride`: najpierw koryguje polecenie baterii, aby ograniczyć
  eksport. Po wykonaniu polecenia przez baterię VPP redukuje pozostałą nadwyżkę proporcjonalnie
  w PV i wiatraku. `productionKw` i `AssetFlow` pokazują moc rzeczywiście dostarczoną,
  po redukcji. Zużycie nie jest ograniczane; bilans pozostaje zachowany.
- `onExportLimitReached(time)` następuje po `onStep` w każdym kroku, w którym limit zmienił
  sterowanie i osiągnięto granicę eksportu albo zredukowano produkcję. Sam eksport równy
  limitowi bez ingerencji nie generuje zdarzenia. Dziennik łączy kolejne ograniczone kroki.

Testy integracyjne (`WebServerTest`) uruchamiają prawdziwy serwer na losowym porcie i wysyłają
prawdziwe zapytania HTTP; prawdziwa pogoda pochodzi z dni zapisanych w repo, bez internetu.
Nieznany adres pod `/api` zwraca `404` z JSON-em, a nie stronę.

## Frontend

Moduł `vpp-frontend`: **Vite + React + TypeScript**, dwa widoki z nawigacją przez adres z `#`
(bez dodatkowej biblioteki – odświeżenie strony i „wstecz” działają):

| Adres | Widok |
|---|---|
| `/#/doba` | główny ekran: koszt i ustawienia doby, a obok makieta 3D z przepływem prądu nad osią doby (patrz [Widok Doba](#widok-doba)); otwierają go też dawne adresy `/#/panel` i `/#/osiedle` |
| `/#/porownanie` | porównanie strategii na tej samej dobie: która jest tańsza i dlaczego, tabela różnic, oś z kosztem i magazynem obu (patrz [Porównanie strategii](#m32--porównanie-strategii)) |

```
vpp-frontend/
├── pom.xml           frontend-maven-plugin: pobiera Node, npm ci, build, testy
├── package.json      zależności z dokładnymi wersjami (+ package-lock.json)
├── vite.config.ts    w trybie dev przekierowanie /api → http://localhost:7070
└── src/
    ├── App.tsx               nagłówek, zakładki, wczytanie osiedla i zakresu dni; SimulationViews: stan, który zostaje po zmianie zakładki
    ├── simulationSession.ts  sesja doby: liczenie po każdej zmianie, wynik, wybrany kwadrans, ustawienia, zegar odtwarzania (reduktor + hook)
    ├── comparison.ts         dane porównania: tańsza strategia z przyczyną, wiersze tabeli, koszt od początku doby
    ├── comparisonSession.ts  liczenie porównania po każdej zmianie, tylko przy otwartej zakładce (funkcja + hook)
    ├── dayChange.ts          różnica do doby z ustawieniami domyślnymi i jej przyczyna (zdania pod kosztem)
    ├── testDays.ts           doby do testów sesji i różnic
    ├── navigation.ts         widok z adresu (#/doba, #/porownanie)
    ├── api.ts                getEstate(), getDays(), simulate(), compare() – klient API z czytelnymi błędami
    ├── types.ts              typy JSON z API (odpowiedniki rekordów Javy – aktualizować przy zmianie kontraktu)
    ├── format.ts             liczby po polsku: kWh, kW, zł, %
    ├── days.ts               kalendarz: zakres dni, siatka miesiąca, klawisze, daty po polsku, ciekawe dni
    ├── operatorSettings.ts   ustawienia operatora: lista awarii, limit eksportu, opis ustawień, awarie w kwadransach doby
    ├── palette.ts            wszystkie kolory strony i makiety; jasny i ciemny motyw jako zmienne CSS
    ├── chartData.ts          wynik symulacji → serie obu osi (czas lokalny, import/eksport z gridKw)
    ├── dayAxis.ts            osie doby i porównania: skale, kształty linii, godziny, kwadrans pod myszą, palcem i klawiszem, kropki zdarzeń
    ├── assetReading.ts       co robi wybrany obiekt w kwadransie: moc, kierunek pracy magazynu, wiatr
    ├── useMediaQuery.ts      warunek CSS @media w React: wąskie i niskie okno
    ├── components/
    │   ├── AssetBar.tsx      pasek pod makietą: wybór obiektu, jego moc i stan w wybranym kwadransie
    │   ├── AssetTable.tsx    dane techniczne wszystkich obiektów (rozwijane)
    │   ├── CalculationError.tsx  błąd obliczeń: powód, czego dotyczy wynik na ekranie, „Spróbuj ponownie”
    │   ├── ComparisonAxis.tsx  oś porównania: koszt i magazyn obu strategii, cena, zdarzenia
    │   ├── CsvButton.tsx     pobieranie doby jako CSV
    │   ├── DataSources.tsx   pogoda i ceny: prawdziwe albo syntetyczne (doba i porównanie)
    │   ├── DayAxis.tsx       oś doby w SVG: moc, sieć, magazyn, cena, awarie i zdarzenia, wartości wybranej chwili
    │   ├── DayPicker.tsx     wybór dnia: strzałki, ciekawe dni i kalendarz tylko z dostępnymi dniami
    │   ├── DaySummary.tsx    wynik doby: koszt, KPI, różnica do ustawień domyślnych i jej przyczyna
    │   ├── EventDot.tsx      kolorowa kropka zdarzenia na osi i w dzienniku
    │   ├── EventLog.tsx      pełny dziennik doby pod osią; EventList: lista zdarzeń także w porównaniu
    │   ├── OperatorControls.tsx  sterowanie i zdarzenia: tryb magazynu, limit eksportu, awarie
    │   ├── Switch.tsx        przełącznik: jedna z kilku opcji, wszystkie widoczne naraz
    │   └── TimeAxis.tsx      wspólna część obu osi: ▶ z godziną, wybór kwadransa, wiersz ceny i zdarzeń
    ├── scene/
    │   ├── EstateScene.tsx   makieta w wybranej chwili doby, przyciski kamery, legenda kolorów (ładowana leniwie z Three.js)
    │   ├── renderer.ts       scena Three.js: światło, kamera, wybór myszą, pętla klatek z poświatą (bloom)
    │   ├── camera.ts         widok początkowy: najbliższy kadr, w którym mieści się całe osiedle
    │   ├── layout.ts         wymiary brył i granice osiedla
    │   ├── models.ts         bryły budynków, wiatraka, magazynu i przyłącza; nazwane części (okna, panele, łopaty…)
    │   ├── sky.ts            pozycja słońca z czasu i położenia, kolor nieba i światło (dzień, zmierzch, noc)
    │   ├── assetLook.ts      wygląd obiektów w kroku: panele, okna, wirnik, słupek magazynu, przyłącze, awaria
    │   ├── assetLayer.ts     nakłada ten wygląd na bryły, obraca wirnik, pulsuje magazynem, zapala zepsute części na czerwono
    │   ├── network.ts        trasa kabli: magistrala i odgałęzienie do każdego obiektu
    │   ├── flows.ts          moc, kierunek i kolor prądu w każdym kablu w danym kroku doby
    │   ├── energyLayer.ts    świecące kable i płynące punkty (Three.js)
    │   └── timeline.ts       kolejny krok i prędkości odtwarzania
    └── views/
        ├── DayView.tsx       widok doby: wynik i ustawienia obok makiety i osi
        └── ComparisonView.tsx  porównanie strategii: wynik i ustawienia obok tabeli i osi
```

### Makieta osiedla (M2.7)

Makieta jest na głównym ekranie (`/#/doba`) po uruchomieniu `java -jar vpp-app/target/vpp-app.jar --serve`.
Korzysta z konfiguracji pobranej przez `App` z `GET /api/estate` i działa od razu
po jej wczytaniu. Każdy model ma `assetId` równy `id` zasobu oraz pozycję
`(x, 0, z)` w układzie Three.js. Dodatnia oś x wskazuje wschód, z wskazuje południe.
Wymiary brył są umownymi parametrami makiety. Panele pojawiają się na dachach
budynków z dodatnim `pvPeakKw`.

Przeciągnięcie obraca kamerę, a przybliżają ją przyciski +/− i kółko myszy z klawiszem Ctrl lub ⌘
(także gest dwoma palcami na gładziku). Samo kółko przewija stronę. Na ekranie dotykowym palec w poziomie
obraca makietę, w pionie przewija stronę, a dwa palce przybliżają.
Przycisk „Widok początkowy” kadruje całe osiedle: `camera.ts` liczy z rogów brył najbliższe położenie kamery,
z którego widać wszystkie, więc osiedle wypełnia zarówno szeroką i niską makietę na laptopie, jak i wąską na telefonie.
Kliknięcie bryły zaznacza obiekt złotą ramką, a pasek pod makietą pokazuje jego moc i stan. Ten sam wybór daje lista
w pasku i rozwijana tabela **Obiekty osiedla** z danymi technicznymi; obie działają z klawiatury. Światło i kadr
wynikają z położenia obiektów, również dla osiedla przesuniętego względem początku osi.

Three.js 0.187.0 oraz jego typy TypeScript dodano po uzgodnieniu zależności.
Makieta wymaga obsługi WebGL w przeglądarce. Bez niej (albo gdy plik makiety się nie wczyta) w jej miejscu jest
komunikat, a koszt, ustawienia, oś doby i odczyt obiektu działają dalej. Przy opuszczeniu widoku zwalniane są
geometrie, materiały, cienie, kontroler, poświata i renderer.

### Przepływ prądu na makiecie

![Makieta – przepływ prądu w południe 2025-06-21](docs/img/widok-osiedla.png)

![Makieta – ten sam dzień o 21:15: zapalone okna, import z sieci, pusty magazyn](docs/img/widok-osiedla-wieczor.png)

Makieta pokazuje ten sam wynik doby i kwadrans co oś pod nią (wspólna sesja z `simulationSession.ts`),
więc każda zmiana ustawień i czasu od razu ją zmienia. Scena jest ciemna („dyspozytornia”), żeby świecące kable
były dobrze widoczne.

Przycisk ▶ na osi doby odtwarza wynik z prędkością 1, 4 albo 16 kroków na sekundę.
Ręczny wybór kwadransa (także przez kliknięcie zdarzenia) i zmiana ustawień włączają pauzę.
Po przeliczeniu doby zostaje wybrana godzina, więc od razu widać, co zmiana zrobiła w tej samej chwili.
Liczy się czas lokalny, a nie numer kwadransa: 12:00 to 12:00 także w dni zmiany czasu, a gdy wybranej
godziny nie ma (02:00–03:00 dnia 30.03.2025), zegar staje na najbliższej następnej.
Po błędzie obliczeń poprzedni wynik pozostaje dostępny w pauzie. Po ostatnim kroku zegar
wraca na początek doby, również w dniach z 92 lub 100 kwadransami.

- **Kable.** Wszystkie obiekty łączy magistrala biegnąca najszerszą „ulicą” osiedla. Do każdego
  obiektu prowadzi odgałęzienie pod kątem prostym, które omija inne budynki (domy z drugiego
  rzędu idą bokiem). Trasę liczy `network.ts` z pozycji w `estate.json`, bez ręcznego rysowania.
- **Moc i kierunek.** Odgałęzienie niesie `produkcja − zużycie` obiektu z `AssetFlow`. Odcinek
  magistrali niesie sumę tego, co wpływa z przyłączy na lewo od niego. Bilans doby jest
  zerowy w każdym kroku, więc moc na magistrali jest prawdziwym przepływem, a nie ozdobą.
  Punkty płyną w kierunku prądu. Jasność kabla, liczba punktów i ich prędkość rosną z mocą
  (skala: największa moc na kablu w tej dobie).
- **Kolory:** zielony – energia z paneli i wiatraka, eksport; pomarańczowy – import z sieci
  (także odbiorcy zasilani w tej chwili z sieci); fioletowy – magazyn. Kabel bez przepływu
  jest szary.
- **Obiekty żyją razem z dobą** (`assetLook.ts` liczy wygląd z wyniku kroku, `assetLayer.ts`
  nakłada go na bryły):
  - panele na dachach świecą na niebiesko proporcjonalnie do `produkcja / pvPeakKw`;
  - wirnik wiatraka obraca się tym szybciej, im bliżej mocy znamionowej (ok. 9–30 obr./min),
    i stoi, gdy wiatrak nic nie daje (wiatr poniżej progu startu);
  - na dachu magazynu stoi szklana kolumna ze słupkiem stanu naładowania; przy ładowaniu
    i rozładowaniu słupek pulsuje;
  - przyłącze świeci na pomarańczowo przy imporcie i zielono przy eksporcie, mocniej przy większej mocy;
  - po zmroku zapalają się okna – tym więcej, im większe zużycie budynku względem jego szczytu
    w tej dobie. Każde okno ma stałą „kolejność zapalania” (skrót z id i numeru okna), więc
    przy odtwarzaniu okna nie migają;
  - w czasie awarii na czerwono świecą panele budynku (okna działają dalej, bo zużycie zostaje), łopaty
    wiatraka albo bryła magazynu. Pasek pod makietą pokazuje wtedy stan, np. „awaria paneli 10:00–14:00”, więc
    zepsuty wiatrak różni się od stojącego z braku wiatru. Poza awarią stan to „sprawny”.
    Awarie pochodzą z wyniku doby, nie z formularza.

![Makieta – awaria paneli Bloku 1 w południe 2025-06-21](docs/img/widok-osiedla-awaria.png)

- **Dzień i noc.** `sky.ts` liczy wysokość i azymut słońca z czasu kroku i położenia osiedla
  z `estate.json` (uproszczony algorytm NOAA; test: w przesilenie letnie słońce w Krakowie
  góruje na ok. 63,4°). Słońce wędruje po niebie i przesuwa cienie, niebo przechodzi
  z granatu dnia przez fioletowy zmierzch do nocy, a nocą makietę oświetla słaby „księżyc”.
  Styl „dyspozytorni” zostaje: także w dzień niebo jest ciemne, żeby kable było widać.
- **Wybrany obiekt** ma w pasku pod makietą odczyt z tej samej chwili (`assetReading.ts`): budynek – panele i zużycie,
  magazyn – ładowanie albo rozładowanie i energię, wiatrak – produkcję i wiatr na 80 m, przyłącze – import albo eksport.
- **Legenda** kolorów jest zwinięta, żeby nie zasłaniała osiedla.
- **Wydajność.** Punkty są instancjami jednej siatki (`InstancedMesh`), poświata to
  `UnrealBloomPass` z progiem, więc świecą tylko kable, punkty, panele, okna i słupek magazynu.
  Warstwa obiektów nie tworzy własnych zasobów GPU – zmienia materiały brył. Pętla klatek staje,
  gdy karta jest ukryta albo makieta jest przewinięta poza ekran. Kod makiety (z Three.js) ładuje się osobno (`React.lazy`),
  więc koszt, ustawienia i oś nie czekają na niego.

**Budowanie.** `mvn verify` w module `vpp-frontend` pobiera Node (do `vpp-frontend/node/`), uruchamia
`npm ci`, `npm run build` (sprawdzenie typów TypeScript i budowa do `dist/`) oraz testy. Zbudowana
strona trafia do jara jako `public/`, a `WebServer` serwuje ją pod `/`.

**Praca nad frontendem** (szybkie odświeżanie bez przebudowy jara; wymaga Node 22+ lokalnie):

```bash
java -jar vpp-app/target/vpp-app.jar --serve   # w jednym terminalu: API na porcie 7070
cd vpp-frontend && npm install && npm run dev   # w drugim: strona na http://localhost:5173
```

**Testy** (Vitest, uruchamiane też przez Mavena w CI): układ i modele sceny, kadr widoku początkowego, odczyt obiektu, trasa kabli na prawdziwym `estate.json`, moc i kolor prądu w kablach (przypadki liczone ręcznie), ruch punktów w kierunku przepływu, pozycja słońca (przesilenia, wschód), wygląd obiektów w kroku (panele, okna, wirnik, magazyn, przyłącze, awaria), zwalnianie zasobów graficznych, kontrast kolorów w obu motywach, formatowanie liczb, kalendarz (granice zakresu, siatka miesiąca, klawisze, ciekawe dni z danymi w repo), ustawienia operatora (awarie, limit eksportu, opis), liczenie na żywo (szybkie zmiany, spóźniona odpowiedź, błędy, godzina po przeliczeniu), różnica do doby domyślnej i jej przyczyna, porównanie strategii (tańsza strategia, korekta o magazyn, tabela, przerwane zapytania), kwadranse awarii (granice, koniec doby, dni zmiany czasu), wiersze awarii, oś doby (skale, kształty, godziny w dni zmiany czasu, klawisze, gesty palcem, kropki zdarzeń), nawigacja, klient API
z udawanym `fetch` oraz dane osi (czas lokalny także w dni zmiany czasu, import/eksport) –
bez serwera i przeglądarki. Pakiety npm nie uruchamiają skryptów instalacyjnych
(`.npmrc`: `ignore-scripts=true`).

### Widok Doba

![Widok Doba – 2025-06-21 z awarią paneli Bloku 1 i limitem eksportu 100 kW, godzina 12:00](docs/img/widok-doba.png)

- **Jeden ekran.** Po lewej są wynik i ustawienia, po prawej makieta, a pod nią oś doby, więc skutek zmiany widać od razu
  w koszcie, na makiecie i na osi. Wysokość makiety zależy od okna: przy domyślnych ustawieniach całość mieści się
  na ekranie 1440 × 900, a w niższym oknie oś ma niższe wykresy. Gdy okno jest za niskie albo awarii jest dużo, strona się przewija.
  W oknie węższym niż 1000 px wszystko stoi w jednej kolumnie: makieta, oś, wynik, ustawienia. Koszt jest wtedy
  tuż nad ustawieniami, więc widać go podczas ich zmiany.
- **Ustawienia:** dzień, pogoda (prawdziwa z Open-Meteo albo syntetyczna), ceny (rynkowe RCE z PSE albo syntetyczne)
  i strategia regułowa lub cenowa, z jednym zdaniem o tym, co robi. Opcje są przełącznikami (`Switch`), więc widać
  je wszystkie naraz; z klawiatury zmieniają je strzałki. Gdy cen RCE dla wybranego dnia nie ma, pod wyborem cen pojawia się komunikat,
  że doba jest policzona na cenach syntetycznych, z powodem.
- **Wynik na żywo.** Nie ma przycisku liczenia: po otwarciu strony liczy się dzień 2025-06-21 (pogoda i ceny zapisane
  w repo, więc działa bez internetu), a potem doba przelicza się po każdej zmianie. Zapytanie wychodzi 200 ms
  po ostatniej zmianie, więc przeciąganie suwaka wysyła jedno. Nowa zmiana przerywa poprzednie obliczenie
  i na ekranie zostaje wynik ostatniej. Po błędzie widać jego powód, poprzedni wynik z opisem, jakich ustawień
  dotyczy, i przycisk **Spróbuj ponownie** (nie ma go, gdy serwer odrzucił same ustawienia).
- **Wybór dnia** (`DayPicker`, wspólny z porównaniem strategii): strzałki ‹ › zmieniają dzień o jeden, a kliknięcie
  daty otwiera kalendarz. Można w nim wybrać tylko dni z prawdziwą pogodą i cenami, od 14.06.2024 do dziś
  ([`GET /api/days`](#get-apidays)). Lista **Ciekawe dni** prowadzi do dób, na których dobrze widać działanie
  osiedla; ich pogoda i ceny są w repo, więc działają bez internetu. Kalendarz obsługuje klawiaturę: strzałki
  (dzień i tydzień), Home i End (początek i koniec tygodnia), Page Up i Page Down (miesiąc), Enter i Esc.

  ![Kalendarz – lista ciekawych dni i czerwiec 2025](docs/img/kalendarz.png)

- **Sterowanie i zdarzenia** (`OperatorControls`):
  - *magazyn*: automat (decyduje strategia), ładuj teraz, trzymaj do 17:00 (do tej godziny bez rozładowania),
  - *limit eksportu*: suwak co 10 kW od zakazu eksportu (0) do „bez limitu” na prawym końcu. Koniec wypada
    przy łącznej mocy paneli i wiatraka (230 kW), bo wyższy limit niczego by nie ograniczał,
  - *awarie*: wiatrak, magazyn albo panele budynku (zużycie budynku zostaje bez zmian), w pełnych
    kwadransach od–do albo do końca doby; może być ich kilka. **Dodaj awarię** proponuje panele pierwszego
    budynku w godzinach 10:00–14:00, bo w słoneczny dzień skutek widać od razu (wiatrak bez wiatru i tak stoi).

  **Wyczyść** przywraca automat i usuwa limit oraz awarie; dnia, źródeł danych i strategii nie zmienia. Nachodzące na siebie awarie jednego elementu odrzuca serwer
  (patrz [Walidacja zapytania](#walidacja-zapytania)). Porównanie strategii ma te same awarie i limit,
  ale pomija tryb magazynu, bo zastąpiłby decyzje obu strategii.
  Silnik obsługuje te ustawienia. Awaria baterii ma pierwszeństwo przed ręcznym ładowaniem;
  limit eksportu zachowuje bilans przez redukcję produkcji, gdy magazyn nie przyjmie nadwyżki.
- **Wynik doby** (`DaySummary`): cztery KPI z planu projektu, czyli koszt dnia, import, eksport i samowystarczalność,
  a po rozwinięciu **Więcej o tej dobie** pozostałe metryki (patrz [Metryki doby](#metryki-doby-kpi)).
- **Co dała zmiana ustawień.** Wynik jest porównany z tą samą dobą przy ustawieniach domyślnych (strategia regułowa,
  automat, bez awarii i limitu), np. „5,40 zł taniej niż przy ustawieniach domyślnych”. Dobę domyślną strona dolicza
  po głównym wyniku i tylko wtedy, gdy jeszcze jej nie ma dla tej samej pogody i cen. Zdanie pod wynikiem podaje
  przyczynę (`dayChange.ts`), np. „Taniej, bo gdy cena jest ujemna i za oddany prąd się dopłaca, osiedle oddaje go
  o 113,0 kWh mniej”. Koszt dnia to koszt importu minus przychód z eksportu, więc zdanie pojawia się tylko, gdy
  za co najmniej 80% zmian odpowiada jedna z tych części. Osobne zdanie mówi, ile energii więcej lub mniej zostaje
  w magazynie na koniec doby: przy „ładuj teraz” doba jest droższa także dlatego, że magazyn kończy ją pełny.
  Miejsce na te zdania jest zawsze, więc suwak pod nimi nie ucieka spod kursora.

- **Oś doby** (`DayAxis`): cały dzień na jednym rysunku ze wspólną osią czasu, więc widać, co dzieje się jednocześnie,
  np. że magazyn jest pełny, gdy cena spada poniżej zera. Wiersze:
  1. *moc* – produkcja i zużycie [kW]; czerwone tło to czas awarii paneli lub wiatraka,
  2. *sieć* – import w górę, eksport w dół [kW], w tej samej skali co moc; przerywana linia to limit eksportu
     (limitu powyżej zakresu wiersza nie widać),
  3. *magazyn* – stan naładowania [kWh], a obok moc ładowania lub rozładowania; czerwone tło to awaria magazynu,
  4. *cena* [zł/kWh] – z wyróżnionymi godzinami ujemnej ceny, gdy za oddany prąd się dopłaca,
  5. *awarie* – pasek z godzinami dla każdego zepsutego elementu (gdy godziny się nie mieszczą, są w dymku),
  6. *zdarzenia* – kropki z dziennika, a pod nimi opis ostatniego zdarzenia do wybranej chwili.
- **Wybór chwili na osi:** kliknięcie, przeciągnięcie albo klawisze (strzałki – kwadrans, Page Up i Page Down – godzina,
  Home i End – początek i koniec doby). Po lewej są wartości w tej chwili, które zastępują legendę; po najechaniu myszą
  dotyczą kwadransa pod kursorem. Palec przesuwany w poziomie zmienia czas, a w pionie tylko przewija stronę.
- **Skala mocy** obejmuje też dobę z ustawieniami domyślnymi. Dzięki temu po awarii albo limicie widać,
  że krzywa spada, a nie że skala dopasowała się do mniejszych wartości.
- Oś jest rysowana w SVG w czasie lokalnym osiedla, także w dni z 92 i 100 kwadransami. Podczas odtwarzania zmieniają się
  tylko pionowa linia i liczby.

![Rozwinięty dziennik doby – zaznaczone zdarzenie 19:30](docs/img/dziennik-doby.png)

- **Dziennik doby** pod osią (rozwijany): wszystkie zdarzenia z godziną i kropką w kolorze energii, której dotyczą.
  Pełna kropka i sam obrys odróżniają dwa zdarzenia tej samej energii, np. magazyn pełny i rozładowany. Kliknięcie
  zdarzenia przenosi oś i makietę do jego kwadransa.
- **Pobierz CSV** zapisuje wyniki wszystkich kwadransów z dziennikiem w jednym pliku – dla doby, która jest na ekranie,
  także po błędzie obliczeń. Są tam też dane, których nie ma na osi, np. promieniowanie i temperatura.
- Zakładka **Porównanie strategii** liczy ten sam dzień obiema strategiami – patrz
  [Porównanie strategii](#m32--porównanie-strategii).
- Ustawienia, wynik, kwadrans i wybrany obiekt zostają po przejściu do porównania i z powrotem.
  Odświeżenie strony rozpoczyna nową sesję.
- Na dole strony jest podpis źródła cen, np. „rynkowe RCE (PSE) – cena hurtowa…”.
- **Kolory** znaczą to samo na osi i w dzienniku (`palette.ts`): żółty – produkcja, grafitowy – zużycie
  (w ciemnym motywie jasny), pomarańczowy – pobór z sieci, zielony – oddawanie do sieci, fioletowy – magazyn.
  Czerwony jest tylko dla awarii i błędów. Odcienie są dobrane tak, żeby rozróżniały je też osoby z daltonizmem.
  Makieta ma jaśniejsze odcienie tych samych barw; wyjątkiem jest własna energia, która płynie na zielono, bo żółty
  kabel zlewałby się z pomarańczowym. Strategie w porównaniu mają osobne kolory: niebieski i różowy.
- Strona dopasowuje się do jasnego / ciemnego motywu systemu i do szerokości okna, od telefonu
  o szerokości 320 px. Na telefonie wartości są nad wierszami osi, a godziny na niej co 6.
- Dni z Historical API mają dane godzinowe, więc produkcja na osi zmienia się „schodkami” co godzinę;
  dni z ostatnich ~3 miesięcy (Forecast API) mają dane co 15 minut i gładkie krzywe.

## Diagramy UML

Diagramy w PlantUML, w katalogu [`uml/`](uml/):

| Plik | Co pokazuje |
|---|---|
| [`01-przypadki-uzycia.puml`](uml/01-przypadki-uzycia.puml) | co może zrobić operator osiedla; Open-Meteo i PSE jako systemy zewnętrzne |
| [`02-sekwencja-symulacja-dnia.puml`](uml/02-sekwencja-symulacja-dnia.puml) | przebieg symulacji jednej doby krok po kroku |
| [`02-sekwencja-krok-bilansu.puml`](uml/02-sekwencja-krok-bilansu.puml) | jeden krok w silniku: awarie, produkcja i pobór, decyzja strategii, magazyn, limit eksportu, sprawdzenie bilansu |
| [`02-sekwencja-tryb-konsolowy.puml`](uml/02-sekwencja-tryb-konsolowy.puml) | tryb konsolowy: od argumentów, przez `SimulationService`, do pliku CSV, metryk i dziennika; `--compare`; kody błędów |
| [`02-sekwencja-pogoda-open-meteo.puml`](uml/02-sekwencja-pogoda-open-meteo.puml) | prawdziwa pogoda przez cache: plik albo zapytanie do Open-Meteo, dopasowanie do kroków, błędy |
| [`02-sekwencja-ceny-pse.puml`](uml/02-sekwencja-ceny-pse.puml) | ceny doby: plik CSV, RCE z PSE przez cache (strony, jednostki, czas końca kwadransu) albo zapas syntetyczny z powodem |
| [`02-sekwencja-api-symulacja.puml`](uml/02-sekwencja-api-symulacja.puml) | `POST /api/simulate`: od zapytania przeglądarki do odpowiedzi z wynikami, metrykami i dziennikiem; walidacja JSON i ustawień operatora, kody błędów |
| [`02-sekwencja-dziennik-zdarzen.puml`](uml/02-sekwencja-dziennik-zdarzen.puml) | dziennik doby (Observer): powiadomienia silnika, zdarzenia w odpowiedzi API, przejście do kwadransa i pobranie CSV |
| [`02-sekwencja-porownanie-strategii.puml`](uml/02-sekwencja-porownanie-strategii.puml) | porównanie strategii: pogoda i ceny pobrane raz, dwie doby, różnice i koszt z korektą o magazyn, liczenie na żywo w zakładce |
| [`02-sekwencja-ustawienia-operatora.puml`](uml/02-sekwencja-ustawienia-operatora.puml) | sterowanie w widoku doby: tryb magazynu, awarie i limit eksportu od formularza do wyniku, liczenie na żywo, różnica do doby domyślnej, awarie i limit na osi doby, błędy, wspólne ustawienia z porównaniem |
| [`02-sekwencja-makieta-osiedla.puml`](uml/02-sekwencja-makieta-osiedla.puml) | makieta osiedla: budowa sceny, kamera, wybór obiektu, zwalnianie zasobów |
| [`02-sekwencja-przeplywy-osiedla.puml`](uml/02-sekwencja-przeplywy-osiedla.puml) | makieta w chwili doby: kable, moc i kolor w kroku, obiekty (panele, okna, wirnik, magazyn) i ich awarie, słońce i niebo, animacja z poświatą, odtwarzanie |
| [`02-sekwencja-zmiana-strategii.puml`](uml/02-sekwencja-zmiana-strategii.puml) | wybrana strategia w silniku: `ExportLimit` → `ManualOverride` → strategia regułowa lub cenowa, redukcja produkcji przy limicie |
| [`03-diagram-klas.puml`](uml/03-diagram-klas.puml) | klasy kontraktu `vpp-domain` oraz modułów `vpp-engine`, `vpp-data` i `vpp-app` |
| [`04-stany-magazynu.puml`](uml/04-stany-magazynu.puml) | stany naładowania magazynu i przejścia przy ładowaniu i rozładowaniu |
| [`05-diagram-komponentow.puml`](uml/05-diagram-komponentow.puml) | komponenty: frontend w przeglądarce, serwer ze stroną i API, moduły, pliki danych, Open-Meteo i PSE |

Podgląd: plugin *PlantUML Integration* w IntelliJ IDEA (diagram klas wymaga Graphviza).

## Technologie

| Do czego | Narzędzie |
|---|---|
| język, budowanie | Java 25, Maven (wielomodułowy) |
| JSON | Jackson |
| logi | SLF4J + Logback |
| jeden plik wykonywalny | maven-shade-plugin (`vpp-app.jar`) |
| testy | JUnit 5, AssertJ, jqwik (testy właściwościowe) |
| pokrycie testami | JaCoCo |
| CI | GitHub Actions (`mvn -B verify`) |
| serwer HTTP | Javalin 7 (REST i strona z jara) |
| pogoda | Open-Meteo (Forecast i Historical Weather API), `java.net.http.HttpClient` |
| ceny energii | PSE – Rynkowa Cena Energii (API raportów), własny `SSLContext` z certyfikatem Certum |
| frontend | Vite, React, TypeScript, Vitest; budowa przez frontend-maven-plugin |
| oś doby i oś porównania | własny rysunek SVG w React |
| czcionka | Barlow (licencja OFL), w jarze razem ze stroną – działa bez internetu |
| scena 3D | Three.js (OrbitControls, poświata UnrealBloomPass) |

---

Zasady kursu (zapis na temat, terminy, wymagania co do katalogu `uml/`) są opisane w sekcji
**Projekt** w głównym [README](../README.md) repozytorium.
