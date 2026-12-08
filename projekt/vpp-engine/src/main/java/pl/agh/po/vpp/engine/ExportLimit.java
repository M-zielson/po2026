package pl.agh.po.vpp.engine;

import pl.agh.po.vpp.domain.*;
import java.util.Objects;

/** Najpierw wykorzystuje magazyn; niewykonalny eksport ogranicza potem VPP. */
public final class ExportLimit implements DispatchStrategy {
    private final DispatchStrategy delegate;
    private final double limitKw;
    private final double maxPowerKw;

    public ExportLimit(DispatchStrategy delegate, double limitKw, double maxPowerKw) {
        this.delegate = Objects.requireNonNull(delegate);
        if (!Double.isFinite(limitKw) || limitKw < 0
                || !Double.isFinite(maxPowerKw) || maxPowerKw < 0) {
            throw new IllegalArgumentException("Niepoprawny limit eksportu lub moc magazynu");
        }
        this.limitKw = limitKw;
        this.maxPowerKw = maxPowerKw;
    }

    @Override
    public Dispatch decide(double netKw, BatteryState battery, Conditions conditions) {
        var decision = delegate.decide(netKw, battery, conditions);
        double power = battery.capacityKwh() == 0 ? 0 : maxPowerKw;
        double requested = Math.clamp(Math.max(decision.batteryKw(), netKw - limitKw), -power, power);
        return new Dispatch(requested, requested - netKw);
    }
}
