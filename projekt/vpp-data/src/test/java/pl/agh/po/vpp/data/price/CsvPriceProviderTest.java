package pl.agh.po.vpp.data.price;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import pl.agh.po.vpp.domain.Timeline;
import java.io.IOException;
import java.nio.file.*;
import java.time.*;
import static org.assertj.core.api.Assertions.*;

class CsvPriceProviderTest {
    @TempDir Path dir;
    private static final String HEADER = "time,pricePlnPerKwh\n";

    private CsvPriceProvider read(String text) throws IOException {
        return new CsvPriceProvider(Files.writeString(dir.resolve("prices.csv"), text));
    }

    @ParameterizedTest
    @CsvSource({"2026-03-29,92", "2026-06-21,96", "2026-10-25,100"})
    void mapsEveryInstantOfLocalDay(LocalDate date, int count) throws IOException {
        var timeline = Timeline.of(date, ZoneId.of("Europe/Warsaw"));
        var csv = new StringBuilder(HEADER);
        csv.append(timeline.start().minusSeconds(900)).append(",1.5\n");
        var times = timeline.steps();
        for (int i = 0; i < times.size(); i++) csv.append(times.get(i)).append(',').append(i - 10).append('\n');
        csv.append(timeline.end()).append(",1.5\n");
        var prices = read(csv.toString()).pricesFor(timeline);
        assertThat(prices).hasSize(count);
        for (int i = 0; i < count; i++) assertThat(prices.get(i)).isEqualTo(i - 10.0);
    }

    @ParameterizedTest
    @ValueSource(strings = {"time,pricePlnPerMwh\n", HEADER + "wrong,0.2",
            HEADER + "2026-01-01T00:00:00Z,NaN", HEADER + "2026-01-01T00:00:00Z,2,5",
            HEADER + "2026-01-01T00:00:00Z,1\n2026-01-01T01:00:00+01:00,2"})
    void rejectsMalformedFile(String csv) {
        assertThatIllegalArgumentException().isThrownBy(() -> read(csv));
    }

    @Test
    void refusesIncompleteDay() throws IOException {
        var provider = read(HEADER + "2026-01-01T00:00:00Z,0.4");
        assertThatIllegalArgumentException().isThrownBy(() ->
                provider.pricesFor(Timeline.of(LocalDate.of(2026, 1, 1), ZoneOffset.UTC)));
    }
}
