package pl.agh.po.vpp.engine;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import pl.agh.po.vpp.domain.*;
import pl.agh.po.vpp.engine.asset.*;

import java.time.*;
import java.util.*;

import static org.assertj.core.api.Assertions.*;

class RuleBasedDispatchTest {
    private static final ZoneId ZONE = ZoneId.of("UTC");

    private static Conditions conditions(double irradiance) {
        return new Conditions(Instant.EPOCH, new Weather(Instant.EPOCH, irradiance, 0, 25, 0), 1);
    }

    @ParameterizedTest
    @CsvSource({"8,3,-5", "-8,-3,5", "0,0,0"})
    void strategiaRespektujeMoc(double net, double battery, double grid) {
        var decision = new RuleBasedStrategy(3).decide(net, new BatteryState(5, 10), conditions(0));
        assertThat(decision.batteryKw()).isEqualTo(battery);
        assertThat(decision.gridKw()).isEqualTo(grid);
        assertThat(new RuleBasedStrategy(3).decide(net, new BatteryState(0, 0), conditions(0)).batteryKw()).isZero();
    }

    private VirtualPowerPlant plant(Battery battery) {
        var building = new House("h", "", ZONE, new SolarPanel("h", "", AssetType.HOUSE, 10), 1,
                new ResidentialProfile(2, 0, 0, 0, 16, 3));
        return new VirtualPowerPlant(List.of(building), "grid", List.of(), battery, new RuleBasedStrategy(3));
    }

    @Test
    void bilansPoOgraniczeniuSoCIOrazMocy() {
        var battery = new Battery("bat", 10, 3, 0, 10, 9, 1);
        var plant = plant(battery);
        var charging = plant.step(conditions(1000), 1);
        assertThat(charging.productionKw()).isEqualTo(10);
        assertThat(charging.batteryKw()).isEqualTo(1);
        assertThat(charging.gridKw()).isEqualTo(-7);
        assertThat(charging.batterySocKwh()).isEqualTo(10);
        var full = plant.step(conditions(1000), 1);
        assertThat(full.batteryKw()).isZero();
        assertThat(full.exportKw()).isEqualTo(8);
        var empty = plant.step(conditions(0), 10);
        assertThat(empty.batteryKw()).isEqualTo(-1);
        assertThat(empty.gridKw()).isEqualTo(1);
        assertThat(empty.flowOf("bat").orElseThrow().productionKw()).isEqualTo(1);
        for (var step : List.of(charging, full, empty)) EnergyBalanceValidator.validate(step);
        assertThat(plant.step(conditions(0), 1).importKw()).isEqualTo(2);
        assertThat(plant(null).step(conditions(1000), 1).exportKw()).isEqualTo(8);
    }

    @Test
    void zdarzeniaTylkoPrzyPrzejsciuIPowtarzalneUruchomienie() {
        var timeline = Timeline.of(LocalDate.of(2026, 11, 13), ZONE);
        var battery = new Battery("bat", 1, 3, 0, 1, 0, 1);
        var events = new ArrayList<String>();
        var listener = new SimulationListener() {
            public void onBatteryFull(Instant t) { events.add("full"); }
            public void onBatteryEmpty(Instant t) { events.add("empty"); }
            public void onFinished(SimulationResult r) { events.add("finished"); }
        };
        WeatherProvider weather = (t, l) -> t.steps().stream().map(time -> new Weather(time,
                time.isBefore(t.start().plusSeconds(12 * 3600)) ? 1000 : 0, 0, 25, 0)).toList();
        var simulation = new Simulation(plant(battery), new Location(0, 0, ZONE),
                OperatorSettings.defaults(), weather, t -> Collections.nCopies(t.size(), 1.0), List.of(listener));
        var first = simulation.run(timeline);
        double cycles = battery.equivalentFullCycles();
        assertThat(events).containsExactly("full", "empty", "finished");
        events.clear();
        assertThat(simulation.run(timeline)).isEqualTo(first);
        assertThat(battery.equivalentFullCycles()).isEqualTo(cycles);
        assertThat(events).containsExactly("full", "empty", "finished");
    }
}
