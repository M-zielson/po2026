package pl.agh.po.vpp.engine;

import pl.agh.po.vpp.domain.*;
import pl.agh.po.vpp.engine.asset.*;
import java.time.Instant;
import java.time.ZoneId;
import java.util.*;
import java.util.function.Consumer;

/** Zachowuje stan sprzed awarii; budynek identyfikuje wyłącznie dachowe PV. */
final class OutageSchedule {
    private record Target(AssetState initial, Consumer<AssetState> setter) { }
    private final Map<String, Target> targets = new HashMap<>();
    private final List<AssetOutage> outages;
    private final ZoneId zone;

    OutageSchedule(List<AbstractLoad> buildings, List<PowerSource> generators, Battery battery,
                   List<AssetOutage> outages, ZoneId zone) {
        this.outages = List.copyOf(outages);
        this.zone = Objects.requireNonNull(zone);
        for (var building : buildings) {
            building.roofPv().ifPresentOrElse(
                    pv -> targets.put(building.id(), new Target(pv.state(), pv::setState)),
                    () -> targets.put(building.id(), new Target(AssetState.RUNNING, state -> { })));
        }
        for (var source : generators) {
            if (source instanceof AbstractGenerator generator) {
                targets.put(source.id(), new Target(generator.state(), generator::setState));
            }
        }
        if (battery != null) targets.put(battery.id(), new Target(battery.assetState(), battery::setState));
        for (var outage : outages) {
            if (!targets.containsKey(outage.assetId())) {
                throw new IllegalArgumentException("Nieznany lub niewyłączalny zasób: " + outage.assetId());
            }
        }
    }

    void apply(Instant instant) {
        var localTime = instant.atZone(zone).toLocalTime();
        var failed = new HashSet<String>();
        for (var outage : outages) {
            if (outage.isActiveAt(localTime)) failed.add(outage.assetId());
        }
        targets.forEach((id, target) -> target.setter().accept(
                failed.contains(id) ? AssetState.FAILED : target.initial()));
    }

    void reset() {
        targets.values().forEach(target -> target.setter().accept(target.initial()));
    }
}
