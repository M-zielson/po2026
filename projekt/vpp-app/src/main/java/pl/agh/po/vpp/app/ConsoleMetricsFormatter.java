package pl.agh.po.vpp.app;

import pl.agh.po.vpp.data.events.SimulationEvent;
import pl.agh.po.vpp.data.metrics.DayMetrics;
import pl.agh.po.vpp.data.metrics.StrategyComparison;
import pl.agh.po.vpp.domain.StrategyType;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

/**
 * Podsumowanie metryk doby do wypisania w konsoli. Liczy je {@code MetricsCalculator} z vpp-data;
 * ta klasa odpowiada tylko za wygląd tekstu (kropka dziesiętna, „—” dla brakującego wskaźnika).
 * Wypisuje też dziennik zdarzeń doby z godzinami w czasie lokalnym osiedla i porównanie strategii.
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

    /**
     * Porównanie strategii jako tabela: regułowa, cenowa i różnica (cenowa − regułowa), a pod nią
     * tańsza strategia po korekcie o energię, która została w magazynie.
     */
    public static String formatComparison(ComparisonResponse response) {
        DayMetrics rule = response.ruleBased().metrics();
        DayMetrics price = response.priceBased().metrics();
        StrategyComparison c = response.comparison();
        var rows = new StringBuilder(String.format(Locale.ROOT, "%-26s %10s %10s %10s",
                "", "regułowa", "cenowa", "różnica"));
        row(rows, "Koszt dnia [PLN]", rule.netCostPln(), price.netCostPln(), c.netCostDifferencePln(), "%.2f");
        row(rows, "Koszt z korektą [PLN]", c.ruleAdjustedCostPln(), c.priceAdjustedCostPln(),
                c.adjustedCostDifferencePln(), "%.2f");
        row(rows, "Import [kWh]", rule.importKwh(), price.importKwh(), c.importDifferenceKwh(), "%.1f");
        row(rows, "Eksport [kWh]", rule.exportKwh(), price.exportKwh(), c.exportDifferenceKwh(), "%.1f");
        rows.append(System.lineSeparator()).append(String.format(Locale.ROOT, "%-26s %10s %10s %10s",
                "Samowystarczalność", percent(rule.selfSufficiency()), percent(price.selfSufficiency()),
                c.selfSufficiencyDifference() == null ? "—"
                        : String.format(Locale.ROOT, "%+.1f pp", 100 * c.selfSufficiencyDifference())));
        row(rows, "Szczyt importu [kW]", rule.peakImportKw(), price.peakImportKw(), c.peakImportDifferenceKw(), "%.1f");
        row(rows, "Magazyn na koniec [kWh]", c.ruleFinalSocKwh(), c.priceFinalSocKwh(), c.finalSocDifferenceKwh(), "%.1f");
        rows.append(System.lineSeparator()).append(String.format(Locale.ROOT,
                "Korekta: energia w magazynie na koniec doby po średniej cenie %.3f PLN/kWh", c.averagePricePlnPerKwh()));
        rows.append(System.lineSeparator()).append(c.cheaper() == null
                ? "Po korekcie o magazyn: remis"
                : String.format(Locale.ROOT, "Po korekcie o magazyn taniej wychodzi strategia %s (o %.2f PLN)",
                        c.cheaper() == StrategyType.PRICE_BASED ? "cenowa" : "regułowa",
                        Math.abs(c.adjustedCostDifferencePln())));
        return rows.toString();
    }

    private static void row(StringBuilder rows, String label, double rule, double price, double difference, String format) {
        rows.append(System.lineSeparator()).append(String.format(Locale.ROOT, "%-26s %10s %10s %10s", label,
                String.format(Locale.ROOT, format, rule), String.format(Locale.ROOT, format, price),
                String.format(Locale.ROOT, format.replace("%", "%+"), difference)));
    }
}
