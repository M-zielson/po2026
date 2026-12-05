package pl.agh.po.vpp.app;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import io.javalin.Javalin;
import io.javalin.config.JavalinConfig;
import io.javalin.http.Context;
import io.javalin.http.staticfiles.Location;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import pl.agh.po.vpp.data.export.CsvExporter;
import pl.agh.po.vpp.domain.InvalidEstateException;
import pl.agh.po.vpp.domain.WeatherUnavailableException;

import java.io.IOException;
import java.io.StringWriter;
import java.util.List;

/**
 * Serwer HTTP (Javalin): strona panelu operatora i API dla panelu i sceny 3D.
 * <ul>
 *   <li>{@code /} – zbudowany frontend (moduł vpp-frontend, katalog {@code public/} w jarze),</li>
 *   <li>{@code GET /api/estate} – opis osiedla ({@link pl.agh.po.vpp.domain.EstateConfig}),</li>
 *   <li>{@code POST /api/simulate} – jedna doba: {@link SimulationRequest} → {@link SimulationResponse}
 *       (wyniki, metryki, dziennik zdarzeń i rzeczywiste źródło cen {@link PriceInfo}),</li>
 *   <li>{@code POST /api/simulate/csv} – ta sama doba jako plik CSV do pobrania ({@link CsvExporter}: wyniki
 *       kwadransów i kolumna {@code events} z dziennikiem). Doba jest liczona od nowa; przy tym samym
 *       zapytaniu wynik jest taki sam (stały seed, pogoda z cache), więc serwer niczego nie przechowuje.</li>
 *   <li>{@code POST /api/compare} – ta sama doba policzona strategią regułową i cenową
 *       ({@link ComparisonResponse}); pole {@code strategy} zapytania jest pomijane.</li>
 * </ul>
 * Błędy wracają jako JSON {@code {"error": "..."}} z kodem: 400 złe zapytanie albo ustawienia,
 * których silnik nie obsługuje; 503 brak pogody; 500 błąd silnika lub konfiguracji.
 * Brak cen RCE nie jest błędem: doba liczy się na cenach syntetycznych, a mówi o tym {@link PriceInfo}.
 * Trasy i obsługa błędów są w konfiguracji ({@code config.routes}) – tak wymaga Javalin 7.
 */
public final class WebServer {

    /** Treść odpowiedzi z błędem. */
    record ApiError(String error) {
    }

    private static final Logger log = LoggerFactory.getLogger(WebServer.class);
    private static final String JSON = "application/json; charset=utf-8";
    private static final String CSV = "text/csv; charset=utf-8";
    /** Katalog w jarze ze zbudowaną stroną (vpp-frontend). */
    static final String FRONTEND_DIRECTORY = "/public";

    private final SimulationService service;
    private final ObjectMapper mapper = JsonMapper.builder()
            .addModule(new JavaTimeModule())
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)
            .disable(SerializationFeature.WRITE_DURATIONS_AS_TIMESTAMPS)
            .build();
    private Javalin app;

    public WebServer(SimulationService service) {
        if (service == null) {
            throw new IllegalArgumentException("Wymagany serwis symulacji");
        }
        this.service = service;
    }

    /** @param port numer portu; 0 = dowolny wolny (testy) */
    public WebServer start(int port) {
        app = Javalin.create(this::configure).start(port);
        log.info("Serwer HTTP nasłuchuje na porcie {}", app.port());
        return this;
    }

    public int port() {
        return app.port();
    }

    public void stop() {
        if (app != null) {
            app.stop();
        }
    }

    private void configure(JavalinConfig config) {
        config.startup.showJavalinBanner = false;
        if (WebServer.class.getResource(FRONTEND_DIRECTORY + "/index.html") != null) {
            config.staticFiles.add(FRONTEND_DIRECTORY, Location.CLASSPATH);
        } else {
            log.warn("Brak zbudowanego frontendu w jarze ({}) – działa tylko API", FRONTEND_DIRECTORY);
        }
        config.routes.get("/api/estate", ctx -> json(ctx, 200, service.estate()));
        config.routes.post("/api/simulate", ctx -> handle(ctx,
                request -> json(ctx, 200, service.simulate(request, List.of()))));
        config.routes.post("/api/simulate/csv", ctx -> handle(ctx,
                request -> csv(ctx, service.simulate(request, List.of()))));
        config.routes.post("/api/compare", ctx -> handle(ctx,
                request -> json(ctx, 200, service.compare(request))));
        config.routes.error(404, "*", ctx -> {
            if (ctx.path().startsWith("/api")) {
                error(ctx, 404, "Nie ma takiego adresu API: " + ctx.method() + " " + ctx.path());
            }
        });
        config.routes.exception(Exception.class, (e, ctx) -> {
            log.error("Nieobsłużony błąd {} {}", ctx.method(), ctx.path(), e);
            error(ctx, 500, "Wewnętrzny błąd serwera");
        });
    }

    /** Co trasa robi z odczytanym zapytaniem: liczy dobę (albo porównanie) i odsyła JSON lub plik CSV. */
    @FunctionalInterface
    private interface RequestHandler {
        void handle(SimulationRequest request) throws IOException;
    }

    /** Wspólne dla tras symulacji: odczyt zapytania i zamiana wyjątków na kody HTTP. */
    private void handle(Context ctx, RequestHandler handler) throws IOException {
        SimulationRequest request;
        try {
            request = mapper.readValue(ctx.body(), SimulationRequest.class);
        } catch (JsonProcessingException e) {
            error(ctx, 400, "Niepoprawne zapytanie: " + describe(e));
            return;
        }

        try {
            handler.handle(request);
        } catch (WeatherUnavailableException e) {
            error(ctx, 503, e.getMessage());
        } catch (InvalidEstateException e) {
            log.error("Błąd konfiguracji osiedla", e);
            error(ctx, 500, "Błąd konfiguracji osiedla: " + e.getMessage());
        } catch (IllegalArgumentException e) {
            // np. strategia lub tryb magazynu, których silnik jeszcze nie obsługuje, ujemny limit eksportu
            error(ctx, 400, e.getMessage());
        } catch (IllegalStateException e) {
            log.error("Symulacja przerwana", e);
            error(ctx, 500, "Błąd symulacji: " + e.getMessage());
        }
    }

    private static void csv(Context ctx, SimulationResponse response) {
        var out = new StringWriter();
        new CsvExporter().write(response.result(), response.events(), out);
        String file = "wynik-" + response.result().timeline().date() + ".csv";
        ctx.status(200).contentType(CSV)
                .header("Content-Disposition", "attachment; filename=\"" + file + "\"")
                .result(out.toString());
    }

    private void json(Context ctx, int status, Object body) throws JsonProcessingException {
        ctx.status(status).contentType(JSON).result(mapper.writeValueAsString(body));
    }

    private void error(Context ctx, int status, String message) {
        try {
            json(ctx, status, new ApiError(message));
        } catch (JsonProcessingException e) {
            ctx.status(status).result(message);
        }
    }

    /** Komunikat błędu zapytania: z walidacji rekordu, jeśli to ona zgłosiła problem, inaczej z Jacksona. */
    private static String describe(JsonProcessingException e) {
        for (Throwable cause = e.getCause(); cause != null; cause = cause.getCause()) {
            if (cause instanceof IllegalArgumentException) {
                return cause.getMessage();
            }
        }
        return e.getOriginalMessage();
    }
}
