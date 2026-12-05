package pl.agh.po.vpp.data.price;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import pl.agh.po.vpp.domain.PriceProvider;
import pl.agh.po.vpp.domain.Timeline;

import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.fail;

/**
 * Dni cen RCE zapisane w repo (projekt/data/price-cache) – te same co dni pogody, do pokazu bez internetu.
 * Provider pod cache'em zawsze zgłasza błąd, więc test przejdzie tylko wtedy, gdy dzień jest w pliku.
 */
class SavedPriceDaysTest {

    private static final Path CACHE_DIR = Path.of("..", "data", "price-cache");
    private static final ZoneId POLAND = ZoneId.of("Europe/Warsaw");

    private static final PriceProvider NO_INTERNET = timeline ->
            fail("Dzień " + timeline.date() + " nie jest zapisany w " + CACHE_DIR);

    @ParameterizedTest(name = "{0}: {1} kwadransów")
    @CsvSource({
            "2025-03-30, 92",
            "2025-06-21, 96",
            "2025-10-18, 96",
            "2025-10-26, 100",
            "2026-02-01, 96",
            "2026-10-27, 96"})
    void zapisanyDzienWczytujeSieBezInternetu(LocalDate date, int steps) {
        Timeline timeline = Timeline.of(date, POLAND);

        List<Double> prices = new CachingPriceProvider(NO_INTERNET, CACHE_DIR).pricesFor(timeline);

        assertThat(prices).hasSize(steps);
        // RCE w zł/kWh: ujemne bywają, ale nie poniżej −0,5 zł; powyżej 5 zł to zapewne błąd jednostki (PLN/MWh)
        assertThat(prices).allSatisfy(price -> assertThat(price).isBetween(-0.5, 5.0));
    }
}
