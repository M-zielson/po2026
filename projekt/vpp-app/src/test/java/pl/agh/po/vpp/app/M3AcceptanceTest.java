package pl.agh.po.vpp.app;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import pl.agh.po.vpp.data.EstateLoader;
import pl.agh.po.vpp.data.price.CachingPriceProvider;
import pl.agh.po.vpp.data.price.PseRcePriceProvider;
import pl.agh.po.vpp.data.weather.CachingWeatherProvider;
import pl.agh.po.vpp.domain.AssetOutage;
import pl.agh.po.vpp.domain.BatteryMode;
import pl.agh.po.vpp.domain.StrategyType;
import pl.agh.po.vpp.domain.WeatherUnavailableException;
import pl.agh.po.vpp.engine.EnergyBalanceValidator;

import java.io.IOException;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

/** Regresja tabel odbioru z M3-implementation.md na zapisanej pogodzie i cenach RCE. */
class M3AcceptanceTest {
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-08T12:00:00Z"), ZoneOffset.UTC);
    private final SimulationService service = new SimulationService(
            new EstateLoader().load(Path.of("..", "data", "estate.json")),
            new EngineDaySimulator(),
            new CachingWeatherProvider((timeline, location) -> {
                throw new WeatherUnavailableException("Scenariusz odbioru wymaga pogody z repozytorium");
            }, Path.of("..", "data", "weather-cache"), CLOCK),
            new CachingPriceProvider(new PseRcePriceProvider(uri -> {
                throw new IOException("Scenariusz odbioru wymaga cen z repozytorium");
            }, CLOCK), Path.of("..", "data", "price-cache")));

    @ParameterizedTest(name = "{0}")
    @CsvSource(textBlock = """
            # scenariusz, strategia, tryb, awaria, od, do, limit, produkcja, import, eksport, samowystarczalność %, koszt
            domyślne, RULE_BASED, AUTO, , , , , 1477.8, 505.1, 668.8, 63.6, 344.07
            cenowa, PRICE_BASED, AUTO, , , , , 1477.8, 709.1, 880.0, 48.9, 432.25
            panele bloku, RULE_BASED, AUTO, block-1, 10:00, 14:00, , 1364.7, 505.1, 555.8, 63.6, 338.67
            awaria magazynu, RULE_BASED, AUTO, battery, 18:00, 20:00, , 1477.8, 505.1, 668.8, 63.6, 327.94
            limit 50 kW, RULE_BASED, AUTO, , , , 50, 1110.9, 505.1, 302.0, 63.6, 323.07
            limit zero, RULE_BASED, AUTO, , , , 0, 809.0, 505.1, 0.0, 63.6, 311.17
            ładuj teraz, RULE_BASED, CHARGE_NOW, , , , , 1477.8, 895.5, 880.0, 35.5, 554.80
            trzymaj na wieczór, RULE_BASED, HOLD_FOR_EVENING, , , , , 1477.8, 600.3, 774.5, 56.7, 392.71
            """)
    void letniScenariuszOdbioru(String scenario, StrategyType strategy, BatteryMode mode,
                              String assetId, LocalTime from, LocalTime to, Double limit,
                              double production, double imported, double exported, double selfSufficiency,
                              double cost) {
        List<AssetOutage> outages = assetId == null ? List.of() : List.of(new AssetOutage(assetId, from, to));
        var request = new SimulationRequest(LocalDate.of(2025, 6, 21), WeatherSource.OPENMETEO, 42L,
                strategy, mode, outages, limit, PriceSource.PSE);

        var response = service.simulate(request, List.of());

        assertThat(response.priceSource().origin()).isEqualTo(PriceInfo.PriceOrigin.PSE_RCE);
        assertThat(response.result().steps()).hasSize(96).allSatisfy(EnergyBalanceValidator::validate);
        // Tabele dokumentują energię i procenty do jednego miejsca, koszt do grosza.
        var metrics = response.metrics();
        assertThat(metrics.productionKwh()).isCloseTo(production, within(0.05));
        assertThat(metrics.importKwh()).isCloseTo(imported, within(0.05));
        assertThat(metrics.exportKwh()).isCloseTo(exported, within(0.05));
        assertThat(metrics.selfSufficiency() * 100).isCloseTo(selfSufficiency, within(0.05));
        assertThat(metrics.netCostPln()).isCloseTo(cost, within(0.005));
        if (limit != null) {
            assertThat(response.result().steps()).allSatisfy(step ->
                    assertThat(step.gridKw()).isGreaterThanOrEqualTo(-limit - 1e-9));
        }
    }

    @ParameterizedTest(name = "{0}, awaria {1}–{2}")
    @CsvSource(textBlock = """
            # dzień, awaria od, do, kroki, produkcja, koszt
            2025-10-18, , , 96, 1145.6, 257.42
            2025-10-18, 00:00, 00:00, 96, 738.4, 430.37
            2025-10-26, , , 100, 1056.6, 170.16
            2025-10-26, 02:00, 03:00, 100, 1031.5, 171.22
            """)
    void jesiennyScenariuszOdbioru(LocalDate date, LocalTime from, LocalTime to,
                                 int steps, double production, double cost) {
        List<AssetOutage> outages = from == null ? List.of() : List.of(new AssetOutage("wind-1", from, to));
        var request = new SimulationRequest(date, WeatherSource.OPENMETEO, 42L,
                StrategyType.RULE_BASED, BatteryMode.AUTO, outages, null, PriceSource.PSE);

        var response = service.simulate(request, List.of());

        assertThat(response.priceSource().origin()).isEqualTo(PriceInfo.PriceOrigin.PSE_RCE);
        assertThat(response.result().steps()).hasSize(steps).allSatisfy(EnergyBalanceValidator::validate);
        assertThat(response.metrics().productionKwh()).isCloseTo(production, within(0.05));
        assertThat(response.metrics().netCostPln()).isCloseTo(cost, within(0.005));
    }
}
