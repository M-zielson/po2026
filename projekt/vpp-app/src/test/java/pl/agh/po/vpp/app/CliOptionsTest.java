package pl.agh.po.vpp.app;

import org.junit.jupiter.api.Test;
import pl.agh.po.vpp.domain.StrategyType;

import java.nio.file.Path;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CliOptionsTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 11, 13);

    private static CliOptions parse(String... args) {
        return CliOptions.parse(args, TODAY);
    }

    @Test
    void bezArgumentowWartosciDomyslne() {
        CliOptions options = parse();

        assertThat(options.date()).isEqualTo(TODAY);
        assertThat(options.seed()).isEqualTo(42);
        assertThat(options.estateFile()).isEqualTo(Path.of("data", "estate.json"));
        assertThat(options.outputFile()).isEqualTo(Path.of("wynik-2026-11-13.csv"));
        assertThat(options.weather()).isEqualTo(WeatherSource.OPENMETEO);
        assertThat(options.cacheDir()).isEqualTo(Path.of("data", "weather-cache"));
        assertThat(options.serve()).isFalse();
        assertThat(options.port()).isEqualTo(7070);
    }

    @Test
    void wszystkieOpcje() {
        CliOptions options = parse("--date", "2026-06-21", "--seed", "7",
                "--estate", "inne.json", "--out", "lato.csv");

        assertThat(options.date()).isEqualTo(LocalDate.of(2026, 6, 21));
        assertThat(options.seed()).isEqualTo(7);
        assertThat(options.estateFile()).isEqualTo(Path.of("inne.json"));
        assertThat(options.outputFile()).isEqualTo(Path.of("lato.csv"));
    }

    @Test
    void domyslnaNazwaPlikuWynikowegoZawieraPodanaDate() {
        assertThat(parse("--date", "2026-06-21").outputFile()).isEqualTo(Path.of("wynik-2026-06-21.csv"));
    }

    @Test
    void bladnaDataToBlad() {
        assertThatThrownBy(() -> parse("--date", "13.11.2026"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("13.11.2026")
                .hasMessageContaining("RRRR-MM-DD");
    }

    @Test
    void seedMusiBycLiczba() {
        assertThatThrownBy(() -> parse("--seed", "abc"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("abc");
    }

    @Test
    void nieznanaOpcjaToBlad() {
        assertThatThrownBy(() -> parse("--dzien", "2026-11-13"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("--dzien");
    }

    @Test
    void opcjaBezWartosciToBlad() {
        assertThatThrownBy(() -> parse("--date"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("--date");
    }

    @Test
    void zrodloPogodyIKatalogCache() {
        CliOptions options = parse("--weather", "synthetic", "--cache-dir", "/tmp/pogoda");

        assertThat(options.weather()).isEqualTo(WeatherSource.SYNTHETIC);
        assertThat(options.cacheDir()).isEqualTo(Path.of("/tmp/pogoda"));
    }

    @Test
    void zrodloCenIKatalogCacheCen() {
        assertThat(parse().prices()).isEqualTo(PriceSource.PSE);
        assertThat(parse().priceCacheDir()).isEqualTo(Path.of("data", "price-cache"));

        CliOptions options = parse("--prices", "synthetic", "--price-cache-dir", "/tmp/ceny");

        assertThat(options.prices()).isEqualTo(PriceSource.SYNTHETIC);
        assertThat(options.priceCacheDir()).isEqualTo(Path.of("/tmp/ceny"));
        assertThatThrownBy(() -> parse("--prices", "tge"))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("pse, synthetic");
    }

    @Test
    void strategiaBezWzgleduNaWielkoscLiterAZlaZListaDozwolonych() {
        assertThat(parse("--strategy", "price_based").strategy()).isEqualTo(StrategyType.PRICE_BASED);
        assertThatThrownBy(() -> parse("--strategy", "cenowa"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessage("Nieznana strategia: cenowa (dozwolone: RULE_BASED, PRICE_BASED)");
    }

    @Test
    void nieznaneZrodloPogodyToBladZListaDozwolonych() {
        assertThatThrownBy(() -> parse("--weather", "meteo"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("meteo")
                .hasMessageContaining("openmeteo, synthetic");
    }

    @Test
    void trybSerweraZPortem() {
        CliOptions options = parse("--serve", "--port", "8080");

        assertThat(options.serve()).isTrue();
        assertThat(options.port()).isEqualTo(8080);
    }

    @Test
    void flagaSerweraMiedzyInnymiOpcjami() {
        CliOptions options = parse("--weather", "synthetic", "--serve", "--seed", "7");

        assertThat(options.serve()).isTrue();
        assertThat(options.weather()).isEqualTo(WeatherSource.SYNTHETIC);
        assertThat(options.seed()).isEqualTo(7);
    }

    @Test
    void zlyPortToBlad() {
        assertThatThrownBy(() -> parse("--port", "abc"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("abc");
        assertThatThrownBy(() -> parse("--port", "70000"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("1–65535");
    }

    @Test
    void flagaPorownaniaBezWartosci() {
        CliOptions options = parse("--compare", "--date", "2025-06-21");

        assertThat(options.compare()).isTrue();
        assertThat(options.date()).isEqualTo(LocalDate.of(2025, 6, 21));
        assertThat(parse().compare()).isFalse();
    }

    @Test
    void porownanieZSerweremToBlad() {
        assertThatThrownBy(() -> parse("--serve", "--compare"))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("--compare");
    }
}
