package pl.agh.po.vpp.app;

import org.junit.jupiter.api.Test;
import pl.agh.po.vpp.app.PriceInfo.PriceOrigin;
import pl.agh.po.vpp.data.EstateLoader;
import pl.agh.po.vpp.data.price.CachingPriceProvider;
import pl.agh.po.vpp.data.price.PseRcePriceProvider;
import pl.agh.po.vpp.data.price.SyntheticPriceProvider;
import pl.agh.po.vpp.data.weather.HttpFetcher;
import pl.agh.po.vpp.data.weather.SyntheticWeatherProvider;
import pl.agh.po.vpp.domain.EstateConfig;
import pl.agh.po.vpp.domain.PriceProvider;
import pl.agh.po.vpp.domain.StepResult;
import pl.agh.po.vpp.domain.StrategyType;
import pl.agh.po.vpp.domain.WeatherProvider;
import pl.agh.po.vpp.domain.WeatherUnavailableException;

import java.io.IOException;
import java.nio.file.Path;
import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

class SimulationServiceTest {

    private static final EstateConfig ESTATE = new EstateLoader().load(Path.of("..", "data", "estate.json"));
    private static final SimulationRequest SUMMER_DAY = new SimulationRequest(LocalDate.of(2025, 6, 21),
            WeatherSource.OPENMETEO, 42L, null, null, List.of(), null, null);
    private static final Path SAVED_PRICES = Path.of("..", "data", "price-cache");
    /** Klient HTTP dla PSE bez internetu: działają tylko dni zapisane w {@link #SAVED_PRICES}. */
    private static final HttpFetcher NO_INTERNET = uri -> {
        throw new IOException("Brak internetu (test)");
    };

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
                null, List.of(), null, null);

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

    // ---------- walidacja ustawień ----------

    @Test
    void bledneUstawieniaPrzerywajaZanimPobierzemyPogodeICeny() {
        PriceProvider forbidden = timeline -> {
            throw new AssertionError("przy błędnych ustawieniach nie pytamy o ceny");
        };
        var service = new SimulationService(ESTATE, (estate, timeline, settings, weather, prices, listeners) -> {
            throw new AssertionError("silnik nie powinien liczyć doby z błędnymi ustawieniami");
        }, countingWeather, forbidden);
        var invalid = new SimulationRequest(SUMMER_DAY.date(), WeatherSource.OPENMETEO, 42L, null, null,
                List.of(pl.agh.po.vpp.domain.AssetOutage.allDay("wiatrak-9")), -1.0, null);

        assertThatThrownBy(() -> service.simulate(invalid, List.of()))
                .isInstanceOfSatisfying(InvalidRequestException.class,
                        e -> assertThat(e.problems()).extracting(RequestProblem::field)
                                .containsExactly("outages[0].assetId", "exportLimitKw"));
        assertThatThrownBy(() -> service.compare(invalid)).isInstanceOf(InvalidRequestException.class);
        assertThat(weatherCalls).hasValue(0);
    }

    // ---------- źródło cen ----------

    /** Serwis z cenami RCE z cache w repo; PSE „bez internetu”. */
    private SimulationService withSavedPrices() {
        PriceProvider pse = new CachingPriceProvider(new PseRcePriceProvider(NO_INTERNET, Clock.systemUTC()), SAVED_PRICES);
        return new SimulationService(ESTATE, new EngineDaySimulator(), countingWeather, pse);
    }

    private static SimulationRequest request(LocalDate date, PriceSource prices) {
        return new SimulationRequest(date, WeatherSource.SYNTHETIC, 42L, null, null, List.of(), null, prices);
    }

    private static List<Double> pricesOf(SimulationResponse response) {
        return response.result().steps().stream().map(StepResult::conditions).map(c -> c.pricePlnPerKwh()).toList();
    }

    @Test
    void cenyRceZCacheTrafiajaDoSilnika() {
        SimulationResponse response = withSavedPrices().simulate(request(LocalDate.of(2025, 6, 21), PriceSource.PSE), List.of());

        assertThat(response.priceSource()).isEqualTo(new PriceInfo(PriceOrigin.PSE_RCE, null));
        List<Double> prices = pricesOf(response);
        assertThat(prices).hasSize(96);
        assertThat(prices.getFirst()).isEqualTo(0.53107);
        assertThat(prices).anyMatch(price -> price < 0); // w południe 21.06.2025 RCE było ujemne
    }

    @Test
    void brakNotowanRceToCenySyntetyczneZNotatka() {
        LocalDate notSaved = LocalDate.of(2025, 6, 22);
        SimulationResponse response = withSavedPrices().simulate(request(notSaved, PriceSource.PSE), List.of());

        assertThat(response.priceSource().origin()).isEqualTo(PriceOrigin.SYNTHETIC);
        assertThat(response.priceSource().note()).contains("Brak połączenia z PSE", "2025-06-22");
        assertThat(pricesOf(response)).isEqualTo(new SyntheticPriceProvider(42).pricesFor(response.result().timeline()));
    }

    @Test
    void zamowioneCenySyntetyczneNiePytajaPse() {
        PriceProvider forbidden = timeline -> {
            throw new AssertionError("ceny syntetyczne nie powinny pytać PSE");
        };
        var service = new SimulationService(ESTATE, new EngineDaySimulator(), countingWeather, forbidden);

        SimulationResponse response = service.simulate(request(LocalDate.of(2025, 6, 21), PriceSource.SYNTHETIC), List.of());

        assertThat(response.priceSource()).isEqualTo(new PriceInfo(PriceOrigin.SYNTHETIC, null));
    }

    @Test
    void porownanieMaTeSameCenyRceDlaObuStrategii() {
        ComparisonResponse response = withSavedPrices().compare(request(LocalDate.of(2025, 10, 26), PriceSource.PSE));

        assertThat(response.ruleBased().priceSource().origin()).isEqualTo(PriceOrigin.PSE_RCE);
        assertThat(response.priceBased().priceSource()).isEqualTo(response.ruleBased().priceSource());
        assertThat(pricesOf(response.ruleBased())).hasSize(100).isEqualTo(pricesOf(response.priceBased()));
    }

    @Test
    void serwisBezCenPseLiczyNaSyntetycznych() {
        SimulationResponse response = service.simulate(SUMMER_DAY, List.of());

        assertThat(response.priceSource().origin()).isEqualTo(PriceOrigin.SYNTHETIC);
        assertThat(response.priceSource().note()).isEqualTo("ceny PSE nie są podłączone");
    }
}
