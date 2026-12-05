package pl.agh.po.vpp.app;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import pl.agh.po.vpp.data.EstateLoader;
import pl.agh.po.vpp.data.export.CsvExporter;
import pl.agh.po.vpp.data.price.PseRcePriceProvider;
import pl.agh.po.vpp.data.weather.HttpFetcher;
import pl.agh.po.vpp.domain.EstateConfig;
import pl.agh.po.vpp.domain.InvalidEstateException;
import pl.agh.po.vpp.domain.SimulationListener;
import pl.agh.po.vpp.domain.Timeline;
import pl.agh.po.vpp.domain.WeatherUnavailableException;

import java.io.PrintStream;
import java.io.UncheckedIOException;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.CountDownLatch;

/**
 * Punkt wejścia aplikacji.
 * <ul>
 *   <li>tryb konsolowy (domyślny): liczy jedną dobę osiedla i zapisuje wyniki do CSV,</li>
 *   <li>{@code --compare}: liczy dobę obiema strategiami i wypisuje porównanie,</li>
 *   <li>{@code --serve}: serwer HTTP z API dla panelu operatora ({@link WebServer}).</li>
 * </ul>
 * Opcje w {@link CliOptions#USAGE}.
 */
public final class Main {

    static final int EXIT_OK = 0;
    static final int EXIT_DATA_ERROR = 1;
    static final int EXIT_USAGE_ERROR = 2;
    static final int EXIT_SIMULATION_ERROR = 3;

    private static final Logger log = LoggerFactory.getLogger(Main.class);

    private Main() {
    }

    public static void main(String[] args) {
        System.exit(run(args, System.out, System.err));
    }

    /**
     * Cały program bez {@code System.exit}, żeby dało się go przetestować.
     *
     * @return kod wyjścia: 0 sukces, 1 błąd danych (osiedle, zapis pliku, brak pogody), 2 błędne argumenty,
     *         3 błąd symulacji w silniku
     */
    static int run(String[] args, PrintStream out, PrintStream err) {
        return run(args, out, err, new EngineDaySimulator(), PseRcePriceProvider.httpFetcher());
    }

    /**
     * Jak {@link #run(String[], PrintStream, PrintStream)}, z podanym silnikiem i klientem HTTP dla PSE
     * (testy podstawiają własny silnik i klienta bez internetu).
     */
    static int run(String[] args, PrintStream out, PrintStream err, DaySimulator simulator, HttpFetcher pseFetcher) {
        if (Arrays.asList(args).contains("--help")) {
            out.println(CliOptions.USAGE);
            return EXIT_OK;
        }

        CliOptions options;
        try {
            options = CliOptions.parse(args, LocalDate.now());
        } catch (IllegalArgumentException e) {
            err.println("Błąd: " + e.getMessage());
            err.println(CliOptions.USAGE);
            return EXIT_USAGE_ERROR;
        }

        EstateConfig estate;
        try {
            estate = new EstateLoader().load(options.estateFile());
            log.info("Wczytano osiedle '{}' z {}", estate.name(), options.estateFile());
        } catch (InvalidEstateException e) {
            log.debug("Szczegóły błędu", e);
            err.println("Błąd: " + e.getMessage());
            return EXIT_DATA_ERROR;
        }

        SimulationService service;
        try {
            service = SimulationService.withRealData(estate, simulator, options.cacheDir(), options.priceCacheDir(),
                    options.pricesCsv(), pseFetcher);
        } catch (IllegalArgumentException | UncheckedIOException e) {
            err.println("Błąd: " + e.getMessage());
            return EXIT_DATA_ERROR;
        }
        return options.serve() ? serve(service, options, out, err) : simulateDay(service, options, out, err);
    }

