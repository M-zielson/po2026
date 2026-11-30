package pl.agh.po.vpp.engine.asset;

import net.jqwik.api.*;
import net.jqwik.api.constraints.DoubleRange;
import net.jqwik.api.constraints.Size;
import org.junit.jupiter.api.Test;

import java.util.List;
import static org.assertj.core.api.Assertions.*;

class BatteryTest {
    @Test
    void cyklOdZeraDoPelnaIOdwrotnie() {
        var battery = new Battery("bat", 9, 20, 0, 9, 0, 0.81);
        assertThat(battery.apply(50, 1)).isCloseTo(10, within(1e-12));
        assertThat(battery.state().isFull()).isTrue();
        assertThat(battery.apply(1, 1)).isZero();
        assertThat(battery.apply(-50, 1)).isCloseTo(-8.1, within(1e-12));
        assertThat(battery.state().isEmpty()).isTrue();
        assertThat(battery.apply(-1, 1)).isZero();
        assertThat(battery.equivalentFullCycles()).isCloseTo(1, within(1e-12));
    }

    @Test
    void progiRoboczeIPowerClipping() {
        var battery = new Battery("bat", 100, 10, 20, 80, 79, 1);
        assertThat(battery.apply(1000, 0.25)).isEqualTo(4);
        assertThat(battery.state().isFull()).isFalse();
        assertThat(battery.apply(-1000, 0.25)).isEqualTo(-10);
        assertThat(battery.state().socKwh()).isEqualTo(77.5);
        assertThat(battery.apply(-1000, 10)).isEqualTo(-5.75);
        assertThat(battery.state().isEmpty()).isFalse();
        assertThat(battery.apply(-10, 1)).isZero();
    }

    @Test
    void bledneDaneNieZmieniajaStanu() {
        var battery = new Battery("bat", 10, 5, 0, 10, 4, 1);
        for (double bad : new double[]{0, -1, Double.POSITIVE_INFINITY, Double.NaN}) {
            assertThatIllegalArgumentException().isThrownBy(() -> battery.apply(1, bad));
            assertThatIllegalArgumentException().isThrownBy(() -> new Battery("bat", 10, 5, 0, 10, 4, bad));
        }
        assertThatIllegalArgumentException().isThrownBy(() -> battery.apply(Double.NaN, 1));
        assertThatIllegalArgumentException().isThrownBy(() -> new Battery("bat", 10, 5, 2, 9, 1, 1));
        assertThat(battery.state().socKwh()).isEqualTo(4);
        assertThat(battery.equivalentFullCycles()).isZero();
    }

    @Property
    void kolejnePoleceniaZachowujaEnergieIMoc(
            @ForAll @Size(min = 1, max = 40) List<@DoubleRange(min = -80, max = 80) Double> requests,
            @ForAll @DoubleRange(min = 0.01, max = 1) double eta,
            @ForAll @DoubleRange(min = 0.01, max = 4) double hours) {
        var battery = new Battery("bat", 100, 20, 10, 90, 50, eta);
        double totalChange = 0;
        for (double request : requests) {
            double before = battery.state().socKwh();
            double power = battery.apply(request, hours);
            double change = power * hours * (power >= 0 ? Math.sqrt(eta) : 1 / Math.sqrt(eta));
            assertThat(power).isBetween(Math.min(0, Math.max(-20, request)), Math.max(0, Math.min(20, request)));
            assertThat(battery.state().socKwh()).isBetween(10.0, 90.0).isCloseTo(before + change, within(1e-10));
            totalChange += Math.abs(change);
            assertThat(battery.equivalentFullCycles()).isCloseTo(totalChange / 200, within(1e-10));
        }
    }
}
