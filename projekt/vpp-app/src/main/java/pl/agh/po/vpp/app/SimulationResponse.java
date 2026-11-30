package pl.agh.po.vpp.app;

import pl.agh.po.vpp.data.metrics.DayMetrics;
import pl.agh.po.vpp.domain.SimulationResult;

/**
 * Wynik jednej doby razem z jej metrykami: odpowiedź {@code POST /api/simulate}.
 * Panel rysuje wykresy z {@code result.steps} i karty KPI z {@code metrics}.
 */
public record SimulationResponse(SimulationResult result, DayMetrics metrics) {

    public SimulationResponse {
        if (result == null || metrics == null) {
            throw new IllegalArgumentException("Odpowiedź wymaga wyniku i metryk");
        }
    }
}
