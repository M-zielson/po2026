package pl.agh.po.vpp.engine;

import pl.agh.po.vpp.domain.*;
import pl.agh.po.vpp.engine.asset.*;
import java.util.ArrayList;
import java.util.List;

/** Składa zasoby i strategię sterowania dla jednego przebiegu. */
public final class EstateBuilder {
    private final BatteryConfiguration batteryConfiguration;
    private final PriceThresholds thresholds;

    public EstateBuilder() {
        this(BatteryConfiguration.DEFAULT);
    }

    public EstateBuilder(BatteryConfiguration batteryConfiguration) {
        this(batteryConfiguration, PriceThresholds.DEFAULT);
    }

    public EstateBuilder(BatteryConfiguration batteryConfiguration, PriceThresholds thresholds) {
        this.batteryConfiguration = java.util.Objects.requireNonNull(batteryConfiguration);
        this.thresholds = java.util.Objects.requireNonNull(thresholds);
    }

    public VirtualPowerPlant build(EstateConfig estate) {
        return build(estate, StrategyType.RULE_BASED);
    }

    public VirtualPowerPlant build(EstateConfig estate, StrategyType strategy) {
        List<AssetConfig> grids = estate.assetsOfType(AssetType.GRID);
        if (grids.size() != 1) throw new InvalidEstateException("Wymagane dokładnie jedno przyłącze GRID");
        List<AbstractLoad> buildings = new ArrayList<>();
        List<PowerSource> generators = new ArrayList<>();
        Battery battery = null;
        if (estate.assetsOfType(AssetType.BATTERY).size() > 1) {
            throw new InvalidEstateException("Dozwolony najwyżej jeden magazyn");
        }
        var zone = estate.location().zone();
        for (var asset : estate.assets()) {
            if (!Double.isFinite(asset.pvPeakKw())) throw new InvalidEstateException("Niepoprawna moc PV: " + asset.id());
            SolarPanel pv = asset.type().isBuilding() && asset.pvPeakKw() > 0
                    ? new SolarPanel(asset.id(), asset.name(), asset.type(), asset.pvPeakKw()) : null;
            switch (asset.type()) {
                case APARTMENT_BLOCK -> buildings.add(new ApartmentBlock(asset.id(), asset.name(), zone, pv, asset.dwellings()));
                case HOUSE -> buildings.add(new House(asset.id(), asset.name(), zone, pv, asset.dwellings()));
                case SCHOOL -> buildings.add(new School(asset.id(), asset.name(), zone, pv));
                case WIND_TURBINE -> generators.add(new WindTurbine(asset.id(), asset.name(), asset.ratedPowerKw()));
                case BATTERY -> battery = new Battery(asset.id(), asset.capacityKwh(), asset.ratedPowerKw(),
                        0, asset.capacityKwh(), asset.capacityKwh() * batteryConfiguration.initialSocFraction(),
                        batteryConfiguration.roundTripEfficiency());
                case GRID -> { }
            }
        }
        double maxPowerKw = battery == null ? 0 : battery.ratedPowerKw();
        DispatchStrategy dispatch = switch (strategy) {
            case RULE_BASED -> new RuleBasedStrategy(maxPowerKw);
            case PRICE_BASED -> new PriceBasedStrategy(maxPowerKw, thresholds);
        };
        return new VirtualPowerPlant(buildings, grids.getFirst().id(), generators, battery, dispatch);
    }
}
