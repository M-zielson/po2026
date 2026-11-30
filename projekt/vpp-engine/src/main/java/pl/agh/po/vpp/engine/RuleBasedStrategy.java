package pl.agh.po.vpp.engine;

import pl.agh.po.vpp.domain.BatteryState;
import pl.agh.po.vpp.domain.Conditions;
import pl.agh.po.vpp.domain.Dispatch;
import pl.agh.po.vpp.domain.DispatchStrategy;

/** Kieruje nadwyżkę do magazynu, a przy niedoborze korzysta z jego energii. */
public final class RuleBasedStrategy implements DispatchStrategy {
    private final double maxPowerKw;

    public RuleBasedStrategy(double maxPowerKw) {
        if (!Double.isFinite(maxPowerKw) || maxPowerKw < 0) {
            throw new IllegalArgumentException("Limit mocy musi być skończony i nieujemny");
        }
        this.maxPowerKw = maxPowerKw;
    }

    @Override
    public Dispatch decide(double netKw, BatteryState battery, Conditions conditions) {
        if (!Double.isFinite(netKw)) {
            throw new IllegalArgumentException("Bilans netto musi być skończony");
        }
        double requested = battery.capacityKwh() == 0 ? 0 : Math.clamp(netKw, -maxPowerKw, maxPowerKw);
        return new Dispatch(requested, requested - netKw);
    }
}
