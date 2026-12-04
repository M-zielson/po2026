package pl.agh.po.vpp.data.events;

import pl.agh.po.vpp.domain.SimulationListener;
import pl.agh.po.vpp.domain.SimulationResult;
import pl.agh.po.vpp.domain.StepResult;
import pl.agh.po.vpp.domain.Timeline;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

/**
 * Dziennik zdarzeń doby – słuchacz symulacji (wzorzec Observer).
 * <ul>
 *   <li>magazyn pełny / pusty i limit eksportu – wprost z powiadomień silnika,</li>
 *   <li>zmiana kierunku wymiany z siecią – z kolejnych kroków ({@link #onStep}),</li>
 *   <li>szczyt poboru z sieci – po końcu doby ({@link #onFinished}).</li>
 * </ul>
 * Jeden obiekt obsługuje jedną dobę: każda symulacja dostaje nowy dziennik.
 */
public class EventLogListener implements SimulationListener {

    /**
     * Wymiana z siecią mniejsza co do modułu niż ten próg to „bez wymiany”. Dzięki temu drobne wahania
     * wokół zera nie zapisują w dzienniku co kwadrans nowej zmiany kierunku.
     */
    public static final double GRID_THRESHOLD_KW = 1.0;

    private static final Locale POLISH = Locale.of("pl", "PL");

    private final List<SimulationEvent> events = new ArrayList<>();
    private boolean firstStep = true;
    /** Kierunek ostatniej wymiany powyżej progu: +1 pobór, −1 oddawanie, 0 jeszcze nie było. */
    private int gridDirection;
    private StepResult peakImport;
    private Duration stepLength = Timeline.DEFAULT_STEP;
    private Instant lastExportLimit;

    @Override
    public void onStep(StepResult step) {
        stepLength = step.step();
        int direction = step.gridKw() > GRID_THRESHOLD_KW ? 1 : step.gridKw() < -GRID_THRESHOLD_KW ? -1 : 0;
        // Pierwszy krok tylko ustala stan początkowy: pobór o północy nie jest „początkiem” poboru.
        if (!firstStep && direction != 0 && direction != gridDirection) {
            events.add(SimulationEvent.of(step.time(),
                    direction > 0 ? EventType.GRID_IMPORT_START : EventType.GRID_EXPORT_START));
        }
        if (direction != 0) {
            gridDirection = direction;
        }
        firstStep = false;
        if (peakImport == null || step.importKw() > peakImport.importKw()) {
            peakImport = step;
        }
    }

    @Override
    public void onBatteryFull(Instant time) {
        events.add(SimulationEvent.of(time, EventType.BATTERY_FULL));
    }

    @Override
    public void onBatteryEmpty(Instant time) {
        events.add(SimulationEvent.of(time, EventType.BATTERY_EMPTY));
    }

    @Override
    public void onExportLimitReached(Instant time) {
        // Kolejne kwadranse z obciętym eksportem to jedno zdarzenie – zapisujemy tylko początek.
        boolean continues = lastExportLimit != null
                && (time.equals(lastExportLimit) || time.equals(lastExportLimit.plus(stepLength)));
        if (!continues) {
            events.add(SimulationEvent.of(time, EventType.EXPORT_LIMIT));
        }
        lastExportLimit = time;
    }

    @Override
    public void onFinished(SimulationResult result) {
        if (peakImport != null && peakImport.importKw() > GRID_THRESHOLD_KW) {
            events.add(new SimulationEvent(peakImport.time(), EventType.PEAK_IMPORT,
                    String.format(POLISH, "%s: %.1f kW", EventType.PEAK_IMPORT.label(), peakImport.importKw())));
        }
    }

    /** Zdarzenia w kolejności czasu; przy równym czasie – w kolejności zgłoszenia. */
    public List<SimulationEvent> events() {
        return events.stream().sorted(Comparator.comparing(SimulationEvent::time)).toList();
    }
}
