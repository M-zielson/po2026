package pl.agh.po.vpp.app;

import pl.agh.po.vpp.data.events.EventLogListener;
import pl.agh.po.vpp.data.metrics.MetricsCalculator;
import pl.agh.po.vpp.data.metrics.StrategyComparison;
import pl.agh.po.vpp.data.price.SyntheticPriceProvider;
import pl.agh.po.vpp.data.price.CsvPriceProvider;
import pl.agh.po.vpp.domain.PriceProvider;
import pl.agh.po.vpp.data.weather.CachingWeatherProvider;
import pl.agh.po.vpp.data.weather.OpenMeteoWeatherProvider;
import pl.agh.po.vpp.data.weather.SyntheticWeatherProvider;
import pl.agh.po.vpp.domain.EstateConfig;
import pl.agh.po.vpp.domain.OperatorSettings;
import pl.agh.po.vpp.domain.SimulationListener;
import pl.agh.po.vpp.domain.SimulationResult;
import pl.agh.po.vpp.domain.StrategyType;
import pl.agh.po.vpp.domain.Timeline;
import pl.agh.po.vpp.domain.Weather;
import pl.agh.po.vpp.domain.WeatherProvider;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Policzenie jednej doby osiedla razem z metrykami – wspólne dla trybu konsolowego i serwera HTTP.
 * Składa gotowe części: pogodę (prawdziwą z cache albo syntetyczną), ceny, silnik, {@link MetricsCalculator}
 * i dziennik zdarzeń ({@link EventLogListener}, nowy dla każdej doby).
 * Obiekt nie ma zmieniającego się stanu, więc serwer może go używać w wielu zapytaniach naraz.
 */
public class SimulationService {

    private final EstateConfig estate;
    private final DaySimulator simulator;
    private final WeatherProvider realWeather;
    private final PriceProvider filePrices;
    private final MetricsCalculator metrics = new MetricsCalculator();

    /**
     * @param realWeather pogoda dla {@link WeatherSource#OPENMETEO} (testy podstawiają cache z repo bez internetu)
     */
    public SimulationService(EstateConfig estate, DaySimulator simulator, WeatherProvider realWeather) {
        this(estate, simulator, realWeather, null);
    }

    private SimulationService(EstateConfig estate, DaySimulator simulator, WeatherProvider realWeather, PriceProvider filePrices) {
        if (estate == null || simulator == null || realWeather == null) {
            throw new IllegalArgumentException("Wymagane osiedle, silnik i źródło prawdziwej pogody");
        }
        this.estate = estate;
        this.simulator = simulator;
        this.realWeather = realWeather;
        this.filePrices = filePrices;
    }

    /** Prawdziwa pogoda z Open-Meteo opakowana w cache w plikach (wzorzec Decorator). */
    public static SimulationService withOpenMeteo(EstateConfig estate, DaySimulator simulator, Path cacheDir) {
        return withOpenMeteo(estate, simulator, cacheDir, null);
    }

    public static SimulationService withOpenMeteo(EstateConfig estate, DaySimulator simulator, Path cacheDir, Path pricesCsv) {
        return new SimulationService(estate, simulator,
                new CachingWeatherProvider(new OpenMeteoWeatherProvider(), cacheDir),
                pricesCsv == null ? null : new CsvPriceProvider(pricesCsv));
    }

    public EstateConfig estate() {
        return estate;
    }

    /**
     * @throws pl.agh.po.vpp.domain.WeatherUnavailableException brak pogody dla tego dnia
     * @throws IllegalArgumentException                         ustawienia, których silnik nie obsługuje
     * @throws IllegalStateException                            błąd wewnątrz silnika
     */
    public SimulationResponse simulate(SimulationRequest request, List<SimulationListener> listeners) {
        return run(timelineFor(request), request.operatorSettings(), weatherFor(request), pricesFor(request), listeners);
    }

    /**
     * Ta sama doba policzona strategią regułową i cenową (pole {@code strategy} zapytania jest pomijane).
     * Pogodę i ceny pobieramy <b>raz</b> i podajemy obu strategiom: prognoza z Open-Meteo dla bieżących dni
     * mogłaby się zmienić między dwoma pobraniami, a wtedy różnica wyników nie wynikałaby tylko ze strategii.
     *
     * @throws pl.agh.po.vpp.domain.WeatherUnavailableException brak pogody dla tego dnia
     * @throws IllegalArgumentException                         ustawienia, których silnik nie obsługuje
     * @throws IllegalStateException                            błąd wewnątrz silnika
     */
    public ComparisonResponse compare(SimulationRequest request) {
        Timeline timeline = timelineFor(request);
        List<Weather> weather = List.copyOf(weatherFor(request).weatherFor(timeline, estate.location()));
        List<Double> prices = List.copyOf(pricesFor(request).pricesFor(timeline));
        WeatherProvider sameWeather = (t, location) -> weather;
        PriceProvider samePrices = t -> prices;
        OperatorSettings settings = request.operatorSettings();
        SimulationResponse rule = run(timeline, settings.withStrategy(StrategyType.RULE_BASED),
                sameWeather, samePrices, List.of());
        SimulationResponse price = run(timeline, settings.withStrategy(StrategyType.PRICE_BASED),
                sameWeather, samePrices, List.of());
        return new ComparisonResponse(rule, price,
                StrategyComparison.between(rule.result(), rule.metrics(), price.result(), price.metrics()));
    }

    private SimulationResponse run(Timeline timeline, OperatorSettings settings, WeatherProvider weather,
                                   PriceProvider prices, List<SimulationListener> listeners) {
        // Dziennik słucha zawsze, obok słuchaczy z zewnątrz (np. paska postępu w konsoli).
        var eventLog = new EventLogListener();
        List<SimulationListener> all = new ArrayList<>(listeners);
        all.add(eventLog);
        SimulationResult result = simulator.simulate(estate, timeline, settings, weather, prices, all);
        return new SimulationResponse(result, metrics.calculate(result), eventLog.events());
    }

    private Timeline timelineFor(SimulationRequest request) {
        return Timeline.of(request.date(), estate.location().zone());
    }

    private PriceProvider pricesFor(SimulationRequest request) {
        return filePrices != null ? filePrices : new SyntheticPriceProvider(request.seed());
    }

    private WeatherProvider weatherFor(SimulationRequest request) {
        return switch (request.weather()) {
            case OPENMETEO -> realWeather;
            case SYNTHETIC -> new SyntheticWeatherProvider(request.seed());
        };
    }
}
