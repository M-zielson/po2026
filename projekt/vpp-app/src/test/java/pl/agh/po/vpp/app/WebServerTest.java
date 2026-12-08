package pl.agh.po.vpp.app;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import pl.agh.po.vpp.data.EstateLoader;
import pl.agh.po.vpp.data.price.CachingPriceProvider;
import pl.agh.po.vpp.data.price.PseRcePriceProvider;
import pl.agh.po.vpp.data.weather.CachingWeatherProvider;
import pl.agh.po.vpp.domain.EstateConfig;
import pl.agh.po.vpp.domain.PriceProvider;
import pl.agh.po.vpp.domain.WeatherProvider;
import pl.agh.po.vpp.domain.WeatherUnavailableException;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

/**
 * Testy integracyjne API: prawdziwy serwer na losowym porcie i prawdziwe zapytania HTTP.
 * Prawdziwa pogoda i ceny RCE pochodzą z dni zapisanych w repo (nagrane odpowiedzi Open-Meteo i PSE) –
 * providery pod cache'em udają brak internetu, więc testy nie łączą się z siecią.
 */
class WebServerTest {

    private static final EstateConfig ESTATE = new EstateLoader().load(Path.of("..", "data", "estate.json"));
    private static final Path SAVED_WEATHER = Path.of("..", "data", "weather-cache");
    private static final WeatherProvider NO_INTERNET = (timeline, location) -> {
        throw new WeatherUnavailableException("Brak internetu (test)");
    };
    private static final Path SAVED_PRICES = Path.of("..", "data", "price-cache");
    private static final PriceProvider SAVED_RCE = new CachingPriceProvider(new PseRcePriceProvider(uri -> {
        throw new IOException("Brak internetu (test)");
    }, Clock.systemUTC()), SAVED_PRICES);

    private final HttpClient http = HttpClient.newHttpClient();
    private final ObjectMapper json = new ObjectMapper();
    private WebServer server;

    private WebServer start(DaySimulator simulator) {
        SimulationService service = new SimulationService(ESTATE, simulator,
                new CachingWeatherProvider(NO_INTERNET, SAVED_WEATHER), SAVED_RCE);
        server = new WebServer(service).start(0);
        return server;
    }

    private WebServer startWithEngine() {
        return start(new EngineDaySimulator());
    }

    @AfterEach
    void stopServer() {
        if (server != null) {
            server.stop();
        }
    }

    private HttpResponse<String> get(String path) throws IOException, InterruptedException {
        return http.send(HttpRequest.newBuilder(uri(path)).GET().build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> post(String path, String body) throws IOException, InterruptedException {
        return http.send(HttpRequest.newBuilder(uri(path))
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(body)).build(),
                HttpResponse.BodyHandlers.ofString());
    }

    private URI uri(String path) {
        return URI.create("http://localhost:" + server.port() + path);
    }

    private JsonNode body(HttpResponse<String> response) throws IOException {
        return json.readTree(response.body());
    }

    // ---------- strona (frontend z jara) ----------

    @Test
    void stronaGlownaToZbudowanyFrontend() throws Exception {
        startWithEngine();

        HttpResponse<String> response = get("/");

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("Content-Type")).hasValueSatisfying(
                type -> assertThat(type).startsWith("text/html"));
        assertThat(response.body()).contains("<div id=\"root\">", "Symulator VPP");
    }

    @Test
    void nieznanyAdresApiTo404JakoJson() throws Exception {
        startWithEngine();

        HttpResponse<String> response = get("/api/nie-ma-takiego");

        assertThat(response.statusCode()).isEqualTo(404);
        assertThat(body(response).get("error").asText()).contains("/api/nie-ma-takiego");
    }

    // ---------- GET /api/estate ----------

