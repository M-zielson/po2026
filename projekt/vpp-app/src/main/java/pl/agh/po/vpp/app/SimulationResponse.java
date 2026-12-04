package pl.agh.po.vpp.app;

import pl.agh.po.vpp.data.events.SimulationEvent;
import pl.agh.po.vpp.data.metrics.DayMetrics;
import pl.agh.po.vpp.domain.SimulationResult;

import java.util.List;

/**
 * Wynik jednej doby razem z jej metrykami i dziennikiem zdarzeń: odpowiedź {@code POST /api/simulate}.
 * Panel rysuje wykresy z {@code result.steps}, karty KPI z {@code metrics} i listę zdarzeń z {@code events}.
 */
public record SimulationResponse(SimulationResult result, DayMetrics metrics, List<SimulationEvent> events) {

    public SimulationResponse {
        if (result == null || metrics == null) {
            throw new IllegalArgumentException("Odpowiedź wymaga wyniku i metryk");
        }
        events = events == null ? List.of() : List.copyOf(events);
    }
}
