package pl.agh.po.vpp.engine;

/** Progi strategii cenowej w PLN/kWh. */
public record PriceThresholds(double low, double high) {
    public static final PriceThresholds DEFAULT = new PriceThresholds(0.50, 0.90);

    public PriceThresholds {
        if (!Double.isFinite(low) || !Double.isFinite(high) || low >= high) {
            throw new IllegalArgumentException("Dolny próg ceny musi być mniejszy od górnego, a oba skończone");
        }
    }
}
