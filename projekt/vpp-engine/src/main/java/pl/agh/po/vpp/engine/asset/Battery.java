package pl.agh.po.vpp.engine.asset;

import pl.agh.po.vpp.domain.AssetType;
import pl.agh.po.vpp.domain.BatteryState;
import pl.agh.po.vpp.domain.Storage;

/** Magazyn o symetrycznej mocy i konfigurowalnym przedziale energii roboczej. */
public final class Battery implements Storage {
    private final String id;
    private final double capacityKwh;
    private final double ratedPowerKw;
    private final double minKwh;
    private final double maxKwh;
    private final double efficiency;
    private final double initialKwh;
    private double socKwh;
    private double equivalentFullCycles;
    private AssetState assetState = AssetState.RUNNING;

    public Battery(String id, double capacityKwh, double ratedPowerKw, double minKwh,
                   double maxKwh, double initialKwh, double roundTripEfficiency) {
        if (id == null || id.isBlank()) {
            throw new IllegalArgumentException("Brak id magazynu");
        }
        if (!Double.isFinite(capacityKwh) || capacityKwh <= 0 ||
                !Double.isFinite(ratedPowerKw) || ratedPowerKw <= 0) {
            throw new IllegalArgumentException("Pojemność i moc muszą być skończone i dodatnie");
        }
        if (!Double.isFinite(minKwh) || !Double.isFinite(maxKwh) || !Double.isFinite(initialKwh)
                || minKwh < 0 || maxKwh > capacityKwh || minKwh >= maxKwh
                || initialKwh < minKwh || initialKwh > maxKwh) {
            throw new IllegalArgumentException("Niepoprawne granice lub energia początkowa magazynu");
        }
        if (!Double.isFinite(roundTripEfficiency) || roundTripEfficiency <= 0 || roundTripEfficiency > 1) {
            throw new IllegalArgumentException("Sprawność cyklu musi należeć do (0, 1]");
        }
        this.id = id;
        this.capacityKwh = capacityKwh;
        this.ratedPowerKw = ratedPowerKw;
        this.minKwh = minKwh;
        this.maxKwh = maxKwh;
        this.initialKwh = initialKwh;
        this.socKwh = initialKwh;
        this.efficiency = Math.sqrt(roundTripEfficiency);
    }

    public String id() { return id; }
    public AssetType type() { return AssetType.BATTERY; }
    public double ratedPowerKw() { return ratedPowerKw; }
    public BatteryState state() { return new BatteryState(socKwh, capacityKwh); }

    public double equivalentFullCycles() { return equivalentFullCycles; }

    public AssetState assetState() { return assetState; }

    public void setState(AssetState state) {
        assetState = java.util.Objects.requireNonNull(state);
    }

    /** Przywraca warunki początkowe przed ponowną symulacją doby. */
    public void reset() {
        socKwh = initialKwh;
        equivalentFullCycles = 0;
    }

    @Override
    public double apply(double requestedKw, double stepHours) {
        if (!Double.isFinite(requestedKw) || !Double.isFinite(stepHours) || stepHours <= 0) {
            throw new IllegalArgumentException("Moc musi być skończona, a czas skończony i dodatni");
        }
        if (assetState != AssetState.RUNNING) return 0;
        double power = Math.clamp(requestedKw, -ratedPowerKw, ratedPowerKw);
        double before = socKwh;
        if (power >= 0) {
            power = Math.min(power, (maxKwh - before) / stepHours / efficiency);
            socKwh = Math.min(maxKwh, before + power * efficiency * stepHours);
        } else {
            power = -Math.min(-power, (before - minKwh) * efficiency / stepHours);
            socKwh = Math.max(minKwh, before + power * stepHours / efficiency);
        }
        equivalentFullCycles += Math.abs(socKwh - before) / capacityKwh / 2;
        return power;
    }
}
