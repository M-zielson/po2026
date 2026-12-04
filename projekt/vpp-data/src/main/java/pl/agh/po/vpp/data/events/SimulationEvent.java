package pl.agh.po.vpp.data.events;

import java.time.Instant;

/**
 * Jedno zdarzenie z dziennika doby, np. „17:45 Magazyn rozładowany”.
 *
 * @param time        początek kwadransu, w którym zaszło zdarzenie (ten sam co {@code StepResult.time})
 * @param type        rodzaj zdarzenia
 * @param description opis po polsku, bez godziny – godzinę dopisuje panel albo plik CSV w czasie lokalnym
 */
public record SimulationEvent(Instant time, EventType type, String description) {

    public SimulationEvent {
        if (time == null || type == null || description == null || description.isBlank()) {
            throw new IllegalArgumentException("Zdarzenie wymaga czasu, rodzaju i opisu");
        }
    }

    /** Zdarzenie z domyślnym opisem z {@link EventType#label()}. */
    public static SimulationEvent of(Instant time, EventType type) {
        return new SimulationEvent(time, type, type.label());
    }
}