    /** Tryb konsolowy: jedna doba, pasek postępu, metryki, dziennik zdarzeń i plik CSV – albo porównanie strategii. */
    private static int simulateDay(SimulationService service, CliOptions options, PrintStream out, PrintStream err) {
        EstateConfig estate = service.estate();
        try {
            Timeline timeline = Timeline.of(options.date(), estate.location().zone());

            out.printf("%s (%d elementów), %s, seed %d%n",
                    estate.name(), estate.assets().size(), options.date(), options.seed());
            out.println("Pogoda: " + describe(options));
            if (options.compare()) {
                out.println("Porównanie strategii RULE_BASED i PRICE_BASED na tej samej pogodzie i cenach");
                ComparisonResponse comparison = service.compare(new SimulationRequest(options.date(), options.weather(),
                        options.seed(), null, null, List.of(), null, options.prices()));
                out.println("Ceny: " + comparison.ruleBased().priceSource().describe());
                out.println(ConsoleMetricsFormatter.formatComparison(comparison));
                return EXIT_OK;
            }
            out.println("Strategia magazynu: " + options.strategy());

            List<SimulationListener> listeners = List.of(new ConsoleProgressListener(out, timeline.size()));
            SimulationResponse response = service.simulate(
                    new SimulationRequest(options.date(), options.weather(), options.seed(), options.strategy(),
                            null, List.of(), null, options.prices()), listeners);

            new CsvExporter().write(response.result(), response.events(), options.outputFile());
            log.info("Zapisano {} kroków do {}", response.result().steps().size(), options.outputFile());

            out.println("Ceny: " + response.priceSource().describe());
            out.println(ConsoleMetricsFormatter.format(response.metrics()));
            out.println(ConsoleMetricsFormatter.formatEvents(response.events(), timeline.zone()));
            out.println("Zapisano: " + options.outputFile());
            return EXIT_OK;
        } catch (InvalidEstateException | UncheckedIOException e) {
            log.debug("Szczegóły błędu", e);
            err.println("Błąd: " + e.getMessage());
            return EXIT_DATA_ERROR;
        } catch (WeatherUnavailableException e) {
            // Pogodę pobiera się przed pierwszym krokiem, więc pasek postępu jeszcze się nie zaczął.
            log.debug("Szczegóły błędu pogody", e);
            err.println("Błąd: " + e.getMessage());
            err.println("Użyj --weather synthetic albo dnia zapisanego w " + options.cacheDir()
                    + " (działa też bez internetu)");
            return EXIT_DATA_ERROR;
        } catch (InvalidRequestException e) {
            err.println("Błąd: " + e.getMessage());
            return EXIT_USAGE_ERROR;
        } catch (IllegalStateException | IllegalArgumentException e) {
            // Silnik przerwał dobę (np. niezgodny bilans, niepoprawne dane providera, nieobsługiwane
            // ustawienia). To błąd programu, nie danych użytkownika, więc pełny ślad idzie do logu.
            out.println(); // zamyka linię paska postępu, jeśli symulacja przerwała się w połowie
            log.error("Symulacja przerwana", e);
            err.println("Błąd symulacji: " + e.getMessage());
            return EXIT_SIMULATION_ERROR;
        }
    }

    /** Tryb serwera: działa do zamknięcia programu (Ctrl+C). */
    private static int serve(SimulationService service, CliOptions options, PrintStream out, PrintStream err) {
        WebServer server;
        try {
            server = new WebServer(service).start(options.port());
        } catch (RuntimeException e) {
            log.debug("Szczegóły błędu startu serwera", e);
            err.println("Błąd: nie udało się uruchomić serwera na porcie " + options.port() + ": " + e.getMessage());
            return EXIT_DATA_ERROR;
        }
        Runtime.getRuntime().addShutdownHook(new Thread(server::stop));
        out.println("Serwer VPP działa: http://localhost:" + server.port() + "/api/estate  (Ctrl+C kończy)");
        try {
            new CountDownLatch(1).await();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        return EXIT_OK;
    }

    private static String describe(CliOptions options) {
        return switch (options.weather()) {
            case OPENMETEO -> "Open-Meteo (cache: " + options.cacheDir() + ")";
            case SYNTHETIC -> "syntetyczna (seed " + options.seed() + ")";
        };
    }
}
