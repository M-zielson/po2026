# M2 · Magazyn energii, wiatr i panel operatora

**Termin z planu:** 25 listopada – 8 grudnia 2026 r.

Po M1 konsola potrafi policzyć dobę osiedla. W M2 nadwyżka produkcji może naładować magazyn, a zgromadzona energia pokryć późniejszy pobór. Operator wybierze dzień i zobaczy na panelu, ile energii osiedle pobrało z sieci oraz jak zmieniał się stan baterii. Makieta pokaże zasoby pod tymi samymi identyfikatorami co wyniki silnika.

| Etap | Odpowiedzialność | Zależność i stan na 30.11.2026 |
|---|---|---|
| 2.1 · Magazyn | A · silnik | Scalone w #20. Model pojedynczej baterii dostępny przez `Storage`. |
| 2.2 · Turbina | A · silnik | Scalone w #22. Krzywa mocy i progi turbiny. |
| 2.3 · Sterowanie | A · silnik | Scalone w #23. Bateria i turbina pracują w bilansie osiedla. |
| 2.4 · Pogoda | B · dane | Open-Meteo, cache i wybór pogody w CLI są już na `main`. Przy odbiorze sprawdzić scenariusz offline i zmianę czasu. |
| 2.5 · API i KPI | B · aplikacja | `MetricsCalculator` jest na `main`. Endpointy i WebServer są już na `main`. Odbiór pełnego M2 obejmie symulację z baterią i turbiną. |
| 2.6 · Panel | B · frontend | Szkielet, klient API i routing scalone w #21. Karty KPI i wykresy ECharts dodano w #24, a dokumentację panelu z magazynem i turbiną w #25. |
| 2.7 · Makieta | A · scena | Scalone w #26. Statyczna makieta pobiera położenie i parametry obiektów z API. |

## Jak rozliczamy energię w M2.1

`Battery.apply(requestedKw, stepHours)` zwraca średnią moc rzeczywiście przyjętą (+) lub oddaną (−) w kroku. Konstruktor przyjmuje pojemność i progi robocze w kWh, moc znamionową w kW, energię początkową i sprawność pełnego cyklu. Strategia i wybór wartości startowych dla osiedla należą do integracji M2.3.

Dla sprawności pełnego cyklu 0,81 każdy kierunek ma sprawność 0,9. Ładowanie mocą 10 kW przez godzinę zwiększa energię wewnętrzną o 9 kWh. Rozładowanie tych 9 kWh dostarcza osiedlu 8,1 kWh. Przy granicy roboczej magazyn zmniejsza wykonaną moc, a kolejne polecenie w tym samym kierunku zwraca zero. Licznik EFC sumuje bezwzględne zmiany energii wewnętrznej i dzieli wynik przez dwukrotność fizycznej pojemności. `BatteryState.isFull()` i `isEmpty()` nadal opisują fizyczną pojemność i zero.

## Kolejność przeglądów i commitów

Każdy zakres ma własny odbiór, testy i końcowy commit `docs(uml)`. Poniższy podział opisuje także odpowiedzialności już zrealizowane przez B. Przy rozwoju danych i API punktem startowym jest aktualny kod oraz historia istniejących PR-ów.

### M2.1 · `feature/m2-battery-storage`

Battery implements Storage: state(), ratedPowerKw(), apply(requestedKw, stepHours), granice SoC, symetryczna sprawność sqrt(etaRt), zliczanie EFC. Zbyt duże poprawne żądanie przycinaj, błędne parametry odrzucaj. SoC min/max i sprawność mogą być konfiguracją silnika; nie rozszerzaj automatycznie AssetConfig.

**Podział commitów**

1. feat(engine): model Battery z konfiguracją energii mocy i stanu początkowego
2. feat(engine): przycinanie poleceń sprawność i zliczanie cykli magazynu
3. test(engine): granice magazynu i własności SoC mocy oraz sprawności w jqwik
4. docs(engine): opis M2, zależności i kryteriów odbioru
5. docs(uml): aktualizacja klas i przejść stanów magazynu

**Kryterium odbioru** — energia wewnętrzna zgadza się z mocą i czasem, brak przekroczeń pojemności, poprawne sekwencje ładowania/rozładowania. BatteryState obecnie ma tylko socKwh/capacityKwh, więc progi robocze nie mogą po cichu zmienić semantyki isFull/isEmpty.

