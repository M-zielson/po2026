package pl.agh.po.vpp.app;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import pl.agh.po.vpp.data.EstateLoader;
import pl.agh.po.vpp.domain.AssetOutage;
import pl.agh.po.vpp.domain.AssetType;
import pl.agh.po.vpp.domain.BatteryMode;
import pl.agh.po.vpp.domain.EstateConfig;
import pl.agh.po.vpp.domain.StrategyType;

import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

class SettingsValidatorTest {

    private static final EstateConfig ESTATE = new EstateLoader().load(Path.of("..", "data", "estate.json"));
    private static final LocalDate DAY = LocalDate.of(2025, 6, 21);

    private final SettingsValidator validator = new SettingsValidator(ESTATE);

    private static SimulationRequest request(BatteryMode mode, List<AssetOutage> outages, Double exportLimitKw) {
        return new SimulationRequest(DAY, WeatherSource.SYNTHETIC, 42L, StrategyType.RULE_BASED, mode, outages,
                exportLimitKw, PriceSource.SYNTHETIC);
    }

    private static SimulationRequest withOutages(AssetOutage... outages) {
        return request(null, List.of(outages), null);
    }

    private static AssetOutage outage(String assetId, String from, String to) {
        return new AssetOutage(assetId, LocalTime.parse(from), LocalTime.parse(to));
    }

    @Test
    void poprawneUstawieniaNieMajaProblemow() {
        var request = request(BatteryMode.HOLD_FOR_EVENING,
                List.of(outage("wind-1", "14:00", "18:00"), outage("wind-1", "18:00", "20:00"),
                        AssetOutage.allDay("block-2")), 0.0);

        assertThat(validator.validate(request)).isEmpty();
    }

    @Test
    void domyslneZapytanieJestPoprawne() {
        assertThat(validator.validate(SimulationRequest.of(DAY, WeatherSource.OPENMETEO, 42))).isEmpty();
    }

    @Test
    void awariaNieistniejacegoElementuZListaDostepnych() {
        assertThat(validator.validate(withOutages(outage("wiatrak-9", "14:00", "18:00"))))
                .singleElement().satisfies(problem -> {
                    assertThat(problem.field()).isEqualTo("outages[0].assetId");
                    assertThat(problem.message()).contains("„wiatrak-9”", "block-1", "wind-1", "battery")
                            .doesNotContain("grid");
                });
    }

    @Test
    void awariaPrzylaczaSieciJestNiedozwolona() {
        assertThat(validator.validate(withOutages(outage("grid", "14:00", "18:00"))))
                .singleElement().satisfies(problem -> {
                    assertThat(problem.field()).isEqualTo("outages[0].assetId");
                    assertThat(problem.message()).contains("przyłącza sieci", "praca wyspowa");
                });
    }

    @ParameterizedTest(name = "{0}–{1} i {2}–{3} nachodzą na siebie")
    @CsvSource({
            "14:00, 18:00, 17:00, 19:00",
            "14:00, 18:00, 15:00, 16:00",
            "00:00, 00:00, 12:00, 13:00",
            "22:00, 00:00, 23:30, 00:00"})
    void nachodzaceAwarieTegoSamegoElementu(String from1, String to1, String from2, String to2) {
        var problems = validator.validate(withOutages(outage("wind-1", from1, to1), outage("wind-1", from2, to2)));

        assertThat(problems).singleElement().satisfies(problem -> {
            assertThat(problem.field()).isEqualTo("outages[1]");
            assertThat(problem.message()).contains("nachodzi", "outages[0]", "wind-1");
        });
    }

    @Test
    void stykajaceSieAwarieIRozneElementyNieNachodza() {
        assertThat(validator.validate(withOutages(outage("wind-1", "10:00", "12:00"), outage("wind-1", "12:00", "14:00"),
                outage("block-1", "11:00", "13:00")))).isEmpty();
    }

    @Test
    void koniecDobyZapisany24() {
        var problems = validator.validate(withOutages(outage("wind-1", "22:00", "00:00"), outage("wind-1", "23:00", "00:00")));

        assertThat(problems.getFirst().message()).contains("23:00–24:00", "22:00–24:00");
    }

    @ParameterizedTest
    @CsvSource({"-5, nie może być ujemny", "Infinity, skończoną liczbą", "NaN, skończoną liczbą"})
    void limitEksportu(double limit, String expected) {
        assertThat(validator.validate(request(null, List.of(), limit)))
                .extracting(RequestProblem::field, problem -> problem.message().contains(expected))
                .containsExactly(tuple("exportLimitKw", true));
    }

    @Test
    void recznyTrybMagazynuBezMagazynu() {
        var noBattery = new EstateConfig(ESTATE.name(), ESTATE.location(),
                ESTATE.assets().stream().filter(asset -> asset.type() != AssetType.BATTERY).toList());

        var problems = new SettingsValidator(noBattery).validate(request(BatteryMode.CHARGE_NOW, List.of(), null));

        assertThat(problems).extracting(RequestProblem::field).containsExactly("batteryMode");
        assertThat(new SettingsValidator(noBattery).validate(request(BatteryMode.AUTO, List.of(), null))).isEmpty();
    }

    @Test
    void wszystkieProblemyNaraz() {
        var request = request(null, List.of(outage("wiatrak-9", "14:00", "18:00"), outage("grid", "01:00", "02:00")), -1.0);

        assertThatThrownBy(() -> validator.requireValid(request))
                .isInstanceOfSatisfying(InvalidRequestException.class, e -> {
                    assertThat(e.problems()).extracting(RequestProblem::field)
                            .containsExactly("outages[0].assetId", "outages[1].assetId", "exportLimitKw");
                    assertThat(e.getMessage()).startsWith("Niepoprawne ustawienia operatora (3 problemy): outages[0].assetId:");
                });
    }

    @ParameterizedTest
    @CsvSource({"1, 1 problem", "2, 2 problemy", "4, 4 problemy", "5, 5 problemów", "12, 12 problemów",
            "22, 22 problemy", "25, 25 problemów", "112, 112 problemów"})
    void odmianaLiczbyProblemow(int count, String expected) {
        assertThat(InvalidRequestException.countProblems(count)).isEqualTo(expected);
    }
}
