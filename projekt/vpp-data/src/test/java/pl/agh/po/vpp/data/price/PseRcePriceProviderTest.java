package pl.agh.po.vpp.data.price;

import org.junit.jupiter.api.Test;
import pl.agh.po.vpp.data.weather.HttpFetcher;
import pl.agh.po.vpp.domain.Timeline;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

/**
 * Testy na prawdziwych odpowiedziach PSE zapisanych w src/test/resources/pse – bez internetu.
 */
class PseRcePriceProviderTest {

    private static final ZoneId WARSAW = ZoneId.of("Europe/Warsaw");
    private static final Clock TODAY = Clock.fixed(Instant.parse("2026-12-05T12:00:00Z"), ZoneOffset.UTC);
    private static final double EPS = 1e-12;

    private final List<URI> requested = new ArrayList<>();

    private static String fixture(String name) {
        try (InputStream in = PseRcePriceProviderTest.class.getResourceAsStream("/pse/" + name)) {
            if (in == null) {
                throw new IllegalStateException("Brak pliku testowego " + name);
            }
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private PseRcePriceProvider returning(int status, String body) {
        return new PseRcePriceProvider(uri -> {
            requested.add(uri);
            return new HttpFetcher.HttpResult(status, body);
        }, TODAY);
    }

    private static Timeline day(String date) {
        return Timeline.of(LocalDate.parse(date), WARSAW);
    }

    @Test
    void dobaLetniaToKwadranseWPlnZaKwh() {
        List<Double> prices = returning(200, fixture("rce-2025-06-21.json")).pricesFor(day("2025-06-21"));

        assertThat(prices).hasSize(96);
        // pierwszy kwadrans 00:00–00:15: 531,07 zł/MWh
        assertThat(prices.getFirst()).isCloseTo(0.53107, within(EPS));
        // 13:00–13:15 czasu polskiego: cena ujemna −87,46 zł/MWh (dużo słońca w całym kraju)
        assertThat(prices.get(52)).isCloseTo(-0.08746, within(EPS));
    }

    @Test
    void zapytanieODobeHandlowa() {
        returning(200, fixture("rce-2025-06-21.json")).pricesFor(day("2025-06-21"));

        assertThat(requested).singleElement().hasToString(
                "https://api.raporty.pse.pl/api/rce-pln?$filter=business_date%20eq%20%272025-06-21%27");
    }

    @Test
    void jesiennaZmianaCzasuToSetKwadransow() {
        Timeline timeline = day("2025-10-26");

        List<Double> prices = returning(200, fixture("rce-2025-10-26.json")).pricesFor(timeline);

        assertThat(prices).hasSize(100);
        // powtórzona godzina: 02:00–02:15 latem (00:00 UTC) i 02:00–02:15 zimą (01:00 UTC) to różne kwadranse
        assertThat(prices.get(timeline.steps().indexOf(Instant.parse("2025-10-26T00:00:00Z")))).isCloseTo(0.06387, within(EPS));
        assertThat(prices.get(timeline.steps().indexOf(Instant.parse("2025-10-26T01:00:00Z")))).isCloseTo(0.04446, within(EPS));
    }

    @Test
    void wiosennaZmianaCzasuTo92Kwadranse() {
        assertThat(returning(200, fixture("rce-2025-03-30.json")).pricesFor(day("2025-03-30"))).hasSize(92);
    }

    @Test
    void dzienSprzedKwadransowegoRceBezLaczeniaSie() {
        assertThatThrownBy(() -> returning(200, "{}").pricesFor(day("2024-06-13")))
                .isInstanceOf(PricesUnavailableException.class).hasMessageContaining("2024-06-14");
        assertThat(requested).isEmpty();
    }

    @Test
    void pojutrzeJeszczeNieOpublikowaneBezLaczeniaSie() {
        assertThatThrownBy(() -> returning(200, "{}").pricesFor(day("2026-12-07")))
                .isInstanceOf(PricesUnavailableException.class).hasMessageContaining("14:00");
        assertThat(requested).isEmpty();
    }

    @Test
    void pustaOdpowiedzToBrakNotowan() {
        assertThatThrownBy(() -> returning(200, "{\"value\":[]}").pricesFor(day("2026-12-06")))
                .isInstanceOf(PricesUnavailableException.class).hasMessageContaining("Brak notowań RCE dla 2026-12-06");
    }

    @Test
    void niepelnaDobaToBlad() {
        String oneQuarter = """
                {"value":[{"dtime_utc":"2025-06-20 22:15:00","rce_pln":531.07,"business_date":"2025-06-21"}]}""";

        assertThatThrownBy(() -> returning(200, oneQuarter).pricesFor(day("2025-06-21")))
                .isInstanceOf(PricesUnavailableException.class).hasMessageContaining("niepełne");
    }

    @Test
    void bladHttpToBrakCen() {
        assertThatThrownBy(() -> returning(503, "Service Unavailable").pricesFor(day("2025-06-21")))
                .isInstanceOf(PricesUnavailableException.class).hasMessageContaining("503");
    }

    @Test
    void zepsutaOdpowiedzToBrakCen() {
        assertThatThrownBy(() -> returning(200, "<html>").pricesFor(day("2025-06-21")))
                .isInstanceOf(PricesUnavailableException.class).hasMessageContaining("Niepoprawna odpowiedź PSE");
        assertThatThrownBy(() -> returning(200, "{\"value\":[{\"dtime_utc\":\"x\",\"rce_pln\":1}]}").pricesFor(day("2025-06-21")))
                .isInstanceOf(PricesUnavailableException.class).hasMessageContaining("Niepoprawna odpowiedź PSE");
    }

    @Test
    void brakInternetuToBrakCen() {
        var offline = new PseRcePriceProvider(uri -> {
            throw new IOException("Connection refused");
        }, TODAY);

        assertThatThrownBy(() -> offline.pricesFor(day("2025-06-21")))
                .isInstanceOf(PricesUnavailableException.class).hasMessageContaining("Brak połączenia z PSE");
    }

    @Test
    void kolejnaStronaOdpowiedzi() {
        String all = fixture("rce-2025-06-21.json");
        int split = all.indexOf("},{", all.length() / 2) + 1;
        String first = all.substring(0, split) + "],\"nextLink\":\"https://api.raporty.pse.pl/api/rce-pln?strona=2\"}";
        String second = "{\"value\":[" + all.substring(split + 1);
        var pages = new PseRcePriceProvider(uri -> {
            requested.add(uri);
            return new HttpFetcher.HttpResult(200, uri.getQuery().contains("strona=2") ? second : first);
        }, TODAY);

        assertThat(pages.pricesFor(day("2025-06-21"))).hasSize(96);
        assertThat(requested).hasSize(2);
    }

    @Test
    void krokInnyNizKwadransToBrakCen() {
        var hourly = new Timeline(LocalDate.of(2025, 6, 21), Duration.ofHours(1), WARSAW);

        assertThatThrownBy(() -> returning(200, "{}").pricesFor(hourly))
                .isInstanceOf(PricesUnavailableException.class).hasMessageContaining("kwadransowe");
    }
}
