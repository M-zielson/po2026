package pl.agh.po.vpp.engine.asset;

import pl.agh.po.vpp.domain.AssetType;
import pl.agh.po.vpp.domain.Conditions;

import java.util.Objects;

/** Turbina z krzywą sześcienną i odłączeniem przy silnym wietrze. */
public final class WindTurbine extends AbstractGenerator {
    private final WindThresholds thresholds;

    public WindTurbine(String id, String name, double ratedPowerKw) {
        this(id, name, ratedPowerKw, WindThresholds.DEFAULT);
    }

    public WindTurbine(String id, String name, double ratedPowerKw, WindThresholds thresholds) {
        super(id, name, AssetType.WIND_TURBINE, ratedPowerKw);
        if (!Double.isFinite(ratedPowerKw) || ratedPowerKw <= 0) {
            throw new IllegalArgumentException("Moc znamionowa turbiny musi być skończona i dodatnia");
        }
        this.thresholds = Objects.requireNonNull(thresholds);
    }

    @Override
    protected double rawPowerKw(Conditions conditions) {
        double speed = conditions.weather().windSpeed80mMs();
        if (!Double.isFinite(speed)) {
            throw new IllegalArgumentException("Brak skończonej prędkości wiatru");
        }
        if (speed <= thresholds.cutInMs() || speed >= thresholds.cutOutMs()) {
            return 0;
        }
        if (speed >= thresholds.ratedMs()) {
            return ratedPowerKw();
        }
        // (v³ - v_in³) / (v_r³ - v_in³), po normalizacji do prędkości znamionowej.
        double v = speed / thresholds.ratedMs();
        double start = thresholds.cutInMs() / thresholds.ratedMs();
        double fraction = (speed - thresholds.cutInMs()) / (thresholds.ratedMs() - thresholds.cutInMs())
                * (v * v + v * start + start * start) / (1 + start + start * start);
        return ratedPowerKw() * fraction;
    }
}
