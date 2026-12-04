package pl.agh.po.vpp.data.events;

import org.junit.jupiter.api.Test;
import pl.agh.po.vpp.domain.Conditions;
import pl.agh.po.vpp.domain.OperatorSettings;
import pl.agh.po.vpp.domain.SimulationResult;
import pl.agh.po.vpp.domain.StepResult;
import pl.agh.po.vpp.domain.Timeline;
import pl.agh.po.vpp.domain.Weather;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

class EventLogListenerTest {

    private static final Timeline DAY = Timeline.of(LocalDate.of(2026, 12, 4), ZoneId.of("Europe/Warsaw"));

    private final EventLogListener log = new EventLogListener();

    private static Instant at(int index) {
        return DAY.steps().get(index);
    }

    /** Krok z zadaną wymianą z siecią (+ pobór, − oddawanie); bilans: zużycie pokrywa sieć albo produkcja. */
    private static StepResult step(int index, double gridKw) {
        Instant time = at(index);
        var conditions = new Conditions(time, new Weather(time, 0, 0, 0, 0), 0.5);
        double production = Math.max(-gridKw, 0) + 10;
        return new StepResult(time, Timeline.DEFAULT_STEP, conditions, List.of(),
                production, production + gridKw, 0, gridKw, 0);
    }

    /** Puszcza przez dziennik kolejne kroki z podanymi mocami sieci i kończy dobę. */
    private void run(double... gridKw) {
        for (int i = 0; i < gridKw.length; i++) {
            log.onStep(step(i, gridKw[i]));
        }
        log.onFinished(new SimulationResult(DAY, OperatorSettings.defaults(), List.of()));
    }

    private List<EventType> types() {
        return log.events().stream().map(SimulationEvent::type).toList();
    }

    @Test
    void magazynPelnyIPustyZapisujeZCzasemKwadransu() {
        log.onBatteryFull(at(40));
        log.onBatteryEmpty(at(70));

        assertThat(log.events()).extracting(SimulationEvent::time, SimulationEvent::type, SimulationEvent::description)
                .containsExactly(
                        tuple(at(40), EventType.BATTERY_FULL, "Magazyn naładowany do pełna"),
                        tuple(at(70), EventType.BATTERY_EMPTY, "Magazyn rozładowany"));
    }

    @Test
    void zmianaKierunkuWymianyZSieciaToZdarzenie() {
        run(20, 15, -8, -12, 5);

        assertThat(log.events()).filteredOn(event -> event.type() != EventType.PEAK_IMPORT)
                .extracting(SimulationEvent::time, SimulationEvent::type).containsExactly(
                tuple(at(2), EventType.GRID_EXPORT_START),
                tuple(at(4), EventType.GRID_IMPORT_START));
    }

    @Test
    void pierwszyKrokNieJestPoczatkiemPoboru() {
        run(20, 25, 30);

        assertThat(types()).doesNotContain(EventType.GRID_IMPORT_START);
    }

    @Test
    void wahaniaPonizejProguNieZmieniajaKierunku() {
        // pobór → prawie zero (w obie strony) → znów pobór: bez żadnej zmiany kierunku
        run(20, 0.5, -0.9, 0.2, 18);

        assertThat(types()).doesNotContain(EventType.GRID_IMPORT_START, EventType.GRID_EXPORT_START);
    }

    @Test
    void dobaZaczetaBezWymianyNotujePierwszyKierunek() {
        run(0, 0, -6);

        assertThat(log.events()).extracting(SimulationEvent::time, SimulationEvent::type)
                .containsExactly(tuple(at(2), EventType.GRID_EXPORT_START));
    }

    @Test
    void szczytPoboruZMocaWOpisie() {
        run(12, 42.25, 30);

        SimulationEvent peak = log.events().stream()
                .filter(event -> event.type() == EventType.PEAK_IMPORT).findFirst().orElseThrow();
        assertThat(peak.time()).isEqualTo(at(1));
        assertThat(peak.description()).isEqualTo("Szczyt poboru z sieci: 42,3 kW");
    }

    @Test
    void bezPoboruNieMaSzczytu() {
        run(-5, -10, 0.5);

        assertThat(types()).doesNotContain(EventType.PEAK_IMPORT);
    }

    @Test
    void kolejneKwadranseZLimitemEksportuToJednoZdarzenie() {
        run(-5, -5, -5, -5, -5, -5);
        log.onExportLimitReached(at(1));
        log.onExportLimitReached(at(2));
        log.onExportLimitReached(at(3));
        log.onExportLimitReached(at(5)); // przerwa w kroku 4 – nowe zdarzenie

        assertThat(log.events()).filteredOn(event -> event.type() == EventType.EXPORT_LIMIT)
                .extracting(SimulationEvent::time).containsExactly(at(1), at(5));
    }

    @Test
    void zdarzeniaPosortowaneWedlugCzasu() {
        log.onBatteryEmpty(at(80));
        run(30, 50, -10);
        log.onBatteryFull(at(2));

        assertThat(log.events()).extracting(SimulationEvent::time).isSorted();
        assertThat(types()).containsExactly(
                EventType.PEAK_IMPORT, EventType.GRID_EXPORT_START, EventType.BATTERY_FULL, EventType.BATTERY_EMPTY);
    }

    @Test
    void pustaDobaToPustyDziennik() {
        run();

        assertThat(log.events()).isEmpty();
    }
}
