package pl.agh.po.vpp.engine.asset;

/** Prędkości wiatru [m/s] na krzywej mocy turbiny. */
public record WindThresholds(double cutInMs, double ratedMs, double cutOutMs) {
    public static final WindThresholds DEFAULT = new WindThresholds(3, 12, 25);

    public WindThresholds {
        if (!Double.isFinite(cutInMs) || !Double.isFinite(ratedMs) || !Double.isFinite(cutOutMs)
                || cutInMs < 0 || cutInMs >= ratedMs || ratedMs >= cutOutMs) {
            throw new IllegalArgumentException("Progi turbiny muszą spełniać 0 <= cut-in < rated < cut-out");
        }
    }
}
