package pl.agh.po.vpp.app;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import pl.agh.po.vpp.app.PriceInfo.PriceOrigin;
import pl.agh.po.vpp.data.events.EventLogListener;
import pl.agh.po.vpp.data.metrics.MetricsCalculator;
import pl.agh.po.vpp.data.metrics.StrategyComparison;
import pl.agh.po.vpp.data.price.CachingPriceProvider;
import pl.agh.po.vpp.data.price.CsvPriceProvider;
import pl.agh.po.vpp.data.price.PricesUnavailableException;
import pl.agh.po.vpp.data.price.PseRcePriceProvider;
import pl.agh.po.vpp.data.price.SyntheticPriceProvider;
import pl.agh.po.vpp.data.weather.CachingWeatherProvider;
import pl.agh.po.vpp.data.weather.HttpFetcher;
import pl.agh.po.vpp.data.weather.OpenMeteoWeatherProvider;
import pl.agh.po.vpp.data.weather.SyntheticWeatherProvider;
import pl.agh.po.vpp.domain.EstateConfig;
import pl.agh.po.vpp.domain.OperatorSettings;
import pl.agh.po.vpp.domain.PriceProvider;
import pl.agh.po.vpp.domain.SimulationListener;
import pl.agh.po.vpp.domain.SimulationResult;
import pl.agh.po.vpp.domain.StrategyType;
import pl.agh.po.vpp.domain.Timeline;
import pl.agh.po.vpp.domain.Weather;
import pl.agh.po.vpp.domain.WeatherProvider;

import java.nio.file.Path;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;

/**
 * Policzenie jednej doby osiedla razem z metrykami – wspólne dla trybu konsolowego i serwera HTTP.
 * Składa gotowe części: pogodę (prawdziwą z cache albo syntetyczną), ceny (plik, RCE z PSE z cache albo
 * syntetyczne), silnik, {@link MetricsCalculator} i dziennik zdarzeń ({@link EventLogListener}, nowy dla każdej doby).
 *
 * <p>Ceny: plik z {@code --prices-csv} ma pierwszeństwo, potem źródło z zapytania. Gdy PSE nie ma notowań
 * ({@link PricesUnavailableException}), doba jest liczona na cenach syntetycznych, a {@link PriceInfo}
 * w odpowiedzi mówi dlaczego – brak cen nie przerywa symulacji tak jak brak pogody.
 *
 * <p>Obiekt nie ma zmieniającego się stanu, więc serwer może go używać w wielu zapytaniach naraz.
 */
public class SimulationService {

    private static final Logger log = LoggerFactory.getLogger(SimulationService.class);

    /** Ceny doby pobrane raz, razem z ich rzeczywistym źródłem. */
    private record DayPrices(List<Double> prices, PriceInfo info) {
    }

    private final EstateConfig estate;
    private final DaySimulator simulator;
    private final WeatherProvider realWeather;
    private final PriceProvider realPrices;
    private final PriceProvider filePrices;
    private final String filePricesName;
    private final SettingsValidator validator;
    private final MetricsCalculator metrics = new MetricsCalculator();

    /**
     * Serwis bez prawdziwych cen: zamówione ceny PSE zawsze kończą się zapasem syntetycznym (testy).
     *
     * @param realWeather pogoda dla {@link WeatherSource#OPENMETEO} (testy podstawiają cache z repo bez internetu)
     */
    public SimulationService(EstateConfig estate, DaySimulator simulator, WeatherProvider realWeather) {
        this(estate, simulator, realWeather, timeline -> {
            throw new PricesUnavailableException("ceny PSE nie są podłączone");
        });
    }

    /** @param realPrices ceny dla {@link PriceSource#PSE} (testy podstawiają cache z repo bez internetu) */
    public SimulationService(EstateConfig estate, DaySimulator simulator, WeatherProvider realWeather,
                             PriceProvider realPrices) {
        this(estate, simulator, realWeather, realPrices, null);
    }

    private SimulationService(EstateConfig estate, DaySimulator simulator, WeatherProvider realWeather,
                              PriceProvider realPrices, Path pricesCsv) {
        if (estate == null || simulator == null || realWeather == null || realPrices == null) {
            throw new IllegalArgumentException("Wymagane osiedle, silnik oraz źródła prawdziwej pogody i cen");
        }
        this.estate = estate;
        this.validator = new SettingsValidator(estate);
        this.simulator = simulator;
        this.realWeather = realWeather;
        this.realPrices = realPrices;
        this.filePrices = pricesCsv == null ? null : new CsvPriceProvider(pricesCsv);
        this.filePricesName = pricesCsv == null ? null : String.valueOf(pricesCsv.getFileName());
    }

    /**
     * Prawdziwe dane: pogoda z Open-Meteo i ceny RCE z PSE, każde opakowane w cache w plikach (wzorzec Decorator).
     *
     * @param pricesCsv plik cen, który zastępuje PSE i ceny syntetyczne; null = według zapytania
     */
    public static SimulationService withRealData(EstateConfig estate, DaySimulator simulator, Path weatherCacheDir,
                                                 Path priceCacheDir, Path pricesCsv) {
        return withRealData(estate, simulator, weatherCacheDir, priceCacheDir, pricesCsv, PseRcePriceProvider.httpFetcher());
    }

