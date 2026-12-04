package pl.agh.po.vpp.data.events;

/**
 * Rodzaje zdarzeń w dzienniku doby. Etykieta to domyślny opis zdarzenia w panelu i w pliku CSV.
 */
public enum EventType {
    /** Magazyn właśnie się zapełnił (powiadomienie silnika). */
    BATTERY_FULL("Magazyn naładowany do pełna"),
    /** Magazyn właśnie się rozładował (powiadomienie silnika). */
    BATTERY_EMPTY("Magazyn rozładowany"),
    /** Eksport obcięty do limitu operatora (powiadomienie silnika); kilka kwadransów z rzędu to jedno zdarzenie. */
    EXPORT_LIMIT("Eksport obcięty do limitu"),
    /** Osiedle przestało oddawać prąd i zaczęło go pobierać z sieci. */
    GRID_IMPORT_START("Początek poboru z sieci"),
    /** Osiedle przestało pobierać prąd i zaczęło go oddawać do sieci. */
    GRID_EXPORT_START("Początek oddawania do sieci"),
    /** Kwadrans z największym poborem z sieci w dobie. */
    PEAK_IMPORT("Szczyt poboru z sieci");

    private final String label;

    EventType(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }
}
