package pl.agh.po.vpp.data.price;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import pl.agh.po.vpp.domain.PriceProvider;
import pl.agh.po.vpp.domain.Timeline;

import java.io.IOException;
import java.io.Writer;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Ceny z pamięcią w plikach (wzorzec Decorator): sam jest {@link PriceProvider} i opakowuje inny,
 * np. {@link PseRcePriceProvider} – tak jak {@code CachingWeatherProvider} dla pogody.
 * <ul>
 *   <li>doba zapisana w katalogu cache – odczyt z pliku, bez wołania opakowanego providera
 *       (działa bez internetu),</li>
 *   <li>brak pliku – ceny z opakowanego providera i zapis do pliku.</li>
 * </ul>
 * Plik {@code <cacheDir>/<data>.csv} ma format {@link CsvPriceProvider} ({@code time,pricePlnPerKwh}, czas UTC),
 * więc da się go też podać wprost przez {@code --prices-csv}. Notowania RCE są ostateczne od publikacji,
 * dlatego zapisujemy każdą pełną dobę. Uszkodzony plik oznacza ponowne pobranie, błąd zapisu – tylko ostrzeżenie.
 */
public class CachingPriceProvider implements PriceProvider {

    private static final Logger log = LoggerFactory.getLogger(CachingPriceProvider.class);

    private final PriceProvider delegate;
    private final Path cacheDir;

    public CachingPriceProvider(PriceProvider delegate, Path cacheDir) {
        if (delegate == null || cacheDir == null) {
            throw new IllegalArgumentException("Wymagany provider i katalog cache");
        }
        this.delegate = delegate;
        this.cacheDir = cacheDir;
    }

    @Override
    public List<Double> pricesFor(Timeline timeline) {
        Path file = fileFor(timeline);
        Optional<List<Double>> cached = read(file, timeline);
        if (cached.isPresent()) {
            log.debug("Ceny {} z cache: {}", timeline.date(), file);
            return cached.get();
        }
        List<Double> fresh = delegate.pricesFor(timeline);
        if (fresh.size() == timeline.size()) {
            write(file, timeline.steps(), fresh);
        }
        return fresh;
    }

    /** Ścieżka pliku cache dla doby. */
    Path fileFor(Timeline timeline) {
        return cacheDir.resolve(timeline.date() + ".csv");
    }

    private Optional<List<Double>> read(Path file, Timeline timeline) {
        if (!Files.isRegularFile(file)) {
            return Optional.empty();
        }
        try {
            return Optional.of(new CsvPriceProvider(file).pricesFor(timeline));
        } catch (RuntimeException e) {
            log.warn("Nie da się odczytać cen z cache {} – pobieram ponownie: {}", file, e.getMessage());
            return Optional.empty();
        }
    }

    /** Zapis przez plik tymczasowy i przeniesienie, żeby nikt nie odczytał pliku zapisanego do połowy. */
    private void write(Path file, List<Instant> times, List<Double> prices) {
        Path temp = null;
        try {
            Files.createDirectories(file.getParent());
            temp = file.resolveSibling(file.getFileName() + "." + UUID.randomUUID() + ".tmp");
            try (Writer out = Files.newBufferedWriter(temp, StandardCharsets.UTF_8)) {
                out.write("time,pricePlnPerKwh\n");
                for (int i = 0; i < times.size(); i++) {
                    // najkrótszy zapis, który odczytuje się jako ta sama liczba, bez notacji 5.0E-4
                    out.write(times.get(i) + "," + BigDecimal.valueOf(prices.get(i)).toPlainString() + "\n");
                }
            }
            Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            log.info("Zapisano ceny {} do cache: {}", file.getFileName(), file);
        } catch (IOException e) {
            log.warn("Nie udało się zapisać cen do cache {}: {}", file, e.getMessage());
            if (temp != null) {
                try {
                    Files.deleteIfExists(temp);
                } catch (IOException ignored) {
                    log.debug("Nie usunięto pliku tymczasowego {}", temp);
                }
            }
        }
    }
}
