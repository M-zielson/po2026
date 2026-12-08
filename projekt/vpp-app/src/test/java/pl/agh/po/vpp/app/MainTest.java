package pl.agh.po.vpp.app;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import pl.agh.po.vpp.data.weather.HttpFetcher;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Testy całego trybu konsolowego: od argumentów do pliku CSV, bez wyłączania JVM. */
class MainTest {

    /** Testy uruchamiają się w katalogu modułu vpp-app, plik osiedla leży w projekt/data. */
    private static final String ESTATE = Path.of("..", "data", "estate.json").toString();
    /** Dni prawdziwej pogody zapisane w repo – testy z Open-Meteo działają bez internetu. */
    private static final String SAVED_WEATHER = Path.of("..", "data", "weather-cache").toString();

    private final ByteArrayOutputStream outBuffer = new ByteArrayOutputStream();
    private final ByteArrayOutputStream errBuffer = new ByteArrayOutputStream();

    /** Dni cen RCE zapisane w repo; PSE „bez internetu”, więc inne dni liczą się na cenach syntetycznych. */
    private static final String SAVED_PRICES = Path.of("..", "data", "price-cache").toString();
    private static final HttpFetcher NO_INTERNET = uri -> {
        throw new IOException("Brak internetu (test)");
    };

    private int run(String... args) {
        return runWith(new EngineDaySimulator(), args);
    }

    private int runWith(DaySimulator simulator, String... args) {
        List<String> all = new ArrayList<>(List.of(args));
        if (!all.contains("--price-cache-dir")) {
            all.addAll(List.of("--price-cache-dir", SAVED_PRICES));
        }
        return Main.run(all.toArray(String[]::new),
                new PrintStream(outBuffer, true, StandardCharsets.UTF_8),
                new PrintStream(errBuffer, true, StandardCharsets.UTF_8),
                simulator, NO_INTERNET);
    }

    /** Silnik, który zawsze przerywa dobę podanym wyjątkiem – jak prawdziwy przy niezgodnym bilansie. */
    private static DaySimulator failingWith(RuntimeException error) {
        return (estate, timeline, settings, weather, prices, listeners) -> {
            throw error;
        };
    }

    private String out() {
        return outBuffer.toString(StandardCharsets.UTF_8);
    }

    private String err() {
        return errBuffer.toString(StandardCharsets.UTF_8);
    }

    @Test
    void liczyDobeIZapisujeCsv(@TempDir Path dir) throws IOException {
        Path csv = dir.resolve("wynik.csv");

        int exitCode = run("--date", "2026-11-13", "--seed", "42", "--weather", "synthetic", "--estate", ESTATE,
                "--out", csv.toString());

        assertThat(exitCode).isEqualTo(Main.EXIT_OK);
        List<String> lines = Files.readAllLines(csv, StandardCharsets.UTF_8);
        assertThat(lines).hasSize(1 + 96);
        assertThat(out()).contains("Osiedle Słoneczne", "96/96 kroków", "Import:", "Zapisano: " + csv);
        assertThat(out()).contains("Samowystarczalność:", "Koszt dnia:", "Dziennik doby:", "Szczyt poboru z sieci");
        assertThat(lines.getFirst()).endsWith(",events");
        assertThat(out()).contains("Strategia magazynu: RULE_BASED").doesNotContain("stub", "zastępczy");
        // tego dnia nie ma w cache cen, a PSE „nie odpowiada” – doba liczy się na cenach syntetycznych
        assertThat(out()).contains("Ceny: syntetyczne – Brak połączenia z PSE (ceny RCE dla 2026-11-13)");
        assertThat(lines.subList(1, lines.size()).stream().map(line -> line.split(",")[2]).distinct().count())
                .isGreaterThan(1);
        assertThat(err()).doesNotContain("Błąd");
    }

    @Test
    void cenyZPlikuSterujaMagazynem(@TempDir Path dir) throws IOException {
        Path prices = dir.resolve("prices.csv");
        Path output = dir.resolve("result.csv");
        var start = java.time.Instant.parse("2026-11-12T23:00:00Z");
        var rows = new StringBuilder("time,pricePlnPerKwh\n");
        for (int i = 0; i < 96; i++) rows.append(start.plusSeconds(i * 900L)).append(",-0.25\n");
        Files.writeString(prices, rows);

        assertThat(run("--date", "2026-11-13", "--weather", "synthetic", "--estate", ESTATE,
                "--strategy", "PRICE_BASED", "--prices-csv", prices.toString(), "--out", output.toString()))
                .isEqualTo(Main.EXIT_OK);
        var lines = Files.readAllLines(output);
        var columns = List.of(lines.getFirst().split(","));
        var first = lines.get(1).split(",");
        assertThat(Double.parseDouble(first[columns.indexOf("price_pln_per_kwh")])).isEqualTo(-0.25);
        assertThat(Double.parseDouble(first[columns.indexOf("battery_kw")])).isEqualTo(100);
        assertThat(out()).contains("Ceny: z pliku CSV – prices.csv");
    }

    @Test
    void tenSamSeedDajeTenSamPlik(@TempDir Path dir) throws IOException {
        Path first = dir.resolve("a.csv");
        Path second = dir.resolve("b.csv");

        run("--date", "2026-06-21", "--seed", "7", "--weather", "synthetic", "--estate", ESTATE, "--out", first.toString());
        run("--date", "2026-06-21", "--seed", "7", "--weather", "synthetic", "--estate", ESTATE, "--out", second.toString());

        assertThat(Files.readAllLines(first)).isEqualTo(Files.readAllLines(second));
    }

