package pl.agh.po.vpp.engine;

/** Ustawienia składania magazynu, wspólne dla każdego nowego przebiegu. */
public record BatteryConfiguration(double initialSocFraction, double roundTripEfficiency) {
    public static final BatteryConfiguration DEFAULT = new BatteryConfiguration(0.5, 0.9);

    public BatteryConfiguration {
        if (!Double.isFinite(initialSocFraction) || initialSocFraction < 0 || initialSocFraction > 1
                || !Double.isFinite(roundTripEfficiency) || roundTripEfficiency <= 0 || roundTripEfficiency > 1) {
            throw new IllegalArgumentException("Niepoprawny początkowy SoC lub sprawność magazynu");
        }
    }
}
