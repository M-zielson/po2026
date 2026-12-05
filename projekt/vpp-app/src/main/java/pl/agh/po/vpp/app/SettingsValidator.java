package pl.agh.po.vpp.app;

import pl.agh.po.vpp.domain.AssetConfig;
import pl.agh.po.vpp.domain.AssetOutage;
import pl.agh.po.vpp.domain.AssetType;
import pl.agh.po.vpp.domain.BatteryMode;
import pl.agh.po.vpp.domain.EstateConfig;

import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * Sprawdza ustawienia operatora z zapytania <b>razem z osiedlem</b> – tego nie zrobią same rekordy
 * kontraktu, bo nie znają osiedla. Zbiera wszystkie problemy naraz, zamiast kończyć na pierwszym.
 * <ul>
 *   <li>awaria dotyczy elementu, który istnieje w osiedlu,</li>
 *   <li>nie ma awarii przyłącza sieci – bez sieci osiedle nie zbilansuje doby (praca wyspowa nie jest modelowana),</li>
 *   <li>awarie tego samego elementu nie nachodzą na siebie,</li>
 *   <li>limit eksportu jest skończoną liczbą ≥ 0,</li>
 *   <li>ręczny tryb magazynu wymaga magazynu w osiedlu.</li>
 * </ul>
 * Czy silnik obsługuje już dane ustawienie, sprawdza sam silnik – to inna sprawa niż poprawność.
 */
public final class SettingsValidator {

    private static final int MINUTES_PER_DAY = 24 * 60;

    private final EstateConfig estate;

    public SettingsValidator(EstateConfig estate) {
        if (estate == null) {
            throw new IllegalArgumentException("Wymagane osiedle");
        }
        this.estate = estate;
    }

    /** @return problemy w kolejności pól; pusta lista = ustawienia poprawne */
    public List<RequestProblem> validate(SimulationRequest request) {
        List<RequestProblem> problems = new ArrayList<>();
        checkBatteryMode(request.batteryMode(), problems);
        checkOutages(request.outages(), problems);
        checkExportLimit(request.exportLimitKw(), problems);
        return List.copyOf(problems);
    }

    /** @throws InvalidRequestException gdy są problemy */
    public void requireValid(SimulationRequest request) {
        List<RequestProblem> problems = validate(request);
        if (!problems.isEmpty()) {
            throw new InvalidRequestException(
                    "Niepoprawne ustawienia operatora (" + InvalidRequestException.countProblems(problems.size()) + ")",
                    problems);
        }
    }

    private void checkBatteryMode(BatteryMode mode, List<RequestProblem> problems) {
        if (mode != null && mode != BatteryMode.AUTO && estate.assetsOfType(AssetType.BATTERY).isEmpty()) {
            problems.add(new RequestProblem("batteryMode",
                    "Tryb " + mode + " wymaga magazynu energii, a osiedle go nie ma – użyj AUTO"));
        }
    }

    private void checkOutages(List<AssetOutage> outages, List<RequestProblem> problems) {
        for (int i = 0; i < outages.size(); i++) {
            AssetOutage outage = outages.get(i);
            Optional<AssetConfig> asset = estate.findAsset(outage.assetId());
            if (asset.isEmpty()) {
                problems.add(new RequestProblem("outages[" + i + "].assetId",
                        "Nie ma elementu „" + outage.assetId() + "” – dostępne: " + assetIds()));
                continue;
            }
            if (asset.get().type() == AssetType.GRID) {
                problems.add(new RequestProblem("outages[" + i + "].assetId",
                        "Awaria przyłącza sieci „" + outage.assetId() + "” jest niedozwolona – bez sieci osiedle nie "
                                + "zbilansuje doby (praca wyspowa nie jest modelowana)"));
                continue;
            }
            for (int earlier = 0; earlier < i; earlier++) {
                AssetOutage other = outages.get(earlier);
                if (other.assetId().equals(outage.assetId()) && overlap(other, outage)) {
                    problems.add(new RequestProblem("outages[" + i + "]",
                            "Awaria " + span(outage) + " elementu „" + outage.assetId() + "” nachodzi na awarię "
                                    + span(other) + " z outages[" + earlier + "] – połącz je w jedną"));
                    break;
                }
            }
        }
    }

    private static void checkExportLimit(Double limitKw, List<RequestProblem> problems) {
        if (limitKw == null) {
            return;
        }
        if (!Double.isFinite(limitKw)) {
            problems.add(new RequestProblem("exportLimitKw", "Limit eksportu musi być skończoną liczbą kW"));
        } else if (limitKw < 0) {
            problems.add(new RequestProblem("exportLimitKw",
                    "Limit eksportu nie może być ujemny: " + limitKw + " (0 = bez eksportu, brak pola = bez limitu)"));
        }
    }

    private String assetIds() {
        return estate.assets().stream()
                .filter(asset -> asset.type() != AssetType.GRID)
                .map(AssetConfig::id).collect(Collectors.joining(", "));
    }

    /** Przedziały [od, do) w minutach doby; koniec 00:00 to koniec doby. */
    private static boolean overlap(AssetOutage a, AssetOutage b) {
        return start(a) < end(b) && start(b) < end(a);
    }

    private static int start(AssetOutage outage) {
        return outage.from().toSecondOfDay() / 60;
    }

    private static int end(AssetOutage outage) {
        return outage.to().equals(LocalTime.MIDNIGHT) ? MINUTES_PER_DAY : outage.to().toSecondOfDay() / 60;
    }

    private static String span(AssetOutage outage) {
        String to = outage.to().equals(LocalTime.MIDNIGHT) ? "24:00" : outage.to().toString();
        return outage.from() + "–" + to;
    }
}
