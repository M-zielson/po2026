package pl.agh.po.vpp.data.price;

import pl.agh.po.vpp.domain.PriceProvider;
import pl.agh.po.vpp.domain.Timeline;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.TreeMap;

/** Notowania w PLN/kWh z początku każdego kroku. Plik wczytywany raz przy starcie. */
public final class CsvPriceProvider implements PriceProvider {
    private final TreeMap<Instant, Double> prices = new TreeMap<>();

    public CsvPriceProvider(Path file) {
        try (var reader = Files.newBufferedReader(file)) {
            if (!"time,pricePlnPerKwh".equals(reader.readLine())) {
                throw new IllegalArgumentException("CSV cen wymaga nagłówka time,pricePlnPerKwh");
            }
            String line;
            int row = 1;
            while ((line = reader.readLine()) != null) {
                row++;
                String[] fields = line.split(",", -1);
                if (fields.length != 2) throw new IllegalArgumentException("Oczekiwano dwóch pól w wierszu " + row);
                try {
                    Instant time = Instant.parse(fields[0].strip());
                    double price = Double.parseDouble(fields[1].strip());
                    if (!Double.isFinite(price) || (!prices.isEmpty() && !time.isAfter(prices.lastKey()))) {
                        throw new IllegalArgumentException("Nieskończona cena lub błędna kolejność czasu w wierszu " + row);
                    }
                    prices.put(time, price);
                } catch (DateTimeParseException | NumberFormatException e) {
                    throw new IllegalArgumentException("Błędny czas lub cena w wierszu " + row, e);
                }
            }
            if (prices.isEmpty()) throw new IllegalArgumentException("Plik cen nie zawiera notowań");
        } catch (IOException e) {
            throw new UncheckedIOException("Nie można odczytać pliku cen: " + file, e);
        }
    }

    @Override
    public List<Double> pricesFor(Timeline timeline) {
        var day = prices.subMap(timeline.start(), true, timeline.end(), false);
        if (!new ArrayList<>(day.keySet()).equals(timeline.steps())) {
            throw new IllegalArgumentException("Notowania CSV nie pokrywają osi czasu dla " + timeline.date());
        }
        return List.copyOf(day.values());
    }
}
