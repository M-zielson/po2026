package pl.agh.po.vpp.app;

import pl.agh.po.vpp.data.events.SimulationEvent;
import pl.agh.po.vpp.data.metrics.DayMetrics;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

/**
 * Podsumowanie metryk doby do wypisania w konsoli. Liczy je {@code MetricsCalculator} z vpp-data;
 * ta klasa odpowiada tylko za wygląd tekstu (kropka dziesiętna, „—” dla brakującego wskaźnika).
 * Wypisuje też dziennik zdarzeń doby z godzinami w czasie lokalnym osiedla.
 */
public final class ConsoleMetricsFormatter {

    private static final DateTimeFormatter CLOCK = DateTimeFormatter.ofPattern("HH:mm");

    private ConsoleMetricsFormatter() {
    }

    public static String format(DayMetrics m) {
        return String.format(Locale.ROOT,
                "Produkcja: %9.1f kWh   Zużycie: %9.1f kWh%n"
                        + "Import:    %9.1f kWh   Eksport: %9.1f kWh%n"
                        + "Samowystarczalność: %s   Autokonsumpcja: %s%n"
                        + "Koszt dnia: %.2f PLN (import %.2f − eksport %.2f)",
                m.productionKwh(), m.consumptionKwh(), m.importKwh(), m.exportKwh(),
                percent(m.selfSufficiency()), percent(m.selfConsumption()),
                m.netCostPln(), m.importCostPln(), m.exportRevenuePln());
    }

    private static String percent(Double fraction) {
        return fraction == null ? "—" : String.format(Locale.ROOT, "%.1f%%", 100 * fraction);
    }

    /** Dziennik doby: nagłówek i jedna linia na zdarzenie, np. {@code   17:45  Magazyn rozładowany}. */
    public static String formatEvents(List<SimulationEvent> events, ZoneId zone) {
        if (events.isEmpty()) {
            return "Dziennik doby: brak zdarzeń";
        }
        var text = new StringBuilder("Dziennik doby:");
        for (SimulationEvent event : events) {
            text.append(System.lineSeparator()).append("  ")
                    .append(CLOCK.format(event.time().atZone(zone))).append("  ").append(event.description());
        }
        return text.toString();
    }
}
