package pl.agh.po.vpp.app;

import pl.agh.po.vpp.data.metrics.StrategyComparison;

/**
 * Ta sama doba policzona obiema strategiami: odpowiedź {@code POST /api/compare}.
 * Każda doba ma swoje wyniki, metryki i dziennik zdarzeń; {@code comparison} – różnice (cenowa − regułowa)
 * i koszt z korektą o energię, która została w magazynie.
 */
public record ComparisonResponse(SimulationResponse ruleBased, SimulationResponse priceBased,
                                 StrategyComparison comparison) {

    public ComparisonResponse {
        if (ruleBased == null || priceBased == null || comparison == null) {
            throw new IllegalArgumentException("Porównanie wymaga obu dób i różnic między nimi");
        }
    }
}
