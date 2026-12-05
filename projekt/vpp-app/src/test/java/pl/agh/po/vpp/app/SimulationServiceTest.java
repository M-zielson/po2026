package pl.agh.po.vpp.app;

import org.junit.jupiter.api.Test;
import pl.agh.po.vpp.data.EstateLoader;
import pl.agh.po.vpp.data.weather.SyntheticWeatherProvider;
import pl.agh.po.vpp.domain.EstateConfig;
import pl.agh.po.vpp.domain.StrategyType;
import pl.agh.po.vpp.domain.WeatherProvider;
import pl.agh.po.vpp.domain.WeatherUnavailableException;

import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

class SimulationServiceTest {

    private static final EstateConfig ESTATE = new EstateLoader().load(Path.of("..", "data", "estate.json"));
    private static final SimulationRequest SUMMER_DAY = new SimulationRequest(LocalDate.of(2025, 6, 21),
            WeatherSource.OPENMETEO, 42L, null, null, List.of(), null);

    /** „Prawdziwa” pogoda, która liczy, ile razy o nią zapytano (pod spodem pogoda syntetyczna). */
    private final AtomicInteger weatherCalls = new AtomicInteger();
    private final WeatherProvider countingWeather = (timeline, location) -> {
        weatherCalls.incrementAndGet();
        return new SyntheticWeatherProvider(42).weatherFor(timeline, location);
    };
    private final SimulationService service = new SimulationService(ESTATE, new EngineDaySimulator(), countingWeather);

    @Test
    void porownaniePobieraPogodeRazIPodajeTeSameWarunkiObuStrategiom() {
        ComparisonResponse response = service.compare(SUMMER_DAY);

        assertThat(weatherCalls).hasValue(1);
        var rule = response.ruleBased().result();
        var price = response.priceBased().result();
        assertThat(rule.settings().strategy()).isEqualTo(StrategyType.RULE_BASED);
        assertThat(price.settings().strategy()).isEqualTo(StrategyType.PRICE_BASED);
        assertThat(price.steps()).hasSameSizeAs(rule.steps());
        for (int i = 0; i < rule.steps().size(); i++) {
            assertThat(price.steps().get(i).conditions()).isEqualTo(rule.steps().get(i).conditions());
        }
    }

    @Test
    void porownanieZgadzaSieZMetrykamiObuDob() {
        ComparisonResponse response = service.compare(SUMMER_DAY);

        var c = response.comparison();
        assertThat(c.netCostDifferencePln()).isCloseTo(
                response.priceBased().metrics().netCostPln() - response.ruleBased().metrics().netCostPln(), within(1e-9));
        assertThat(c.ruleFinalSocKwh()).isEqualTo(response.ruleBased().result().steps().getLast().batterySocKwh());
        assertThat(response.ruleBased().events()).isNotEmpty();
    }

    @Test
    void strategiaZZapytaniaNieMaZnaczenia() {
        var asPrice = new SimulationRequest(SUMMER_DAY.date(), SUMMER_DAY.weather(), 42L, StrategyType.PRICE_BASED,
                null, List.of(), null);

        assertThat(service.compare(asPrice)).isEqualTo(service.compare(SUMMER_DAY));
    }

    @Test
    void brakPogodyPrzerywaPorownanieZanimSilnikPoliczyDobe() {
        var noWeather = new SimulationService(ESTATE, (estate, timeline, settings, weather, prices, listeners) -> {
            throw new AssertionError("silnik nie powinien liczyć doby bez pogody");
        }, (timeline, location) -> {
            throw new WeatherUnavailableException("Brak internetu (test)");
        });

        assertThatThrownBy(() -> noWeather.compare(SUMMER_DAY)).isInstanceOf(WeatherUnavailableException.class);
    }
}
