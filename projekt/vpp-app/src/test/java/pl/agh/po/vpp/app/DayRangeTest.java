package pl.agh.po.vpp.app;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import pl.agh.po.vpp.data.price.PseRcePriceProvider;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class DayRangeTest {

    private static final ZoneId WARSAW = ZoneId.of("Europe/Warsaw");
    private static final LocalDate DAY = LocalDate.of(2026, 12, 8);

    private static DayRange at(String instant) {
        return DayRange.available(Clock.fixed(Instant.parse(instant), ZoneOffset.UTC), WARSAW);
    }

    @ParameterizedTest(name = "{0} → ostatni dzień {1}")
    @CsvSource({
            "2026-12-08T12:00:00Z, 2026-12-08",
            "2026-12-08T22:59:59Z, 2026-12-08",
            // w Polsce jest już po północy, choć w UTC jeszcze poprzedni dzień
            "2026-12-08T23:00:00Z, 2026-12-09",
            "2026-07-01T22:00:00Z, 2026-07-02",
    })
    void konczySieDzisWStrefieOsiedla(String now, LocalDate last) {
        assertThat(at(now)).isEqualTo(new DayRange(PseRcePriceProvider.FIRST_DAY, last));
    }

    @Test
    void zlyZegarKomputeraZostawiaJedenDzien() {
        assertThat(at("2020-01-01T12:00:00Z"))
                .isEqualTo(new DayRange(PseRcePriceProvider.FIRST_DAY, PseRcePriceProvider.FIRST_DAY));
    }

    @Test
    void odrzucaBrakKoncaIOdwrotnaKolejnosc() {
        assertThatIllegalArgumentException().isThrownBy(() -> new DayRange(DAY, DAY.minusDays(1)));
        assertThatIllegalArgumentException().isThrownBy(() -> new DayRange(null, DAY));
        assertThatIllegalArgumentException().isThrownBy(() -> new DayRange(DAY, null));
    }
}
