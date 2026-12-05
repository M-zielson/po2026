package pl.agh.po.vpp.data.price;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import pl.agh.po.vpp.data.weather.HttpFetcher;
import pl.agh.po.vpp.data.weather.JdkHttpFetcher;
import pl.agh.po.vpp.data.weather.TrustedRoots;
import pl.agh.po.vpp.domain.PriceProvider;
import pl.agh.po.vpp.domain.Timeline;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Prawdziwe ceny energii: Rynkowa Cena Energii (RCE) z publicznego API PSE, bez klucza.
 * RCE to cena hurtowa, po której prosumenci w net-billingu sprzedają nadwyżki.
 * <ul>
 *   <li>notowania co 15 minut, w PLN/MWh – zamieniamy na PLN/kWh (÷ 1000); bywają ujemne,</li>
 *   <li>kwadransowe RCE jest od {@link #FIRST_DAY}; doba D jest publikowana ok. 14:00 dnia D−1,</li>
 *   <li>{@code dtime_utc} to <b>koniec</b> kwadransu w UTC (czas lokalny {@code dtime} w dniu zmiany
 *       czasu ma postać „02a:15”, więc go nie używamy).</li>
 * </ul>
 * Każdy problem kończy się {@link PricesUnavailableException} z czytelnym komunikatem.
 */
public class PseRcePriceProvider implements PriceProvider {

    static final String URL = "https://api.raporty.pse.pl/api/rce-pln";
    /** Pierwszy dzień kwadransowych notowań RCE. */
    public static final LocalDate FIRST_DAY = LocalDate.of(2024, 6, 14);
    static final Duration QUARTER = Duration.ofMinutes(15);
    /** Strefa doby handlowej PSE. */
    private static final ZoneId POLAND = ZoneId.of("Europe/Warsaw");
    private static final DateTimeFormatter UTC_TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    /** Doba to najwyżej 100 kwadransów; więcej stron niż kilka oznacza błąd. */
    private static final int MAX_PAGES = 5;

    private final HttpFetcher fetcher;
    private final Clock clock;
    private final ObjectMapper mapper = new ObjectMapper();

    /** Certyfikat główny serwera PSE, którego brakuje w {@code cacerts} części dystrybucji JDK – patrz {@link TrustedRoots}. */
    static final String PSE_ROOT_CERTIFICATE = "/tls/certum-trusted-root-ca.pem";

    public PseRcePriceProvider() {
        this(httpFetcher(), Clock.systemUTC());
    }

    /** Klient HTTP dla PSE: ufa certyfikatom JDK i dodatkowo certyfikatowi głównemu serwera PSE. */
    public static HttpFetcher httpFetcher() {
        return new JdkHttpFetcher(JdkHttpFetcher.DEFAULT_TIMEOUT, TrustedRoots.withJdkRootsAnd(PSE_ROOT_CERTIFICATE));
    }

    /** @param clock zegar wyznaczający „jutro” – dalszych dni PSE jeszcze nie opublikowało */
    public PseRcePriceProvider(HttpFetcher fetcher, Clock clock) {
        if (fetcher == null || clock == null) {
            throw new IllegalArgumentException("Wymagany klient HTTP i zegar");
        }
        this.fetcher = fetcher;
        this.clock = clock;
    }

    @Override
    public List<Double> pricesFor(Timeline timeline) {
        LocalDate date = timeline.date();
        if (!timeline.step().equals(QUARTER)) {
            throw new PricesUnavailableException("Notowania RCE są kwadransowe, a krok symulacji to " + timeline.step());
        }
        if (date.isBefore(FIRST_DAY)) {
            throw new PricesUnavailableException("Brak notowań RCE dla " + date + " (kwadransowe RCE jest od " + FIRST_DAY + ")");
        }
        LocalDate tomorrow = LocalDate.ofInstant(clock.instant(), POLAND).plusDays(1);
        if (date.isAfter(tomorrow)) {
            throw new PricesUnavailableException("Brak notowań RCE dla " + date
                    + " (PSE publikuje ceny ok. 14:00 na następny dzień)");
        }

        Map<Instant, Double> byStart = new HashMap<>();
        URI next = requestUri(date);
        for (int page = 0; next != null; page++) {
            if (page == MAX_PAGES) {
                throw new PricesUnavailableException("Za dużo stron odpowiedzi PSE dla " + date);
            }
            next = readPage(fetch(next, date), date, byStart);
        }
        if (byStart.isEmpty()) {
            throw new PricesUnavailableException("Brak notowań RCE dla " + date
                    + " (PSE publikuje ceny ok. 14:00 na następny dzień)");
        }

        List<Double> prices = new ArrayList<>(timeline.size());
        for (Instant start : timeline.steps()) {
            Double price = byStart.get(start);
            if (price == null) {
                throw new PricesUnavailableException("Notowania RCE dla " + date + " są niepełne: brak kwadransu od "
                        + start + " (UTC)");
            }
            prices.add(price);
        }
        return List.copyOf(prices);
    }

    /** Zapytanie OData o jedną dobę handlową, np. {@code ?$filter=business_date eq '2025-06-21'}. */
    static URI requestUri(LocalDate date) {
        String filter = URLEncoder.encode("business_date eq '" + date + "'", StandardCharsets.UTF_8).replace("+", "%20");
        return URI.create(URL + "?$filter=" + filter);
    }

    private HttpFetcher.HttpResult fetch(URI uri, LocalDate date) {
        try {
            HttpFetcher.HttpResult response = fetcher.get(uri);
            if (!response.isOk()) {
                throw new PricesUnavailableException("PSE odpowiedziało kodem HTTP " + response.statusCode()
                        + " dla cen z " + date);
            }
            return response;
        } catch (IOException e) {
            throw new PricesUnavailableException("Brak połączenia z PSE (ceny RCE dla " + date + "): " + e.getMessage(), e);
        }
    }

    /** Dopisuje notowania ze strony odpowiedzi; zwraca adres następnej strony albo null. */
    private URI readPage(HttpFetcher.HttpResult response, LocalDate date, Map<Instant, Double> byStart) {
        try {
            JsonNode root = mapper.readTree(response.body());
            JsonNode values = root.path("value");
            if (!values.isArray()) {
                throw new PricesUnavailableException("Niepoprawna odpowiedź PSE dla " + date + ": brak listy \"value\"");
            }
            for (JsonNode row : values) {
                JsonNode price = row.path("rce_pln");
                if (!price.isNumber()) {
                    throw new PricesUnavailableException("Niepoprawna cena w odpowiedzi PSE dla " + date + ": " + row);
                }
                Instant end = LocalDateTime.parse(row.path("dtime_utc").asText(), UTC_TIME).toInstant(ZoneOffset.UTC);
                byStart.put(end.minus(QUARTER), price.asDouble() / 1000);
            }
            JsonNode nextLink = root.path("nextLink");
            return nextLink.isTextual() && !nextLink.asText().isBlank() ? URI.create(nextLink.asText()) : null;
        } catch (IOException | DateTimeParseException | IllegalArgumentException e) {
            throw new PricesUnavailableException("Niepoprawna odpowiedź PSE dla " + date + ": " + e.getMessage(), e);
        }
    }
}
