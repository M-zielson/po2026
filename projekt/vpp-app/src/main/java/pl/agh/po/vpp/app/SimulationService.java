package pl.agh.po.vpp.app;

import pl.agh.po.vpp.data.metrics.MetricsCalculator;
import pl.agh.po.vpp.data.price.SyntheticPriceProvider;
import pl.agh.po.vpp.data.weather.CachingWeatherProvider;
import pl.agh.po.vpp.data.weather.OpenMeteoWeatherProvider;
import pl.agh.po.vpp.data.weather.SyntheticWeatherProvider;
import pl.agh.po.vpp.domain.EstateConfig;
import pl.agh.po.vpp.domain.SimulationListener;
import pl.agh.po.vpp.domain.SimulationResult;
import pl.agh.po.vpp.domain.Timeline;
import pl.agh.po.vpp.domain.WeatherProvider;

import java.nio.file.Path;
import java.util.List;

/**
 * Policzenie jednej doby osiedla razem z metrykami – wspólne dla trybu konsolowego i serwera HTTP.
 * Składa gotowe części: pogodę (prawdziwą z cache albo syntetyczną), ceny, silnik i {@link MetricsCalculator}.
 * Obiekt nie ma zmieniającego się stanu, więc serwer może go używać w wielu zapytaniach naraz.
 */
public class SimulationService {

    private final EstateConfig estate;
    private final DaySimulator simulator;
    private final WeatherProvider realWeather;
    private final MetricsCalculator metrics = new MetricsCalculator();

    /**
     * @param realWeather pogoda dla {@link WeatherSource#OPENMETEO} (testy podstawiają cache z repo bez internetu)
     */
    public SimulationService(EstateConfig estate, DaySimulator simulator, WeatherProvider realWeather) {
        if (estate == null || simulator == null || realWeather == null) {
            throw new IllegalArgumentException("Wymagane osiedle, silnik i źródło prawdziwej pogody");
        }
        this.estate = estate;
        this.simulator = simulator;
        this.realWeather = realWeather;
    }

    /** Prawdziwa pogoda z Open-Meteo opakowana w cache w plikach (wzorzec Decorator). */
    public static SimulationService withOpenMeteo(EstateConfig estate, DaySimulator simulator, Path cacheDir) {
        return new SimulationService(estate, simulator,
                new CachingWeatherProvider(new OpenMeteoWeatherProvider(), cacheDir));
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
        Timeline timeline = Timeline.of(request.date(), estate.location().zone());
        SimulationResult result = simulator.simulate(estate, timeline, request.operatorSettings(),
                weatherFor(request), new SyntheticPriceProvider(request.seed()), listeners);
        return new SimulationResponse(result, metrics.calculate(result));
    }

    private WeatherProvider weatherFor(SimulationRequest request) {
        return switch (request.weather()) {
            case OPENMETEO -> realWeather;
            case SYNTHETIC -> new SyntheticWeatherProvider(request.seed());
        };
    }
}