    @Test
    void osiedleJakoJson() throws Exception {
        startWithEngine();

        HttpResponse<String> response = get("/api/estate");

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("Content-Type")).hasValueSatisfying(
                type -> assertThat(type).startsWith("application/json"));
        JsonNode estate = body(response);
        assertThat(estate.get("name").asText()).isEqualTo("Osiedle Słoneczne");
        assertThat(estate.get("location").get("zone").asText()).isEqualTo("Europe/Warsaw");
        assertThat(estate.get("assets")).hasSize(16);
        assertThat(estate.get("assets").get(0).get("position").get("x").asDouble()).isEqualTo(-60);
    }

    // ---------- GET /api/days ----------

    @Test
    void dniDoWyboruOdPierwszychCenRceDoDzis() throws Exception {
        startWithEngine();
        LocalDate before = LocalDate.now(ESTATE.location().zone());

        HttpResponse<String> response = get("/api/days");

        LocalDate after = LocalDate.now(ESTATE.location().zone());
        assertThat(response.statusCode()).isEqualTo(200);
        JsonNode days = body(response);
        assertThat(days.get("first").asText()).isEqualTo("2024-06-14");
        // test może trafić na północ, stąd dwa odczyty zegara
        assertThat(LocalDate.parse(days.get("last").asText())).isBetween(before, after);
    }

    // ---------- POST /api/simulate ----------

    @Test
    void symulacjaDobyZPrawdziwaPogodaZCache() throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/simulate", """
                {"date": "2025-06-21", "weather": "openmeteo", "seed": 42}""");

        assertThat(response.statusCode()).isEqualTo(200);
        JsonNode result = body(response).get("result");
        assertThat(result.get("steps")).hasSize(96);
        assertThat(result.get("timeline").get("step").asText()).isEqualTo("PT15M");
        JsonNode first = result.get("steps").get(0);
        assertThat(first.get("time").asText()).isEqualTo("2025-06-20T22:00:00Z");
        assertThat(first.get("flows")).hasSize(16);
        assertThat(result.get("settings").get("strategy").asText()).isEqualTo("RULE_BASED");
    }

    @Test
    void bilansKazdegoKrokuObejmujeZasobyMakiety() throws Exception {
        startWithEngine();
        JsonNode assets = body(get("/api/estate")).required("assets");
        var ids = new ArrayList<String>();
        for (JsonNode asset : assets) {
            ids.add(asset.required("id").asText());
        }
        JsonNode response = body(post("/api/simulate", """
                {"date":"2025-06-21","weather":"openmeteo","seed":42}"""));
        JsonNode steps = response.required("result").required("steps");
        assertThat(steps).hasSize(96);
        for (JsonNode step : steps) {
            var flowIds = new ArrayList<String>();
            for (JsonNode flow : step.required("flows")) {
                flowIds.add(flow.required("assetId").asText());
            }
            assertThat(flowIds).as("zasoby w %s", step.get("time"))
                    .containsExactlyInAnyOrderElementsOf(ids);
            double supply = step.required("productionKw").asDouble() + step.required("gridKw").asDouble();
            double demand = step.required("consumptionKw").asDouble() + step.required("batteryKw").asDouble();
            assertThat(supply).as("bilans kW w %s", step.get("time")).isCloseTo(demand, within(1e-6));
        }
        assertThat(steps.get(0).required("batteryKw").asDouble()).as("rozładowanie o północy").isNegative();
        assertThat(steps).extracting(step -> step.required("batterySocKwh").asDouble())
                .as("zapisana doba osiąga obie granice magazynu 200 kWh").contains(0.0, 200.0);
    }

    @Test
    void metrykiWOdpowiedzi() throws Exception {
        startWithEngine();

        JsonNode response = body(post("/api/simulate", """
                {"date": "2025-06-21", "weather": "openmeteo"}"""));
        JsonNode metrics = response.get("metrics");
        double producedKwh = 0;
        double consumedKwh = 0;
        double importedKwh = 0;
        double exportedKwh = 0;
        double chargedKwh = 0;
        double dischargedKwh = 0;
        for (JsonNode step : response.get("result").get("steps")) {
            double hours = Duration.parse(step.get("step").asText()).toSeconds() / 3600.0;
            producedKwh += step.get("productionKw").asDouble() * hours;
            consumedKwh += step.required("consumptionKw").asDouble() * hours;
            double gridKwh = step.required("gridKw").asDouble() * hours;
            importedKwh += Math.max(0, gridKwh);
            exportedKwh += Math.max(0, -gridKwh);
            double batteryKwh = step.required("batteryKw").asDouble() * hours;
            chargedKwh += Math.max(0, batteryKwh);
            dischargedKwh += Math.max(0, -batteryKwh);
        }
        // Zapisana pogoda: turbina zwiększa produkcję ponad wcześniejsze 1460.4 kWh z PV.
        assertThat(producedKwh).isGreaterThan(1460.4);
        assertThat(metrics.get("productionKwh").asDouble()).isCloseTo(producedKwh, within(1e-6));
        assertThat(metrics.required("consumptionKwh").asDouble()).isCloseTo(consumedKwh, within(1e-6));
        assertThat(metrics.required("importKwh").asDouble()).isCloseTo(importedKwh, within(1e-6));
        assertThat(metrics.required("exportKwh").asDouble()).isCloseTo(exportedKwh, within(1e-6));
        assertThat(metrics.required("batteryChargeKwh").asDouble()).isCloseTo(chargedKwh, within(1e-6));
        assertThat(metrics.required("batteryDischargeKwh").asDouble()).isCloseTo(dischargedKwh, within(1e-6));
        assertThat(metrics.get("consumptionKwh").asDouble()).isCloseTo(1387.9, within(0.1));
        assertThat(metrics.get("selfSufficiency").asDouble()).isBetween(0.0, 1.0);
        assertThat(metrics.has("netCostPln")).isTrue();
    }

    @ParameterizedTest
    @CsvSource({"2026-03-29, 92", "2026-10-25, 100"})
    void dobaZmianyCzasuZPogodaSyntetyczna(String date, int count) throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/simulate", """
                {"date": "%s", "weather": "synthetic"}""".formatted(date));

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(body(response).get("result").get("steps")).hasSize(count);
    }

    @Test
    void odpowiedzWMniejNizDwieSekundy() throws Exception {
        startWithEngine();
        post("/api/simulate", "{\"date\": \"2025-06-21\"}"); // rozgrzanie JVM

        long start = System.nanoTime();
        HttpResponse<String> response = post("/api/simulate", "{\"date\": \"2025-10-18\", \"seed\": 7}");
        long millis = (System.nanoTime() - start) / 1_000_000;

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(millis).as("czas odpowiedzi [ms] – kryterium z planu projektu").isLessThan(2000);
    }

    @Test
    void porownanieStrategiiNaTejSamejDobie() throws Exception {
        startWithEngine();
        // ceny syntetyczne: o północy są tanie, więc strategia cenowa ładuje magazyn, a regułowa go rozładowuje
        String request = """
                {"date":"2025-06-21","weather":"openmeteo","prices":"synthetic","seed":42,"strategy":"%s"}""";
        JsonNode rule = body(post("/api/simulate", request.formatted("RULE_BASED")));
        JsonNode price = body(post("/api/simulate", request.formatted("PRICE_BASED")));
        JsonNode steps = price.required("result").required("steps");
        JsonNode baseline = rule.required("result").required("steps");
        assertThat(steps).hasSize(96);
        assertThat(baseline).hasSize(steps.size());
        double cost = 0;
        for (int i = 0; i < steps.size(); i++) {
            JsonNode step = steps.get(i);
            assertThat(step.required("conditions")).isEqualTo(baseline.get(i).required("conditions"));
            double hours = Duration.parse(step.required("step").asText()).toSeconds() / 3600.0;
            cost += step.required("gridKw").asDouble() * hours * step.required("conditions").required("pricePlnPerKwh").asDouble();
        }
        assertThat(steps.get(0).required("batteryKw").asDouble()).isPositive();
        assertThat(baseline.get(0).required("batteryKw").asDouble()).isNegative();
        assertThat(price.required("metrics").required("netCostPln").asDouble()).isCloseTo(cost, within(1e-6));
        assertThat(body(post("/api/simulate", request.formatted("PRICE_BASED")))).isEqualTo(price);
    }

    // ---------- źródło cen ----------

    @Test
    void cenyRceZCacheZPodpisemZrodla() throws Exception {
        startWithEngine();

        JsonNode response = body(post("/api/simulate", """
                {"date": "2025-06-21", "weather": "openmeteo"}"""));

        assertThat(response.required("priceSource").required("origin").asText()).isEqualTo("PSE_RCE");
        assertThat(response.required("priceSource").get("note").isNull()).isTrue();
        JsonNode steps = response.required("result").required("steps");
        assertThat(steps.get(0).required("conditions").required("pricePlnPerKwh").asDouble()).isEqualTo(0.53107);
        assertThat(steps.get(52).required("conditions").required("pricePlnPerKwh").asDouble()).isEqualTo(-0.08746);
    }

    @Test
    void brakNotowanRceToCenySyntetyczneZNotatka() throws Exception {
        startWithEngine();

        JsonNode response = body(post("/api/simulate", """
                {"date": "2099-01-01", "weather": "synthetic"}"""));

        assertThat(response.required("priceSource").required("origin").asText()).isEqualTo("SYNTHETIC");
        assertThat(response.required("priceSource").required("note").asText()).contains("Brak notowań RCE dla 2099-01-01");
    }

    @Test
    void porownanieZCenamiRceMaZrodloWObuDobach() throws Exception {
        startWithEngine();

        JsonNode response = body(post("/api/compare", """
                {"date": "2025-10-26", "weather": "openmeteo", "prices": "pse"}"""));

        assertThat(response.required("ruleBased").required("priceSource").required("origin").asText()).isEqualTo("PSE_RCE");
        assertThat(response.required("priceBased").required("priceSource"))
                .isEqualTo(response.required("ruleBased").required("priceSource"));
        assertThat(response.required("ruleBased").required("result").required("steps")).hasSize(100);
    }

    @Test
    void nieznaneZrodloCenTo400() throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/simulate", """
                {"date": "2025-06-21", "prices": "tge"}""");

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(body(response).get("error").asText()).contains("tge");
    }

    // ---------- błędy ----------

    @Test
    void brakDatyTo400() throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/simulate", "{\"weather\": \"synthetic\"}");

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(body(response).get("error").asText()).contains("Brak daty");
    }

    @Test
    void zepsutyJsonTo400() throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/simulate", "{\"date\": ");

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(body(response).get("error").asText()).startsWith("Niepoprawne zapytanie");
    }

    @Test
    void nieznaneZrodloPogodyTo400ZListaDozwolonych() throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/simulate", """
                {"date": "2025-06-21", "weather": "meteo"}""");

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(body(response).get("error").asText()).contains("openmeteo, synthetic");
    }

    @Test
    void nieznanePoleTo400() throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/simulate", """
                {"date": "2025-06-21", "dzien": "wtorek"}""");

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(body(response).get("error").asText()).contains("dzien");
    }

    @Test
    void ujemnyLimitEksportuTo400() throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/simulate", """
                {"date": "2025-06-21", "exportLimitKw": -5}""");

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(body(response).get("error").asText()).contains("Limit eksportu");
    }

    @ParameterizedTest
    @CsvSource({"AUTO", "CHARGE_NOW", "HOLD_FOR_EVENING"})
    void sterowanieSilnikiemPrzezApi(String mode) throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/simulate", """
                {"date": "2025-06-21", "weather": "synthetic", "batteryMode": "%s",
                 "exportLimitKw": 0,
                 "outages": [{"assetId": "block-1", "from": "00:00", "to": "00:00"}]}
                """.formatted(mode));

        assertThat(response.statusCode()).isEqualTo(200);
        var steps = body(response).required("result").required("steps");
        assertThat(steps).hasSize(96);
        for (var step : steps) {
            assertThat(step.required("gridKw").asDouble()).isGreaterThanOrEqualTo(-1e-9);
            for (var flow : step.required("flows")) {
                if (flow.required("assetId").asText().equals("block-1")) {
                    assertThat(flow.required("productionKw").asDouble()).isZero();
                    assertThat(flow.required("consumptionKw").asDouble()).isPositive();
                }
            }
        }
    }

    // ---------- walidacja ustawień i polskie komunikaty ----------

    /** Jedyny problem z odpowiedzi 400: [pole, opis]. */
    private List<String> onlyProblem(HttpResponse<String> response) throws IOException {
        assertThat(response.statusCode()).isEqualTo(400);
        JsonNode problems = body(response).required("problems");
        assertThat(problems).hasSize(1);
        return List.of(problems.get(0).required("field").asText(), problems.get(0).required("message").asText());
    }

    @Test
    void wszystkieBledneUstawieniaNarazZPolami() throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/compare", """
                {"date": "2025-06-21", "exportLimitKw": -5,
                 "outages": [{"assetId": "wiatrak-9", "from": "14:00", "to": "18:00"},
                             {"assetId": "grid", "from": "01:00", "to": "02:00"},
                             {"assetId": "wind-1", "from": "10:00", "to": "12:00"},
                             {"assetId": "wind-1", "from": "11:00", "to": "13:00"}]}""");

        assertThat(response.statusCode()).isEqualTo(400);
        JsonNode body = body(response);
        assertThat(body.required("error").asText()).isEqualTo("Niepoprawne ustawienia operatora (4 problemy)");
        List<String> fields = new ArrayList<>();
        body.required("problems").forEach(problem -> fields.add(problem.required("field").asText()));
        assertThat(fields).containsExactly("outages[0].assetId", "outages[1].assetId", "outages[3]", "exportLimitKw");
        assertThat(body.required("problems").get(0).required("message").asText()).contains("„wiatrak-9”", "wind-1");
    }

    @Test
    void walidacjaPrzedSilnikiemPokazujePrawdziwyPowod() throws Exception {
        startWithEngine();

        List<String> problem = onlyProblem(post("/api/simulate", """
                {"date": "2025-06-21", "outages": [{"assetId": "wiatrak-9", "from": "14:00", "to": "18:00"}]}"""));

        assertThat(problem.get(1)).contains("Nie ma elementu").doesNotContain("nie obsługuje");
    }

    @ParameterizedTest(name = "{0}")
    @CsvSource(delimiter = '|', textBlock = """
            {"date": "2025-06-21", "batteryMode": "TURBO"}                                       | batteryMode       | „TURBO” – dozwolone: AUTO, CHARGE_NOW, HOLD_FOR_EVENING
            {"date": "2025-06-21", "strategy": "cenowa"}                                         | strategy          | dozwolone: RULE_BASED, PRICE_BASED
            {"date": "21.06.2025"}                                                               | date              | „21.06.2025” – oczekiwano daty w formacie RRRR-MM-DD
            {"date": "2025-06-21", "outages": [{"assetId": "wind-1", "from": "25:00", "to": "14:00"}]} | outages[0].from | „25:00” – oczekiwano godziny w formacie GG:MM
            {"date": "2025-06-21", "exportLimitKw": "dużo"}                                      | exportLimitKw     | „dużo” – oczekiwano liczby
            {"date": "2025-06-21", "seed": 1.5}                                                  | seed              | oczekiwano liczby całkowitej
            {"date": "2025-06-21", "outages": {"assetId": "wind-1"}}                             | outages           | oczekiwano listy
            {"date": "2025-06-21", "sed": 7}                                                     | sed               | Nieznane pole „sed” – dozwolone: batteryMode, date
            {"date": "2025-06-21", "outages": [{"assetId": "wind-1", "from": "18:00", "to": "14:00"}]} | outages[0]      | Awaria 'wind-1': początek musi być przed końcem
            {"date": "2025-06-21", "prices": "tge"}                                              | prices            | Nieznane źródło cen: tge (dozwolone: pse, synthetic)
            """)
    void bladOdczytuJsonPoPolskuZeSciezkaPola(String json, String field, String message) throws Exception {
        startWithEngine();

        List<String> problem = onlyProblem(post("/api/simulate", json));

        assertThat(problem.get(0)).isEqualTo(field);
        assertThat(problem.get(1)).contains(message).doesNotContain("Cannot", "java.", "deserialize");
    }

    @Test
    void zepsutyJsonZMiejscemBledu() throws Exception {
        startWithEngine();

        List<String> problem = onlyProblem(post("/api/simulate", "{\"date\": "));

        assertThat(problem.get(1)).startsWith("Treść zapytania nie jest poprawnym JSON-em (wiersz 1");
    }

    @ParameterizedTest
    @CsvSource(value = {"''", "null"}, emptyValue = "")
    void pustaTrescTo400ZamiastBleduSerwera(String json) throws Exception {
        startWithEngine();

        List<String> problem = onlyProblem(post("/api/simulate", json));

        assertThat(problem.get(1)).startsWith("Brak treści");
    }

    @Test
    void bladBezProblemowNieMaPolaProblems() throws Exception {
        start((estate, timeline, settings, weather, prices, listeners) -> {
            throw new IllegalArgumentException("Błąd parametrów symulacji");
        });

        HttpResponse<String> response = post("/api/simulate", """
                {"date": "2025-06-21", "weather": "synthetic", "prices": "synthetic"}""");

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(body(response).has("problems")).isFalse();
    }

    @Test
    void brakPogodyTo503() throws Exception {
        startWithEngine();

        // dzień spoza cache, a provider pod spodem udaje brak internetu
        HttpResponse<String> response = post("/api/simulate", """
                {"date": "2025-01-15", "weather": "openmeteo"}""");

        assertThat(response.statusCode()).isEqualTo(503);
        assertThat(body(response).get("error").asText()).contains("Brak internetu");
    }

    @Test
    void bladSilnikaTo500() throws Exception {
        start((estate, timeline, settings, weather, prices, listeners) -> {
            throw new IllegalStateException("Niezgodny bilans lub przepływy zasobów");
        });

        HttpResponse<String> response = post("/api/simulate", """
                {"date": "2025-06-21", "weather": "synthetic"}""");

        assertThat(response.statusCode()).isEqualTo(500);
        assertThat(body(response).get("error").asText()).isEqualTo("Błąd symulacji: Niezgodny bilans lub przepływy zasobów");
    }

    @Test
    void nieoczekiwanyBladTo500BezSzczegolow() throws Exception {
        start((estate, timeline, settings, weather, prices, listeners) -> {
            throw new UnsupportedOperationException("szczegół wewnętrzny");
        });

        HttpResponse<String> response = post("/api/simulate", """
                {"date": "2025-06-21", "weather": "synthetic"}""");

        assertThat(response.statusCode()).isEqualTo(500);
        assertThat(body(response).get("error").asText()).isEqualTo("Wewnętrzny błąd serwera");
    }

    // ---------- dziennik zdarzeń i plik CSV ----------

    @Test
    void dziennikZdarzenWOdpowiedzi() throws Exception {
        startWithEngine();

        JsonNode response = body(post("/api/simulate", """
                {"date": "2025-06-21", "weather": "openmeteo", "seed": 42}"""));

        JsonNode events = response.get("events");
        assertThat(events).isNotEmpty();
        List<String> stepTimes = new ArrayList<>();
        response.get("result").get("steps").forEach(step -> stepTimes.add(step.get("time").asText()));
        events.forEach(event -> {
            assertThat(stepTimes).contains(event.get("time").asText());
            assertThat(event.get("type").asText()).isNotBlank();
            assertThat(event.get("description").asText()).isNotBlank();
        });
        List<String> types = new ArrayList<>();
        events.forEach(event -> types.add(event.get("type").asText()));
        assertThat(types).contains("PEAK_IMPORT");
    }

    @Test
    void plikCsvDobyDoPobrania() throws Exception {
        startWithEngine();
        String request = """
                {"date": "2025-06-21", "weather": "openmeteo", "seed": 42}""";

        HttpResponse<String> response = post("/api/simulate/csv", request);

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("Content-Type")).hasValueSatisfying(type -> assertThat(type).startsWith("text/csv"));
        assertThat(response.headers().firstValue("Content-Disposition"))
                .hasValue("attachment; filename=\"wynik-2025-06-21.csv\"");
        List<String> lines = response.body().lines().toList();
        assertThat(lines).hasSize(1 + 96);
        assertThat(lines.getFirst()).startsWith("time,").endsWith(",events");
        assertThat(lines.get(1)).startsWith("2025-06-21T00:00+02:00,");
        // każde zdarzenie z odpowiedzi JSON jest w pliku
        JsonNode events = body(post("/api/simulate", request)).get("events");
        events.forEach(event -> assertThat(response.body()).contains(event.get("description").asText()));
    }

    @Test
    void bledneZapytanieOPlikCsvTo400JakoJson() throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/simulate/csv", "{\"weather\": \"synthetic\"}");

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(body(response).get("error").asText()).isNotBlank();
    }

    // ---------- POST /api/compare ----------

    @Test
    void porownanieObuStrategiiNaTejSamejDobie() throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/compare", """
                {"date": "2025-06-21", "weather": "openmeteo", "seed": 42, "strategy": "PRICE_BASED"}""");

        assertThat(response.statusCode()).isEqualTo(200);
        JsonNode body = body(response);
        JsonNode rule = body.required("ruleBased");
        JsonNode price = body.required("priceBased");
        JsonNode comparison = body.required("comparison");
        // pole strategy zapytania jest pomijane: zawsze obie strategie
        assertThat(rule.at("/result/settings/strategy").asText()).isEqualTo("RULE_BASED");
        assertThat(price.at("/result/settings/strategy").asText()).isEqualTo("PRICE_BASED");
        JsonNode ruleSteps = rule.at("/result/steps");
        JsonNode priceSteps = price.at("/result/steps");
        assertThat(priceSteps).hasSize(96);
        for (int i = 0; i < priceSteps.size(); i++) {
            assertThat(priceSteps.get(i).required("conditions")).isEqualTo(ruleSteps.get(i).required("conditions"));
        }
        assertThat(comparison.required("netCostDifferencePln").asDouble()).isCloseTo(
                price.at("/metrics/netCostPln").asDouble() - rule.at("/metrics/netCostPln").asDouble(), within(1e-9));
        assertThat(comparison.required("priceFinalSocKwh").asDouble())
                .isEqualTo(priceSteps.get(95).required("batterySocKwh").asDouble());
        assertThat(rule.required("events")).isNotEmpty();
        assertThat(price.required("events")).isNotEmpty();
    }

    @Test
    void porownanieDajeTeSameDobyCoOsobneSymulacje() throws Exception {
        startWithEngine();
        String request = """
                {"date":"2025-10-18","weather":"synthetic","seed":7,"strategy":"%s"}""";

        JsonNode comparison = body(post("/api/compare", request.formatted("RULE_BASED")));

        assertThat(comparison.required("ruleBased")).isEqualTo(body(post("/api/simulate", request.formatted("RULE_BASED"))));
        assertThat(comparison.required("priceBased")).isEqualTo(body(post("/api/simulate", request.formatted("PRICE_BASED"))));
    }

    @Test
    void porownanieBezPogodyTo503() throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/compare", """
                {"date": "2025-01-15", "weather": "openmeteo"}""");

        assertThat(response.statusCode()).isEqualTo(503);
        assertThat(body(response).get("error").asText()).contains("Brak internetu");
    }

    @Test
    void porownanieBezDatyTo400() throws Exception {
        startWithEngine();

        HttpResponse<String> response = post("/api/compare", "{\"weather\": \"synthetic\"}");

        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(body(response).get("error").asText()).isNotBlank();
    }
}
