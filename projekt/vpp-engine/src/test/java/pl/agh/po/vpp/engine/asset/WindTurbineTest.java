package pl.agh.po.vpp.engine.asset;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import pl.agh.po.vpp.domain.Conditions;
import pl.agh.po.vpp.domain.Weather;

import java.time.Instant;

import static org.assertj.core.api.Assertions.*;

class WindTurbineTest {
    private static Conditions wind(double speed) {
        return new Conditions(Instant.EPOCH, new Weather(Instant.EPOCH, 0, speed, 20, 0), 0);
    }

    @ParameterizedTest
    @CsvSource({"0,0", "2.99,0", "3,0", "6,189", "9,702", "12,1701",
            "24.99,1701", "25,0", "40,0"})
    void krzywaDomyslna(double speed, double expectedKw) {
        // 12³ - 3³ = 1701, więc w części rosnącej oczekujemy v³ - 27 kW.
        var turbine = new WindTurbine("w", "Wiatrak", 1701);
        assertThat(turbine.powerKw(wind(speed))).isCloseTo(expectedKw, within(1e-9));
    }

    @Test
    void progiWlasneIStany() {
        var turbine = new WindTurbine("w", "", 8, new WindThresholds(0, 10, 20));
        assertThat(turbine.powerKw(wind(5))).isEqualTo(1);
        for (var state : new AssetState[]{AssetState.DISABLED, AssetState.FAILED}) {
            turbine.setState(state);
            assertThat(turbine.powerKw(wind(10))).isZero();
        }
        turbine.setState(AssetState.RUNNING);
        assertThat(turbine.powerKw(wind(10))).isEqualTo(8);
        assertThat(turbine.powerKw(wind(20))).isZero();
    }

    @Test
    void odrzucaNiepoprawneParametry() {
        assertThatIllegalArgumentException().isThrownBy(() -> new WindThresholds(-1, 10, 20));
        assertThatIllegalArgumentException().isThrownBy(() -> new WindThresholds(3, 3, 20));
        assertThatIllegalArgumentException().isThrownBy(() -> new WindThresholds(3, 12, 12));
        assertThatIllegalArgumentException().isThrownBy(() -> new WindThresholds(3, 12, Double.NaN));
        assertThatIllegalArgumentException().isThrownBy(() -> new WindTurbine("w", "", Double.POSITIVE_INFINITY));
        assertThatIllegalArgumentException().isThrownBy(() -> new WindTurbine("w", "", 0));
        var turbine = new WindTurbine("w", "", 50);
        assertThatIllegalArgumentException().isThrownBy(() -> turbine.powerKw(wind(Double.NaN)));
    }
}
