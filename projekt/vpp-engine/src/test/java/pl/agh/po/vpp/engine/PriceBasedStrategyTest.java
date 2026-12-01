package pl.agh.po.vpp.engine;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import pl.agh.po.vpp.domain.*;
import java.time.Instant;
import static org.assertj.core.api.Assertions.*;

class PriceBasedStrategyTest {
    private final PriceBasedStrategy strategy = new PriceBasedStrategy(10, new PriceThresholds(0.3, 0.8));

    private Conditions atPrice(double price) {
        return new Conditions(Instant.EPOCH, new Weather(Instant.EPOCH, 0, 0, 20, 0), price);
    }

    @ParameterizedTest
    @CsvSource({"-0.1,10", "0.299,10", "0.30,-3", "0.5,-3", "0.80,-3", "0.801,-10"})
    void arbitrageOrRuleForDeficit(double price, double requestedKw) {
        var dispatch = strategy.decide(-3, new BatteryState(5, 10), atPrice(price));
        assertThat(dispatch).isEqualTo(new Dispatch(requestedKw, requestedKw + 3));
    }

    @Test
    void noBatteryLeavesSurplusForGrid() {
        assertThat(strategy.decide(7, new BatteryState(0, 0), atPrice(-1))).isEqualTo(new Dispatch(0, -7));
    }

    @Test
    void rejectsUnorderedThresholdsAndNonFinitePrices() {
        assertThatIllegalArgumentException().isThrownBy(() -> new PriceThresholds(0.8, 0.3));
        assertThatIllegalArgumentException().isThrownBy(() -> new PriceThresholds(0, Double.NaN));
        assertThatIllegalArgumentException().isThrownBy(() -> strategy.decide(0, new BatteryState(0, 5), atPrice(Double.NaN)));
    }
}