### M2.2 · `feature/m2-wind-generation`

WindTurbine extends AbstractGenerator, rawPowerKw(Conditions), progi 3/12/25 m/s, część sześcienna, clipping i istniejący AssetState.

**Podział commitów**

1. feat(engine): konfiguracja i walidacja progów WindTurbine
2. feat(engine): implementacja krzywej mocy turbiny wiatrowej
3. test(engine): parametryczne testy cut-in rated cut-out i stanów turbiny
4. docs(uml): aktualizacja generatorów i relacji WindTurbine

Test parametryczny krzywej może wykonać B jako zadanie przekrojowe. **Kryterium odbioru** — zero dla v<3 i v>=25, moc znamionowa w [12,25), poprawne granice.

### M2.3 · `feature/m2-rule-based-dispatch`

RuleBasedStrategy.decide(), rozszerzenie EstateBuilder o baterię i wiatrak, dołączenie do VirtualPowerPlant.step(). Strategia wyznacza życzenie; Battery.apply() realizuje ograniczenia, a VPP dopiero potem przelicza gridKw. Brak baterii nadal działa.

**Podział commitów**

1. feat(engine): implementacja RuleBasedStrategy i konfiguracji limitów baterii
2. feat(engine): dołączenie wiatraka magazynu i dispatchu do buildera oraz VPP
3. test(engine): bilans całego osiedla z ograniczoną baterią i zdarzeniami progowymi
4. docs(uml): aktualizacja strategii buildera i sekwencji baterii w kroku

Zależności — M2.1–M2.2. **Kryterium odbioru** — nadwyżka ładuje, deficyt rozładowuje, resztę pokrywa GRID. Pełny/pusty magazyn emituje zdarzenie przy przejściu, nie w każdym kolejnym kroku. Maksymalnej mocy nie odczytuj z BatteryState, bo nie ma tam takiego pola; przekaż ją konfiguracją strategii.

### M2.4 · `feature/m2-weather-cache`

OpenMeteoWeatherProvider z java.net.http.HttpClient, mapowanie na Weather, CachingWeatherProvider jako dekorator, próbki dni offline. Dopasowanie danych do Timeline, strefy, jednostek i brakujących obserwacji. Przed implementacją sprawdź aktualne oficjalne API Open-Meteo; szczegóły i ograniczenia z PDF są historyczne.

**Podział commitów**

1. feat(engine): klient Open-Meteo i mapowanie pogody w vpp-data
2. feat(engine): cache pogody oraz jawny wybór źródła w aplikacji
3. test(engine): nagrane odpowiedzi timeout błędy cache i dopasowanie do DST
4. docs(engine): opis źródeł pogody cache i scenariusza offline
5. docs(uml): aktualizacja providerów cache i sekwencji pobrania pogody

**Kryterium odbioru** — testy bez prawdziwych zapytań internetowych; klucz cache obejmuje lokalizację, dzień i parametry danych. Dane syntetyczne są jawnym trybem, nie cichym zastępowaniem błędnych danych rzeczywistych.

### M2.5 · `feature/m2-simulation-api`

WebServer, GET /api/estate, POST /api/simulate, DTO aplikacyjne, walidacja żądań, wywołanie DaySimulator. MetricsCalculator oblicza import, eksport, koszt i samowystarczalność z rzeczywistych czasów kroków. Zdefiniuj formułę KPI i sposób traktowania magazynu. Nie dopisuj metryk do SimulationResult bez osobnego PR-a kontraktu.

**Podział commitów**

1. feat(engine): MetricsCalculator i modele odpowiedzi aplikacji
2. feat(engine): endpointy osiedla i symulacji w WebServer
3. test(engine): API walidacja błędów i metryki dla ręcznie policzonych scenariuszy
4. docs(engine): opis API jednostek KPI i uruchomienia serwera
5. docs(uml): aktualizacja klas API metryk i sekwencji żądania symulacji

Zależności — M1.5, odbiór pełnego M2 również M2.3–M2.4. Dodanie Javalin wymaga wcześniejszej wyraźnej zgody na zależność; sam plan jej nie udziela.

