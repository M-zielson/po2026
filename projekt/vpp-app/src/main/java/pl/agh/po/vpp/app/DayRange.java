package pl.agh.po.vpp.app;

import pl.agh.po.vpp.data.price.PseRcePriceProvider;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;

/**
 * Dni do wyboru w kalendarzu strony, razem z oboma końcami: od pierwszych kwadransowych notowań RCE do dziś.
 * Dla każdego z nich jest prawdziwa pogoda i prawdziwe ceny. Późniejsze dni pomijamy, bo to dopiero prognoza,
 * a ceny na jutro PSE podaje około 14:00.
 *
 * <p>To podpowiedź dla strony, a nie walidacja: API i tryb konsolowy przyjmują też inne dni (np. dane syntetyczne).
 */
public record DayRange(LocalDate first, LocalDate last) {

    public DayRange {
        if (first == null || last == null || last.isBefore(first)) {
            throw new IllegalArgumentException("Niepoprawny zakres dni: " + first + " – " + last);
        }
    }

    /** @param zone strefa osiedla – „dziś” zaczyna się o północy czasu lokalnego */
    public static DayRange available(Clock clock, ZoneId zone) {
        LocalDate first = PseRcePriceProvider.FIRST_DAY;
        LocalDate today = LocalDate.ofInstant(clock.instant(), zone);
        // Źle ustawiony zegar komputera nie może zablokować całej strony.
        return new DayRange(first, today.isBefore(first) ? first : today);
    }
}
