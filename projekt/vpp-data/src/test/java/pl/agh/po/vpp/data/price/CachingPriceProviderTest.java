package pl.agh.po.vpp.data.price;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import pl.agh.po.vpp.domain.PriceProvider;
import pl.agh.po.vpp.domain.Timeline;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CachingPriceProviderTest {

    private static final Timeline DAY = Timeline.of(LocalDate.of(2025, 6, 21), ZoneId.of("Europe/Warsaw"));
    /** Ceny 0,001 · (krok + 1), ujemna w kroku 52 – jak w południe 21.06.2025. */
    private static final List<Double> PRICES = IntStream.range(0, 96)
            .mapToObj(i -> i == 52 ? -0.08746 : 0.001 * (i + 1)).toList();

    private final AtomicInteger calls = new AtomicInteger();
    private final PriceProvider counting = timeline -> {
        calls.incrementAndGet();
        return PRICES;
    };

    @Test
    void drugiRazZPlikuBezWolaniaProvidera(@TempDir Path dir) {
        var cache = new CachingPriceProvider(counting, dir);

        assertThat(cache.pricesFor(DAY)).isEqualTo(PRICES);
        assertThat(new CachingPriceProvider(timeline -> {
            throw new PricesUnavailableException("brak internetu");
        }, dir).pricesFor(DAY)).isEqualTo(PRICES);
        assertThat(calls).hasValue(1);
    }

    @Test
    void plikMaFormatCsvPriceProvider(@TempDir Path dir) throws IOException {
        new CachingPriceProvider(counting, dir).pricesFor(DAY);

        Path file = dir.resolve("2025-06-21.csv");
        List<String> lines = Files.readAllLines(file, StandardCharsets.UTF_8);
        assertThat(lines).hasSize(1 + 96);
        assertThat(lines.getFirst()).isEqualTo("time,pricePlnPerKwh");
        assertThat(lines.get(1)).isEqualTo("2025-06-20T22:00:00Z,0.001");
        assertThat(lines.get(1 + 95)).isEqualTo("2025-06-21T21:45:00Z,0.096");
        assertThat(lines.get(1 + 52)).isEqualTo("2025-06-21T11:00:00Z,-0.08746");
        assertThat(new CsvPriceProvider(file).pricesFor(DAY)).isEqualTo(PRICES);
    }

    @Test
    void brakCenNieZapisujePliku(@TempDir Path dir) {
        var cache = new CachingPriceProvider(timeline -> {
            throw new PricesUnavailableException("Brak notowań RCE");
        }, dir);

        assertThatThrownBy(() -> cache.pricesFor(DAY)).isInstanceOf(PricesUnavailableException.class);
        assertThat(dir).isEmptyDirectory();
    }

    @Test
    void uszkodzonyPlikToPonownePobranie(@TempDir Path dir) throws IOException {
        Files.writeString(dir.resolve("2025-06-21.csv"), "zepsuty plik\n");

        assertThat(new CachingPriceProvider(counting, dir).pricesFor(DAY)).isEqualTo(PRICES);
        assertThat(calls).hasValue(1);
        assertThat(Files.readAllLines(dir.resolve("2025-06-21.csv")).getFirst()).isEqualTo("time,pricePlnPerKwh");
    }

    @Test
    void bladZapisuNiePrzerywaSymulacji(@TempDir Path dir) throws IOException {
        Path notADirectory = dir.resolve("plik");
        Files.writeString(notADirectory, "x");

        assertThat(new CachingPriceProvider(counting, notADirectory).pricesFor(DAY)).isEqualTo(PRICES);
    }
}
