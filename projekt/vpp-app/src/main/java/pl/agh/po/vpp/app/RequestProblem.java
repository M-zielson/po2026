package pl.agh.po.vpp.app;

/**
 * Jeden problem z zapytaniem o symulację, np. awaria nieistniejącego elementu.
 *
 * @param field   ścieżka pola w JSON zapytania, np. {@code outages[0].assetId}; pusta = całe zapytanie
 * @param message opis po polsku, co jest nie tak i jak to poprawić
 */
public record RequestProblem(String field, String message) {

    public RequestProblem {
        if (field == null) {
            field = "";
        }
        if (message == null || message.isBlank()) {
            throw new IllegalArgumentException("Problem z zapytaniem wymaga opisu");
        }
    }

    /** Pole i opis w jednej linii, np. „outages[0].assetId: Nie ma elementu…”. */
    public String describe() {
        return field.isEmpty() ? message : field + ": " + message;
    }
}
