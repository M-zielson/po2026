package pl.agh.po.vpp.app;

import org.junit.jupiter.api.Test;
import pl.agh.po.vpp.data.events.EventType;
import pl.agh.po.vpp.data.events.SimulationEvent;
import pl.agh.po.vpp.data.metrics.DayMetrics;

import java.time.Instant;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ConsoleMetricsFormatterTest {

    private static DayMetrics metrics(Double selfSufficiency, Double selfConsumption) {
        return new DayMetrics(1175.24, 2016.0, 1118.66, 277.95, 0, 0,
                selfSufficiency, selfConsumption, 689.1, 76.7, 612.4, 120, 48);
    }

    @Test
    void wypisujeEnergieWskaznikiIKosztZKropkaDziesietna() {
        String text = ConsoleMetricsFormatter.format(metrics(0.4451, 0.7635));

        assertThat(text).contains("1175.2 kWh", "2016.0 kWh", "1118.7 kWh", "278.0 kWh");
        assertThat(text).contains("Samowystarczalność: 44.5%", "Autokonsumpcja: 76.4%");
        assertThat(text).contains("Koszt dnia: 612.40 PLN (import 689.10 − eksport 76.70)");
    }

    @Test
    void brakujacyWskaznikToKreska() {
        String text = ConsoleMetricsFormatter.format(metrics(0.0, null));

        assertThat(text).contains("Samowystarczalność: 0.0%", "Autokonsumpcja: —");
    }

    @Test
    void dziennikZGodzinamiWCzasieLokalnym() {
        var events = List.of(
                SimulationEvent.of(Instant.parse("2026-11-13T09:30:00Z"), EventType.GRID_EXPORT_START),
                SimulationEvent.of(Instant.parse("2026-11-13T16:45:00Z"), EventType.BATTERY_EMPTY));

        String text = ConsoleMetricsFormatter.formatEvents(events, ZoneId.of("Europe/Warsaw"));

        assertThat(text.lines()).containsExactly(
                "Dziennik doby:", "  10:30  Początek oddawania do sieci", "  17:45  Magazyn rozładowany");
    }

    @Test
    void pustyDziennik() {
        assertThat(ConsoleMetricsFormatter.formatEvents(List.of(), ZoneId.of("Europe/Warsaw")))
                .isEqualTo("Dziennik doby: brak zdarzeń");
    }
}
