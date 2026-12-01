package pl.agh.po.vpp.engine;

import pl.agh.po.vpp.domain.*;
import java.util.Objects;

public final class PriceBasedStrategy implements DispatchStrategy {
    private final PriceThresholds thresholds;
    private final double maxPowerKw;
    private final RuleBasedStrategy moderate;

    public PriceBasedStrategy(double maxPowerKw, PriceThresholds thresholds) {
        this.moderate = new RuleBasedStrategy(maxPowerKw);
        this.maxPowerKw = maxPowerKw;
        this.thresholds = Objects.requireNonNull(thresholds);
    }

    @Override
    public Dispatch decide(double netKw, BatteryState battery, Conditions conditions) {
        double price = conditions.pricePlnPerKwh();
        if (!Double.isFinite(price) || !Double.isFinite(netKw)) {
            throw new IllegalArgumentException("Cena i bilans muszą być skończone");
        }
        if (battery.capacityKwh() == 0 || (price >= thresholds.low() && price <= thresholds.high())) {
            return moderate.decide(netKw, battery, conditions);
        }
        double requestedKw = price < thresholds.low() ? maxPowerKw : -maxPowerKw;
        return new Dispatch(requestedKw, requestedKw - netKw);
    }
}
