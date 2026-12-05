package pl.agh.po.vpp.app;

import pl.agh.po.vpp.data.events.SimulationEvent;
import pl.agh.po.vpp.data.metrics.DayMetrics;
import pl.agh.po.vpp.domain.SimulationResult;

import java.util.List;

/**
 * Wynik jednej doby razem z jej metrykami, dziennikiem zdarzeń i źródłem cen: odpowiedź {@code POST /api/simulate}.
 * Panel rysuje wykresy z {@code result.steps}, karty KPI z {@code metrics}, listę zdarzeń z {@code events},
 * a pod wykresem ceny podpis z {@code priceSource}.
 */
public record SimulationResponse(SimulationResult result, DayMetrics metrics, List<SimulationEvent> events,
                                 PriceInfo priceSource) {

    public SimulationResponse {
        if (result == null || metrics == null || priceSource == null) {
            throw new IllegalArgumentException("Odpowiedź wymaga wyniku, metryk i źródła cen");
        }
        events = events == null ? List.of() : List.copyOf(events);
    }
}
