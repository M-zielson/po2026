package pl.agh.po.vpp.engine;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import pl.agh.po.vpp.domain.*;
import pl.agh.po.vpp.engine.asset.*;
import java.time.*;
import java.util.*;
import static org.assertj.core.api.Assertions.*;

class OperatorControlsTest {
    private static final ZoneId ZONE = ZoneId.of("Europe/Warsaw");

    private Conditions conditions(String local, double sun, double wind, double price) {
        var time = LocalDateTime.parse(local).atZone(ZONE).toInstant();
        return new Conditions(time, new Weather(time, sun, wind, 25, 0), price);
    }

    private Battery battery(double initial) {
        return new Battery("battery", 20, 4, 0, 20, initial, 1);
    }

    private House house() {
        return new House("house", "", ZONE, new SolarPanel("house", "", AssetType.HOUSE, 10), 1,
                new ResidentialProfile(2, 0, 0, 0, 16, 3));
    }

    private OperatorSettings settings(BatteryMode mode, Double limit, AssetOutage... outages) {
        return new OperatorSettings(StrategyType.PRICE_BASED, mode, List.of(outages), limit, 42);
    }

    private VirtualPowerPlant plant(Battery battery) {
        return new VirtualPowerPlant(List.of(house()), "grid",
                List.of(new WindTurbine("wind", "", 5)), battery,
                new PriceBasedStrategy(4, PriceThresholds.DEFAULT));
    }

    @ParameterizedTest
    @CsvSource({"2026-06-21T16:59,0", "2026-06-21T17:00,-4",
            "2026-12-08T16:59,0", "2026-12-08T17:00,-4"})
    void holdUzywaGodzinyLokalnejILuzujeDokladnieO17(String local, double expected) {
        var battery = battery(10);
        var plant = plant(battery);
        plant.configureOperator(settings(BatteryMode.HOLD_FOR_EVENING, null), ZONE);
        var step = plant.step(conditions(local, 0, 0, 10), 0.25);
        assertThat(step.batteryKw()).isEqualTo(expected);
        EnergyBalanceValidator.validate(step);
    }

    @Test
    void holdPozwalaLadowacAChargeNowImportujePelnaMoc() {
        var plant = plant(battery(10));
        plant.configureOperator(settings(BatteryMode.HOLD_FOR_EVENING, null), ZONE);
        assertThat(plant.step(conditions("2026-12-08T12:00", 1000, 0, 0.5), 0.25).batteryKw())
                .isEqualTo(4);
        plant.configureOperator(settings(BatteryMode.CHARGE_NOW, null), ZONE);
        var step = plant.step(conditions("2026-12-08T18:00", 0, 0, 10), 0.25);
        assertThat(step.batteryKw()).isEqualTo(4);
        assertThat(step.importKw()).isEqualTo(6);
        EnergyBalanceValidator.validate(step);
    }

    @Test
    void awariaBudynkuWylaczaTylkoPvIAktywnePrzedzialyMogaSieNakladac() {
        var house = house();
        var plant = new VirtualPowerPlant(List.of(house), "grid", List.of());
        plant.configureOperator(settings(BatteryMode.AUTO, null,
                new AssetOutage("house", LocalTime.of(10, 0), LocalTime.of(12, 0)),
                new AssetOutage("house", LocalTime.of(11, 0), LocalTime.of(13, 0))), ZONE);
        for (String time : List.of("10:00", "11:59", "12:00", "12:59")) {
            var step = plant.step(conditions("2026-12-08T" + time, 1000, 0, 1), 0.25);
            assertThat(step.productionKw()).isZero();
            assertThat(step.consumptionKw()).isEqualTo(2);
            assertThat(house.state()).isEqualTo(AssetState.RUNNING);
            assertThat(house.roofPv().orElseThrow().state()).isEqualTo(AssetState.FAILED);
        }
        assertThat(plant.step(conditions("2026-12-08T13:00", 1000, 0, 1), 0.25).productionKw())
                .isEqualTo(10);
    }

    @Test
    void wiatrakIMagazynWylaczajaSieCalkowicieIPowracajaPoAwarii() {
        var battery = battery(10);
        var plant = plant(battery);
        plant.configureOperator(settings(BatteryMode.CHARGE_NOW, null,
                new AssetOutage("wind", LocalTime.NOON, LocalTime.of(13, 0)),
                new AssetOutage("battery", LocalTime.NOON, LocalTime.of(13, 0))), ZONE);
        var failed = plant.step(conditions("2026-12-08T12:00", 0, 12, 1), 0.25);
        assertThat(failed.flowOf("wind").orElseThrow().productionKw()).isZero();
        assertThat(failed.batteryKw()).isZero();
        assertThat(battery.state().socKwh()).isEqualTo(10);
        assertThat(battery.equivalentFullCycles()).isZero();
        var restored = plant.step(conditions("2026-12-08T13:00", 0, 12, 1), 0.25);
        assertThat(restored.flowOf("wind").orElseThrow().productionKw()).isEqualTo(5);
        assertThat(restored.batteryKw()).isEqualTo(4);
    }