    @Test
    void brakPlikuOsiedlaToBladDanych(@TempDir Path dir) {
        int exitCode = run("--estate", "nie-ma-takiego.json", "--out", dir.resolve("w.csv").toString());

        assertThat(exitCode).isEqualTo(Main.EXIT_DATA_ERROR);
        assertThat(err()).contains("Błąd", "nie-ma-takiego.json");
    }

    @Test
    void nieDaSieZapisacPlikuToBladDanych(@TempDir Path dir) {
        Path csv = dir.resolve("brak-katalogu").resolve("w.csv");

        int exitCode = run("--weather", "synthetic", "--estate", ESTATE, "--out", csv.toString());

        assertThat(exitCode).isEqualTo(Main.EXIT_DATA_ERROR);
        assertThat(err()).contains("brak-katalogu");
    }

    @Test
    void zlyArgumentToBladUzyciaZPomoca() {
        int exitCode = run("--date", "wczoraj");

        assertThat(exitCode).isEqualTo(Main.EXIT_USAGE_ERROR);
        assertThat(err()).contains("wczoraj", "Użycie:");
    }

    @Test
    void helpWypisujePomoc() {
        assertThat(run("--help")).isEqualTo(Main.EXIT_OK);
        assertThat(out()).contains("Użycie:", "--date", "--seed", "--estate", "--out");
    }

    @Test
    void bladSilnikaToKod3ZCzytelnymKomunikatem(@TempDir Path dir) {
        Path csv = dir.resolve("w.csv");

        int exitCode = runWith(failingWith(new IllegalStateException("Niezgodny bilans lub przepływy zasobów")),
                "--estate", ESTATE, "--out", csv.toString());

        assertThat(exitCode).isEqualTo(Main.EXIT_SIMULATION_ERROR);
        assertThat(err()).contains("Błąd symulacji: Niezgodny bilans");
        assertThat(err()).doesNotContain("at pl.agh"); // ślad stosu idzie do logu, nie do komunikatu
        assertThat(csv).doesNotExist();
    }

    @Test
    void nieobslugiwaneUstawieniaSilnikaToTezBladSymulacji(@TempDir Path dir) {
        int exitCode = runWith(failingWith(new IllegalArgumentException("M1 nie obsługuje jeszcze strategii")),
                "--estate", ESTATE, "--out", dir.resolve("w.csv").toString());

        assertThat(exitCode).isEqualTo(Main.EXIT_SIMULATION_ERROR);
        assertThat(err()).contains("Błąd symulacji: M1 nie obsługuje");
    }

    @Test
    void prawdziwaPogodaZDniaZapisanegoWRepoBezInternetu(@TempDir Path dir) throws IOException {
        Path csv = dir.resolve("lato.csv");

        int exitCode = run("--date", "2025-06-21", "--weather", "openmeteo", "--cache-dir", SAVED_WEATHER,
                "--estate", ESTATE, "--out", csv.toString());

        assertThat(exitCode).isEqualTo(Main.EXIT_OK);
        assertThat(out()).contains("Pogoda: Open-Meteo", "96/96 kroków", "Ceny: rynkowe RCE (PSE)");
        assertThat(Files.readAllLines(csv, StandardCharsets.UTF_8)).hasSize(1 + 96);
    }

    @Test
    void brakPogodyToBladDanychZPodpowiedzia(@TempDir Path dir) {
        // dzień daleko w przyszłości: Open-Meteo odmawia bez łączenia się z internetem
        int exitCode = run("--date", "2099-01-01", "--weather", "openmeteo", "--cache-dir", dir.toString(),
                "--estate", ESTATE, "--out", dir.resolve("w.csv").toString());

        assertThat(exitCode).isEqualTo(Main.EXIT_DATA_ERROR);
        assertThat(err()).contains("Błąd: Brak pogody dla 2099-01-01", "--weather synthetic");
    }

    @Test
    void porownanieStrategiiWypisujeTabeleBezPlikuCsv(@TempDir Path dir) {
        Path csv = dir.resolve("wynik.csv");

        int exitCode = run("--date", "2025-06-21", "--compare", "--estate", ESTATE, "--cache-dir", SAVED_WEATHER,
                "--out", csv.toString());

        assertThat(exitCode).isEqualTo(Main.EXIT_OK);
        assertThat(out()).contains("Porównanie strategii", "regułowa", "cenowa", "różnica",
                "Koszt dnia [PLN]", "Koszt z korektą [PLN]", "Magazyn na koniec [kWh]", "Po korekcie o magazyn");
        assertThat(out()).doesNotContain("Strategia magazynu:").contains("Ceny: rynkowe RCE (PSE)");
        assertThat(csv).doesNotExist();
        assertThat(err()).doesNotContain("Błąd");
    }

    @Test
    void cenySyntetyczneNaZyczenie(@TempDir Path dir) {
        int exitCode = run("--date", "2025-06-21", "--prices", "synthetic", "--weather", "synthetic",
                "--estate", ESTATE, "--out", dir.resolve("w.csv").toString());

        assertThat(exitCode).isEqualTo(Main.EXIT_OK);
        assertThat(out()).contains("Ceny: syntetyczne" + System.lineSeparator()).doesNotContain("PSE");
    }
}
