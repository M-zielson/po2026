package pl.agh.po.vpp.data.metrics;

import org.junit.jupiter.api.Test;
import pl.agh.po.vpp.domain.Conditions;
import pl.agh.po.vpp.domain.OperatorSettings;
import pl.agh.po.vpp.domain.SimulationResult;
import pl.agh.po.vpp.domain.StepResult;
import pl.agh.po.vpp.domain.StrategyType;
import pl.agh.po.vpp.domain.Timeline;
import pl.agh.po.vpp.domain.Weather;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

class StrategyComparisonTest {

    private static final Timeline TIMELINE = Timeline.of(LocalDate.of(2025, 6, 21), ZoneId.of("Europe/Warsaw"));
    private static final double EPS = 1e-9;

    private final MetricsCalculator metrics = new MetricsCalculator();

    /** Krok 15 min bez produkcji: zużycie 20 kW, bateria i sieć z bilansu (grid = 20 + battery). */
    private static StepResult step(int index, double price, double batteryKw, double socKwh) {
        Instant time = TIMELINE.steps().get(index);
        Conditions conditions = new Conditions(time, new Weather(time, 0, 0, 0, 0), price);
        return new StepResult(time, TIMELINE.step(), conditions, List.of(), 0, 20, batteryKw, 20 + batteryKw, socKwh);
    }

    private static SimulationResult day(StrategyType strategy, StepResult... steps) {
        return new SimulationResult(TIMELINE, OperatorSettings.defaults().withStrategy(strategy), List.of(steps));
    }

    private StrategyComparison compare(SimulationResult rule, SimulationResult price) {
        return StrategyComparison.between(rule, metrics.calculate(rule), price, metrics.calculate(price));
    }

    /**
     * Dwa kroki po 0,25 h, ceny 0,40 i 0,80 zł (średnia 0,60 zł):
     * <pre>
     * regułowa: magazyn nie pracuje   → import 20 + 20 kW = 5 + 5 kWh  → koszt 2,00 + 4,00 = 6,00 zł, magazyn 0 kWh
     * cenowa:   ładuje 40 kW w taniej → import 60 + 20 kW = 15 + 5 kWh → koszt 6,00 + 4,00 = 10,00 zł, magazyn 10 kWh
     * </pre>
     * Bez korekty cenowa jest droższa o 4,00 zł. Z korektą: 10 kWh × 0,60 = 6,00 zł wartości w magazynie,
     * więc cenowa kosztuje 4,00 zł, a regułowa 6,00 zł – cenowa taniej o 2,00 zł.
     */
    @Test
    void korektaOMagazynOdwracaWynikPorownania() {
        var rule = day(StrategyType.RULE_BASED, step(0, 0.40, 0, 0), step(1, 0.80, 0, 0));
        var price = day(StrategyType.PRICE_BASED, step(0, 0.40, 40, 10), step(1, 0.80, 0, 10));

        StrategyComparison c = compare(rule, price);

        assertThat(c.averagePricePlnPerKwh()).isCloseTo(0.60, within(EPS));
        assertThat(c.netCostDifferencePln()).isCloseTo(4.00, within(EPS));
        assertThat(c.ruleAdjustedCostPln()).isCloseTo(6.00, within(EPS));
        assertThat(c.priceAdjustedCostPln()).isCloseTo(4.00, within(EPS));
        assertThat(c.adjustedCostDifferencePln()).isCloseTo(-2.00, within(EPS));
        assertThat(c.cheaper()).isEqualTo(StrategyType.PRICE_BASED);
    }

    @Test
    void roznicePozostalychMetryk() {
        var rule = day(StrategyType.RULE_BASED, step(0, 0.40, 0, 0), step(1, 0.80, 0, 0));
        var price = day(StrategyType.PRICE_BASED, step(0, 0.40, 40, 10), step(1, 0.80, 0, 10));

        StrategyComparison c = compare(rule, price);

        assertThat(c.importDifferenceKwh()).isCloseTo(10, within(EPS));
        assertThat(c.exportDifferenceKwh()).isCloseTo(0, within(EPS));
        assertThat(c.peakImportDifferenceKw()).isCloseTo(40, within(EPS));
        assertThat(c.ruleFinalSocKwh()).isZero();
        assertThat(c.priceFinalSocKwh()).isEqualTo(10);
        assertThat(c.finalSocDifferenceKwh()).isEqualTo(10);
        // bez produkcji obie strategie mają samowystarczalność 0
        assertThat(c.selfSufficiencyDifference()).isCloseTo(0, within(EPS));
    }

    @Test
    void takieSameDobyToRemis() {
        var rule = day(StrategyType.RULE_BASED, step(0, 0.50, 0, 0));
        var price = day(StrategyType.PRICE_BASED, step(0, 0.50, 0, 0));

        StrategyComparison c = compare(rule, price);

        assertThat(c.netCostDifferencePln()).isZero();
        assertThat(c.cheaper()).isNull();
    }

    @Test
    void drozszaPoKorekcieJestCenowa() {
        // cenowa ładuje w drogim kroku i kończy z pustym magazynem – tylko traci
        var rule = day(StrategyType.RULE_BASED, step(0, 0.90, 0, 0), step(1, 0.30, 0, 0));
        var price = day(StrategyType.PRICE_BASED, step(0, 0.90, 20, 5), step(1, 0.30, -20, 0));

        assertThat(compare(rule, price).cheaper()).isEqualTo(StrategyType.RULE_BASED);
    }

    @Test
    void dobaBezZuzyciaNieMaRoznicySamowystarczalnosci() {
        Instant time = TIMELINE.start();
        var conditions = new Conditions(time, new Weather(time, 0, 0, 0, 0), 0.5);
        var idle = new StepResult(time, TIMELINE.step(), conditions, List.of(), 0, 0, 0, 0, 0);
        var rule = day(StrategyType.RULE_BASED, idle);
        var price = day(StrategyType.PRICE_BASED, idle);

        assertThat(compare(rule, price).selfSufficiencyDifference()).isNull();
    }

    @Test
    void pustaDobaMaZeroweWyniki() {
        StrategyComparison c = compare(day(StrategyType.RULE_BASED), day(StrategyType.PRICE_BASED));

        assertThat(c.averagePricePlnPerKwh()).isZero();
        assertThat(c.ruleFinalSocKwh()).isZero();
        assertThat(c.cheaper()).isNull();
    }

    @Test
    void inneWarunkiToNieTaSamaDoba() {
        var rule = day(StrategyType.RULE_BASED, step(0, 0.40, 0, 0));
        var price = day(StrategyType.PRICE_BASED, step(0, 0.45, 0, 0));

        assertThatThrownBy(() -> compare(rule, price))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("inne warunki");
    }

    @Test
    void innaLiczbaKrokowToNieTaSamaDoba() {
        var rule = day(StrategyType.RULE_BASED, step(0, 0.40, 0, 0));
        var price = day(StrategyType.PRICE_BASED, step(0, 0.40, 0, 0), step(1, 0.40, 0, 0));

        assertThatThrownBy(() -> compare(rule, price))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("liczba kroków");
    }
}