### M2.6 · `feature/m2-operator-dashboard`

Szkielet Vite/React/TypeScript, api.ts, wspólny magazyn stanu wyników, routing /panel i /osiedle. Panel: dzień, uruchomienie, wykres produkcji/poboru/SoC, KPI. Konfiguracja strategii udostępnia tylko faktycznie obsługiwane opcje. Jeden stan wyników i indeks czasu dla obu widoków. Uwzględnij serwowanie produkcyjnego frontendu z aplikacji i docelowe pakowanie w jar.

**Podział commitów**

1. feat(engine): szkielet frontendu routing i klient API z typami
2. feat(engine): panel symulacji wykresy KPI i wspólny stan wyników
3. test(engine): obsługa danych API błędów jednostek i produkcyjnego budowania frontendu
4. docs(engine): instrukcja budowania i uruchomienia panelu z aplikacją
5. docs(uml): aktualizacja komponentów frontendu i sekwencji panelu

Zależność — M2.5. Biblioteki JS i integrację procesu budowania uzgodnij przed zmianą zależności. Nie dodawaj test runnera bez zgody. Dla UI wykonaj dostępne testy i weryfikację w przeglądarce.

### M2.7 · `feature/m2-estate-scene`

EstateScene, komponenty Building/Wind/Battery/Grid, pozycje z GET /api/estate, kamera i wybór obiektu. Użyj fundamentu i api.ts B. Na tym etapie statyczna makieta, bez własnych obliczeń fizycznych.

**Podział commitów**

1. feat(engine): struktura sceny 3D i odwzorowanie pozycji osiedla
2. feat(engine): bryły zasobów kamera i identyfikacja elementów po assetId
3. test(engine): mapowanie wszystkich typów osiedla i zgodność identyfikatorów sceny
4. docs(uml): aktualizacja komponentów sceny i przepływu konfiguracji osiedla

Zależność — M2.6. **Kryterium odbioru** — wszystkie elementy estate.json widoczne, poprawne osie x/z, niezależność od nieobecnych wyników symulacji.

## Odbiór całego M2

Uruchomić symulację dla osiedla z baterią i turbiną. Sprawdzić nocny deficyt, nadwyżkę PV i osiągnięcie granicy SoC. Dla każdego kroku produkcja plus wymiana z siecią musi odpowiadać poborowi plus rzeczywistej mocy baterii. Porównać energię w podsumowaniu API z sumą mocy pomnożonych przez czasy kroków. Na panelu i makiecie wskazać ten sam zasób z `estate.json`. Wykonać odbiór również na zapisanej dobie pogodowej bez dostępu do sieci.

### Wynik odbioru API

Dla 21 czerwca 2025 r., pogody Open-Meteo z repozytorium i seeda 42 API zwraca 96 kwadransów.
Produkcja wyniosła 1477,77 kWh, zużycie 1387,87 kWh, import 505,15 kWh, a eksport 668,81 kWh.
Magazyn przyjął 211,15 kWh i oddał 284,90 kWh. Zaczynał dobę częściowo naładowany i osiągnął oba krańce zakresu 0–200 kWh.

`WebServerTest` uruchamia serwer z zapisanymi danymi pogodowymi i odłączonym zewnętrznym dostawcą.
W każdym kroku porównuje bilans mocy i identyfikatory przepływów z listą obiektów używaną przez makietę.
Sześć sum energii dobowej przelicza z mocy i długości kroku. Dodatkowe przypadki z pogodą syntetyczną obejmują 92 i 100 kwadransów przy zmianie czasu.

### Odbiór wspólnego wyniku M2.6

W panelu wybierz pogodę syntetyczną i datę 25 października 2026 r., uruchom symulację, a potem wybierz drugi kwadrans oznaczony `02:15 (2)` oraz magazyn energii.
Po przejściu na makietę i z powrotem oba widoki pokazują ten sam obiekt, czas i wartości mocy.
Powrót do panelu zachowuje formularz. Udane przeliczenie kolejnej doby ustawia czas na pierwszy kwadrans.
Po błędzie nadal można obejrzeć ostatni poprawny wynik. Bezpośrednie otwarcie makiety pokazuje zasoby osiedla jeszcze przed pierwszą symulacją.
