package pl.agh.po.vpp.app;

import pl.agh.po.vpp.domain.AssetOutage;
import pl.agh.po.vpp.domain.BatteryMode;
import pl.agh.po.vpp.domain.OperatorSettings;
import pl.agh.po.vpp.domain.StrategyType;

import java.time.LocalDate;
import java.util.List;

/**
 * Zlecenie policzenia jednej doby: treść {@code POST /api/simulate} albo opcje trybu konsolowego.
 * Wszystko poza datą jest opcjonalne – brakujące pola dostają wartości domyślne.
 *
 * @param date          dzień symulacji (wymagany)
 * @param weather       źródło pogody; domyślnie {@link WeatherSource#OPENMETEO}
 * @param seed          ziarno danych syntetycznych; domyślnie {@value CliOptions#DEFAULT_SEED}
 * @param strategy      strategia sterowania; domyślnie regułowa
 * @param batteryMode   ręczny tryb magazynu; domyślnie automat
 * @param outages       awarie elementów; domyślnie brak
 * @param exportLimitKw limit eksportu [kW]; null = brak limitu
 */
public record SimulationRequest(
        LocalDate date,
        WeatherSource weather,
        Long seed,
        StrategyType strategy,
        BatteryMode batteryMode,
        List<AssetOutage> outages,
        Double exportLimitKw) {

    public SimulationRequest {
        if (date == null) {
            throw new IllegalArgumentException("Brak daty symulacji (pole \"date\", format RRRR-MM-DD)");
        }
        if (weather == null) {
            weather = CliOptions.DEFAULT_WEATHER;
        }
        if (seed == null) {
            seed = CliOptions.DEFAULT_SEED;
        }
        outages = outages == null ? List.of() : List.copyOf(outages);
    }

    /** Zlecenie z domyślnymi ustawieniami operatora – tak liczy tryb konsolowy. */
    public static SimulationRequest of(LocalDate date, WeatherSource weather, long seed) {
        return new SimulationRequest(date, weather, seed, null, null, List.of(), null);
    }

    /** Ustawienia operatora dla silnika (sprawdza je też konstruktor {@link OperatorSettings}). */
    public OperatorSettings operatorSettings() {
        return new OperatorSettings(strategy, batteryMode, outages, exportLimitKw, seed);
    }
}