    /** Jak wyżej, z podanym klientem HTTP dla PSE (testy podstawiają taki, który nie łączy się z siecią). */
    public static SimulationService withRealData(EstateConfig estate, DaySimulator simulator, Path weatherCacheDir,
                                                 Path priceCacheDir, Path pricesCsv, HttpFetcher pseFetcher) {
        return new SimulationService(estate, simulator,
                new CachingWeatherProvider(new OpenMeteoWeatherProvider(), weatherCacheDir),
                new CachingPriceProvider(new PseRcePriceProvider(pseFetcher, Clock.systemUTC()), priceCacheDir),
                pricesCsv);
    }

    public EstateConfig estate() {
        return estate;
    }

    /** Dni z prawdziwą pogodą i cenami, do wyboru w kalendarzu strony. */
    public DayRange availableDays() {
        return DayRange.available(Clock.systemUTC(), estate.location().zone());
    }

    /**
     * @throws InvalidRequestException                          błędne ustawienia operatora ({@link SettingsValidator}) –
     *                                                          sprawdzane, zanim pobierzemy pogodę i ceny
     * @throws pl.agh.po.vpp.domain.WeatherUnavailableException brak pogody dla tego dnia
     * @throws IllegalArgumentException                         ustawienia, których silnik nie obsługuje,
     *                                                          albo plik cen, który nie pokrywa doby
     * @throws IllegalStateException                            błąd wewnątrz silnika
     */
    public SimulationResponse simulate(SimulationRequest request, List<SimulationListener> listeners) {
        validator.requireValid(request);
        Timeline timeline = timelineFor(request);
        WeatherProvider weather = weatherFor(request);
        DayPrices prices = pricesFor(request, timeline);
        return run(timeline, request.operatorSettings(), weather, prices, listeners);
    }

    /**
     * Ta sama doba policzona strategią regułową i cenową (pole {@code strategy} zapytania jest pomijane).
     * Pogodę i ceny pobieramy <b>raz</b> i podajemy obu strategiom: prognoza z Open-Meteo dla bieżących dni
     * mogłaby się zmienić między dwoma pobraniami, a wtedy różnica wyników nie wynikałaby tylko ze strategii.
     *
     * @throws InvalidRequestException                          błędne ustawienia operatora
     * @throws pl.agh.po.vpp.domain.WeatherUnavailableException brak pogody dla tego dnia
     * @throws IllegalArgumentException                         ustawienia, których silnik nie obsługuje
     * @throws IllegalStateException                            błąd wewnątrz silnika
     */
    public ComparisonResponse compare(SimulationRequest request) {
        validator.requireValid(request);
        Timeline timeline = timelineFor(request);
        List<Weather> weather = List.copyOf(weatherFor(request).weatherFor(timeline, estate.location()));
        DayPrices prices = pricesFor(request, timeline);
        WeatherProvider sameWeather = (t, location) -> weather;
        OperatorSettings settings = request.operatorSettings();
        SimulationResponse rule = run(timeline, settings.withStrategy(StrategyType.RULE_BASED),
                sameWeather, prices, List.of());
        SimulationResponse price = run(timeline, settings.withStrategy(StrategyType.PRICE_BASED),
                sameWeather, prices, List.of());
        return new ComparisonResponse(rule, price,
                StrategyComparison.between(rule.result(), rule.metrics(), price.result(), price.metrics()));
    }

    private SimulationResponse run(Timeline timeline, OperatorSettings settings, WeatherProvider weather,
                                   DayPrices prices, List<SimulationListener> listeners) {
        // Dziennik słucha zawsze, obok słuchaczy z zewnątrz (np. paska postępu w konsoli).
        var eventLog = new EventLogListener();
        List<SimulationListener> all = new ArrayList<>(listeners);
        all.add(eventLog);
        SimulationResult result = simulator.simulate(estate, timeline, settings, weather, t -> prices.prices(), all);
        return new SimulationResponse(result, metrics.calculate(result), eventLog.events(), prices.info());
    }

    private Timeline timelineFor(SimulationRequest request) {
        return Timeline.of(request.date(), estate.location().zone());
    }

    /** Pierwszeństwo: plik cen, potem źródło z zapytania; PSE bez notowań → ceny syntetyczne z notatką. */
    private DayPrices pricesFor(SimulationRequest request, Timeline timeline) {
        if (filePrices != null) {
            return new DayPrices(filePrices.pricesFor(timeline), new PriceInfo(PriceOrigin.CSV, filePricesName));
        }
        if (request.prices() == PriceSource.PSE) {
            try {
                return new DayPrices(List.copyOf(realPrices.pricesFor(timeline)), new PriceInfo(PriceOrigin.PSE_RCE, null));
            } catch (PricesUnavailableException e) {
                log.info("Ceny RCE niedostępne, liczę na syntetycznych: {}", e.getMessage());
                return syntheticPrices(request, timeline, e.getMessage());
            }
        }
        return syntheticPrices(request, timeline, null);
    }

    private static DayPrices syntheticPrices(SimulationRequest request, Timeline timeline, String note) {
        return new DayPrices(new SyntheticPriceProvider(request.seed()).pricesFor(timeline),
                new PriceInfo(PriceOrigin.SYNTHETIC, note));
    }

    private WeatherProvider weatherFor(SimulationRequest request) {
        return switch (request.weather()) {
            case OPENMETEO -> realWeather;
            case SYNTHETIC -> new SyntheticWeatherProvider(request.seed());
        };
    }
}
