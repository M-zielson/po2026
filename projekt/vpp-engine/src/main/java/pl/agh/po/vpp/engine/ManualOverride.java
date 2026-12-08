package pl.agh.po.vpp.engine;

import pl.agh.po.vpp.domain.*;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Objects;

/** Ręczne polecenia nadal podlegają fizycznym ograniczeniom magazynu. */
public final class ManualOverride implements DispatchStrategy {
    private final DispatchStrategy delegate;
    private final BatteryMode mode;
    private final double maxPowerKw;
    private final ZoneId zone;

    public ManualOverride(DispatchStrategy delegate, BatteryMode mode, double maxPowerKw, ZoneId zone) {
        this.delegate = Objects.requireNonNull(delegate);
        this.mode = Objects.requireNonNull(mode);
        this.zone = Objects.requireNonNull(zone);
        if (!Double.isFinite(maxPowerKw) || maxPowerKw < 0) {
            throw new IllegalArgumentException("Niepoprawna moc magazynu");
        }
        this.maxPowerKw = maxPowerKw;
    }

    @Override
    public Dispatch decide(double netKw, BatteryState battery, Conditions conditions) {
        var decision = delegate.decide(netKw, battery, conditions);
        double requested = decision.batteryKw();
        if (mode == BatteryMode.CHARGE_NOW) {
            requested = battery.capacityKwh() == 0 ? 0 : maxPowerKw;
        } else if (mode == BatteryMode.HOLD_FOR_EVENING
                && conditions.time().atZone(zone).toLocalTime().isBefore(LocalTime.of(17, 0))) {
            requested = Math.max(0, requested);
        }
        return new Dispatch(requested, requested - netKw);
    }
}