    @Test
    void koniecOPolnocyIStanDisabledNieJestNadpisywanyPrzyPrzywroceniu() {
        var house = house();
        house.roofPv().orElseThrow().setState(AssetState.DISABLED);
        var plant = new VirtualPowerPlant(List.of(house), "grid", List.of());
        plant.configureOperator(settings(BatteryMode.AUTO, null,
                new AssetOutage("house", LocalTime.of(20, 0), LocalTime.MIDNIGHT)), ZONE);
        plant.step(conditions("2026-12-08T23:59", 1000, 0, 1), 0.25);
        assertThat(house.roofPv().orElseThrow().state()).isEqualTo(AssetState.FAILED);
        plant.reset();
        assertThat(house.roofPv().orElseThrow().state()).isEqualTo(AssetState.DISABLED);
        assertThat(plant.step(conditions("2026-12-08T19:59", 1000, 0, 1), 0.25).productionKw()).isZero();
    }

    @ParameterizedTest
    @CsvSource({"false,false,10,3", "true,false,20,3", "true,true,10,3",
            "true,false,10,3", "false,false,10,0", "true,false,20,0"})
    void limitEksportuZachowujeBilansIPrzeplywy(boolean withBattery, boolean failed,
                                               double initial, double limit) {
        var plant = plant(withBattery ? battery(initial) : null);
        var outages = failed ? new AssetOutage[]{AssetOutage.allDay("battery")} : new AssetOutage[0];
        plant.configureOperator(settings(BatteryMode.AUTO, limit, outages), ZONE);
        var step = plant.step(conditions("2026-12-08T12:00", 1000, 12, 0.5), 0.25);
        assertThat(step.exportKw()).isCloseTo(limit, within(1e-9));
        assertThat(step.consumptionKw()).isEqualTo(2);
        assertThat(step.productionKw()).isCloseTo(2 + step.batteryKw() + limit, within(1e-9));
        assertThat(plant.exportLimitReached()).isTrue();
        EnergyBalanceValidator.validate(step);
    }

    @Test
    void limitHamujeArbitrazowyEksportMagazynuBezOze() {
        var plant = plant(battery(10));
        plant.configureOperator(settings(BatteryMode.AUTO, 1.0), ZONE);
        var step = plant.step(conditions("2026-12-08T18:00", 0, 0, 10), 0.25);
        assertThat(step.batteryKw()).isEqualTo(-3);
        assertThat(step.exportKw()).isEqualTo(1);
        assertThat(plant.exportLimitReached()).isTrue();
        EnergyBalanceValidator.validate(step);
    }

    @Test
    void samoDotkniecieLimituNieGenerujeZdarzenia() {
        var plant = new VirtualPowerPlant(List.of(house()), "grid", List.of());
        plant.configureOperator(settings(BatteryMode.AUTO, 8.0), ZONE);
        var step = plant.step(conditions("2026-12-08T12:00", 1000, 0, 1), 0.25);
        assertThat(step.exportKw()).isEqualTo(8);
        assertThat(plant.exportLimitReached()).isFalse();
    }

    @ParameterizedTest
    @CsvSource({"2026-03-29,92", "2026-10-25,100"})
    void symulacjaEmitujeLimitPoKrokuIResetujeAwariePrzyPonowieniu(LocalDate date, int count) {
        var timeline = Timeline.of(date, ZONE);
        var house = house();
        var plant = new VirtualPowerPlant(List.of(house), "grid", List.of());
        var events = new ArrayList<Instant>();
        var finished = new ArrayList<SimulationResult>();
        var received = new ArrayList<Instant>();
        var listener = new SimulationListener() {
            public void onStep(StepResult step) { received.add(step.time()); }
            public void onExportLimitReached(Instant time) {
                assertThat(received.getLast()).isEqualTo(time);
                events.add(time);
            }
            public void onFinished(SimulationResult result) { finished.add(result); }
        };
        WeatherProvider weather = (t, l) -> t.steps().stream()
                .map(time -> new Weather(time, 1000, 0, 25, 0)).toList();
        var settings = settings(BatteryMode.HOLD_FOR_EVENING, 0.0,
                new AssetOutage("house", LocalTime.of(23, 0), LocalTime.MIDNIGHT));
        var simulation = new Simulation(plant, new Location(50, 20, ZONE), settings,
                weather, t -> Collections.nCopies(t.size(), 1.0), List.of(listener));
        var first = simulation.run(timeline);
        assertThat(events).hasSize(count - 4);
        assertThat(first.steps()).allSatisfy(EnergyBalanceValidator::validate);
        events.clear();
        assertThat(simulation.run(timeline)).isEqualTo(first);
        assertThat(events).hasSize(count - 4);
        assertThat(finished).containsExactly(first, first);
    }

    @Test
    void odrzucaNieznanyZasobGridINieskonczonyLimit() {
        for (String id : List.of("missing", "grid")) {
            assertThatThrownBy(() -> plant(null).configureOperator(
                    settings(BatteryMode.AUTO, null, AssetOutage.allDay(id)), ZONE))
                    .isInstanceOf(IllegalArgumentException.class);
        }
        assertThatThrownBy(() -> plant(null).configureOperator(
                settings(BatteryMode.AUTO, Double.NaN), ZONE)).isInstanceOf(IllegalArgumentException.class);
    }
}
