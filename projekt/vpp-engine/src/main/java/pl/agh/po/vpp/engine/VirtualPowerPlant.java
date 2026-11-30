package pl.agh.po.vpp.engine;

import pl.agh.po.vpp.domain.*;
import pl.agh.po.vpp.engine.asset.AbstractLoad;
import pl.agh.po.vpp.engine.asset.Battery;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;

/** Bilans budynków, generatorów, magazynu i sieci po fizycznym ograniczeniu mocy. */
public final class VirtualPowerPlant {
    private final List<AbstractLoad> buildings;
    private final String gridId;
    private final List<AssetFlow> inactiveFlows;
    private final List<PowerSource> generators;
    private final Battery battery;
    private final DispatchStrategy strategy;

    public VirtualPowerPlant(List<AbstractLoad> buildings, String gridId, List<AssetFlow> inactiveFlows) {
        this(buildings, gridId, inactiveFlows, List.of(), null, new RuleBasedStrategy(0));
    }

    public VirtualPowerPlant(List<AbstractLoad> buildings, String gridId, List<PowerSource> generators,
                             Battery battery, DispatchStrategy strategy) {
        this(buildings, gridId, List.of(), generators, battery, strategy);
    }

    private VirtualPowerPlant(List<AbstractLoad> buildings, String gridId, List<AssetFlow> inactiveFlows,
                              List<PowerSource> generators, Battery battery, DispatchStrategy strategy) {
        this.generators = List.copyOf(generators);
        this.battery = battery;
        this.strategy = Objects.requireNonNull(strategy);
        this.buildings = List.copyOf(buildings);
        this.inactiveFlows = List.copyOf(inactiveFlows);
        if (gridId == null || gridId.isBlank()) throw new IllegalArgumentException("Brak id GRID");
        this.gridId = gridId;
        var ids = new HashSet<String>();
        ids.add(gridId);
        for (var building : buildings) {
            if (!ids.add(building.id())) throw new IllegalArgumentException("Powtórzone id: " + building.id());
        }
        for (var generator : generators) {
            if (!ids.add(generator.id())) throw new IllegalArgumentException("Powtórzone id: " + generator.id());
        }
        if (battery != null && !ids.add(battery.id())) {
            throw new IllegalArgumentException("Powtórzone id: " + battery.id());
        }
        for (var flow : inactiveFlows) {
            if ((flow.type() != AssetType.BATTERY && flow.type() != AssetType.WIND_TURBINE)
                    || flow.productionKw() != 0 || flow.consumptionKw() != 0 || !ids.add(flow.assetId())) {
                throw new IllegalArgumentException("Niepoprawny nieaktywny zasób M1: " + flow.assetId());
            }
        }
    }

    public BatteryState batteryState() {
        return battery == null ? new BatteryState(0, 0) : battery.state();
    }

    public void reset() {
        if (battery != null) battery.reset();
    }

    public StepResult step(Conditions conditions, double stepHours) {
        Objects.requireNonNull(conditions);
        double seconds = stepHours * 3600;
        if (!Double.isFinite(seconds) || seconds < 1 || seconds > Long.MAX_VALUE
                || Math.abs(seconds - Math.rint(seconds)) > 1e-8) {
            throw new IllegalArgumentException("Krok musi być dodatnią całkowitą liczbą sekund");
        }
        List<AssetFlow> flows = new ArrayList<>();
        double production = 0;
        double consumption = 0;
        for (var building : buildings) {
            double pv = building.roofProductionKw(conditions);
            double load = building.demandKw(conditions);
            flows.add(new AssetFlow(building.id(), building.type(), pv, load));
            production += pv;
            consumption += load;
        }
        for (var generator : generators) {
            double power = generator.powerKw(conditions);
            flows.add(new AssetFlow(generator.id(), generator.type(), power, 0));
            production += power;
        }
        flows.addAll(inactiveFlows);
        double net = production - consumption;
        double batteryPower = 0;
        if (battery != null) {
            var dispatch = strategy.decide(net, battery.state(), conditions);
            batteryPower = battery.apply(dispatch.batteryKw(), stepHours);
            flows.add(new AssetFlow(battery.id(), AssetType.BATTERY,
                    Math.max(-batteryPower, 0), Math.max(batteryPower, 0)));
        }
        double grid = batteryPower - net;
        flows.add(new AssetFlow(gridId, AssetType.GRID, Math.max(grid, 0), Math.max(-grid, 0)));
        var result = new StepResult(conditions.time(), Duration.ofSeconds(Math.round(seconds)), conditions,
                flows, production, consumption, batteryPower, grid, batteryState().socKwh());
        EnergyBalanceValidator.validate(result);
        return result;
    }
}
