package pl.agh.po.vpp.app;

import java.nio.file.Path;
import pl.agh.po.vpp.domain.StrategyType;
import java.time.LocalDate;
import java.util.Arrays;
import java.time.format.DateTimeParseException;

/**
 * Opcje trybu konsolowego, wczytane z argumentów programu.
 *
 * @param date       dzień symulacji
 * @param seed       ziarno danych syntetycznych (ten sam seed = ten sam wynik)
 * @param estateFile plik opisu osiedla
 * @param outputFile plik wynikowy CSV
 * @param weather    źródło pogody
 * @param cacheDir   katalog cache prawdziwej pogody
 * @param serve      true = uruchom serwer HTTP zamiast liczyć jedną dobę
 * @param port       port serwera HTTP
 * @param pricesCsv  plik z cenami; null = ceny syntetyczne z seeda
 * @param strategy   strategia magazynu w trybie konsolowym
 * @param compare    true = policz dobę obiema strategiami i wypisz porównanie (bez pliku CSV)
 * @param prices     źródło cen (pomijane, gdy podano {@code pricesCsv})
 * @param priceCacheDir katalog cache cen RCE z PSE
 */
public record CliOptions(LocalDate date, long seed, Path estateFile, Path outputFile,
                         WeatherSource weather, Path cacheDir, boolean serve, int port, Path pricesCsv, StrategyType strategy,
                         boolean compare, PriceSource prices, Path priceCacheDir) {

    public static final Path DEFAULT_ESTATE_FILE = Path.of("data", "estate.json");
    public static final long DEFAULT_SEED = 42L;
    public static final WeatherSource DEFAULT_WEATHER = WeatherSource.OPENMETEO;
    public static final Path DEFAULT_CACHE_DIR = Path.of("data", "weather-cache");
    public static final PriceSource DEFAULT_PRICES = PriceSource.PSE;
    public static final Path DEFAULT_PRICE_CACHE_DIR = Path.of("data", "price-cache");
    public static final int DEFAULT_PORT = 7070;

    public static final String USAGE = """
            Użycie: java -jar vpp-app.jar [opcje]
              --date RRRR-MM-DD   dzień symulacji (domyślnie dzisiaj)
              --weather ŹRÓDŁO    openmeteo (prawdziwa pogoda, domyślnie) albo synthetic
              --cache-dir KATALOG cache prawdziwej pogody (domyślnie data/weather-cache)
              --prices ŹRÓDŁO     pse (ceny RCE z PSE, domyślnie; bez notowań – syntetyczne) albo synthetic
              --price-cache-dir KATALOG  cache cen RCE (domyślnie data/price-cache)
              --prices-csv PLIK   ceny z pliku time,pricePlnPerKwh (zastępuje --prices)
              --strategy TYP      RULE_BASED (domyślnie) lub PRICE_BASED w trybie konsolowym
              --compare           policz dobę obiema strategiami i wypisz porównanie (bez pliku CSV)
              --seed LICZBA       ziarno danych syntetycznych: pogody i cen (domyślnie 42)
              --estate PLIK       plik osiedla (domyślnie data/estate.json)
              --out PLIK          plik wynikowy CSV (domyślnie wynik-<data>.csv)
              --serve             uruchom serwer HTTP z API (zamiast liczyć jedną dobę)
              --port NUMER        port serwera (domyślnie 7070)
              --help              ta pomoc""";

    public CliOptions {
        if (date == null || estateFile == null || outputFile == null || weather == null || cacheDir == null
                || prices == null || priceCacheDir == null) {
            throw new IllegalArgumentException("Brak daty, plików, źródła pogody lub cen albo katalogu cache");
        }
        if (port < 1 || port > 65535) {
            throw new IllegalArgumentException("Port musi być w zakresie 1–65535: " + port);
        }
        if (serve && compare) {
            throw new IllegalArgumentException("--compare działa tylko w trybie konsolowym, nie z --serve");
        }
    }

    /**
     * Wczytuje opcje z argumentów w postaci {@code --nazwa wartość} (oraz flagi {@code --serve} i
     * {@code --compare} bez wartości).
     *
     * @param today data przyjmowana, gdy brak {@code --date} (parametr, żeby testy nie zależały od zegara)
     * @throws IllegalArgumentException przy nieznanej opcji, brakującej albo błędnej wartości
     */
    public static CliOptions parse(String[] args, LocalDate today) {
        LocalDate date = today;
        long seed = DEFAULT_SEED;
        Path estateFile = DEFAULT_ESTATE_FILE;
        Path outputFile = null;
        WeatherSource weather = DEFAULT_WEATHER;
        Path cacheDir = DEFAULT_CACHE_DIR;
        Path pricesCsv = null;
        PriceSource prices = DEFAULT_PRICES;
        Path priceCacheDir = DEFAULT_PRICE_CACHE_DIR;
        StrategyType strategy = StrategyType.RULE_BASED;
        boolean serve = false;
        boolean compare = false;
        int port = DEFAULT_PORT;

        for (int i = 0; i < args.length; i += 2) {
            String option = args[i];
            if (option.equals("--serve") || option.equals("--compare")) {
                serve |= option.equals("--serve");
                compare |= option.equals("--compare");
                i--; // flaga bez wartości: następna opcja zaczyna się od razu
                continue;
            }
            if (i + 1 >= args.length) {
                throw new IllegalArgumentException("Brak wartości dla opcji " + option);
            }
            String value = args[i + 1];
            switch (option) {
                case "--date" -> date = parseDate(value);
                case "--seed" -> seed = parseSeed(value);
                case "--estate" -> estateFile = Path.of(value);
                case "--out" -> outputFile = Path.of(value);
                case "--weather" -> weather = WeatherSource.fromOption(value);
                case "--cache-dir" -> cacheDir = Path.of(value);
                case "--prices-csv" -> pricesCsv = Path.of(value);
                case "--prices" -> prices = PriceSource.fromOption(value);
                case "--price-cache-dir" -> priceCacheDir = Path.of(value);
                case "--strategy" -> strategy = parseStrategy(value);
                case "--port" -> port = parsePort(value);
                default -> throw new IllegalArgumentException("Nieznana opcja: " + option);
            }
        }

        if (outputFile == null) {
            outputFile = Path.of("wynik-" + date + ".csv");
        }
        return new CliOptions(date, seed, estateFile, outputFile, weather, cacheDir, serve, port, pricesCsv, strategy, compare,
                prices, priceCacheDir);
    }

    private static LocalDate parseDate(String value) {
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Błędna data: " + value + " (oczekiwano RRRR-MM-DD)", e);
        }
    }

    /** Nazwa strategii bez względu na wielkość liter, np. {@code price_based}. */
    private static StrategyType parseStrategy(String value) {
        for (StrategyType type : StrategyType.values()) {
            if (type.name().equalsIgnoreCase(value)) {
                return type;
            }
        }
        throw new IllegalArgumentException("Nieznana strategia: " + value + " (dozwolone: "
                + String.join(", ", Arrays.stream(StrategyType.values()).map(Enum::name).toList()) + ")");
    }

    private static int parsePort(String value) {
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Port musi być liczbą: " + value, e);
        }
    }

    private static long parseSeed(String value) {
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Seed musi być liczbą całkowitą: " + value, e);
        }
    }
}
