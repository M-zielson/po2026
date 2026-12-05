package pl.agh.po.vpp.data.metrics;

import pl.agh.po.vpp.domain.SimulationResult;
import pl.agh.po.vpp.domain.StrategyType;

/**
 * Porównanie strategii regułowej i cenowej na tej samej dobie (ta sama pogoda i ceny).
 * Różnice liczymy jako <b>cenowa − regułowa</b>: ujemna różnica kosztu = strategia cenowa taniej.
 *
 * <p>Sam koszt dnia bywa mylący, bo strategie kończą dobę z różnym stanem magazynu – energia, która
 * została w magazynie, przyda się następnego dnia. Dlatego liczymy też <b>koszt z korektą o magazyn</b>:
 * koszt dnia minus wartość energii w magazynie na koniec doby, wycenionej po średniej cenie doby.
 * Obie strategie zaczynają z tym samym stanem magazynu, więc na różnicę wpływa tylko stan końcowy.
 *
 * @param averagePricePlnPerKwh     średnia cena energii w dobie (wycena energii w magazynie)
 * @param ruleFinalSocKwh           magazyn na koniec doby, strategia regułowa
 * @param priceFinalSocKwh          magazyn na koniec doby, strategia cenowa
 * @param ruleAdjustedCostPln       koszt dnia z korektą o magazyn, regułowa
 * @param priceAdjustedCostPln      koszt dnia z korektą o magazyn, cenowa
 * @param netCostDifferencePln      różnica kosztu dnia
 * @param adjustedCostDifferencePln różnica kosztu z korektą o magazyn – na tej podstawie wybieramy tańszą
 * @param importDifferenceKwh       różnica energii kupionej z sieci
 * @param exportDifferenceKwh       różnica energii sprzedanej do sieci
 * @param selfSufficiencyDifference różnica samowystarczalności (ułamek); null, gdy którejś nie da się policzyć
 * @param peakImportDifferenceKw    różnica szczytu poboru z sieci
 * @param finalSocDifferenceKwh     różnica stanu magazynu na koniec doby
 * @param cheaper                   tańsza strategia po korekcie o magazyn; null przy remisie (różnica &lt; 1 gr)
 */
public record StrategyComparison(
        double averagePricePlnPerKwh,
        double ruleFinalSocKwh,
        double priceFinalSocKwh,
        double ruleAdjustedCostPln,
        double priceAdjustedCostPln,
        double netCostDifferencePln,
        double adjustedCostDifferencePln,
        double importDifferenceKwh,
        double exportDifferenceKwh,
        Double selfSufficiencyDifference,
        double peakImportDifferenceKw,
        double finalSocDifferenceKwh,
        StrategyType cheaper) {

    /** Różnica kosztu poniżej 1 grosza to remis. */
    static final double TIE_PLN = 0.01;

    /**
     * @param rule       doba policzona strategią regułową
     * @param ruleDay    jej metryki
     * @param price      ta sama doba policzona strategią cenową
     * @param priceDay   jej metryki
     * @throws IllegalArgumentException doby o różnej liczbie kroków albo z różnymi cenami
     */
    public static StrategyComparison between(SimulationResult rule, DayMetrics ruleDay,
                                             SimulationResult price, DayMetrics priceDay) {
        if (rule.steps().size() != price.steps().size()) {
            throw new IllegalArgumentException("Porównujemy tylko tę samą dobę: różna liczba kroków");
        }
        for (int i = 0; i < rule.steps().size(); i++) {
            if (!rule.steps().get(i).conditions().equals(price.steps().get(i).conditions())) {
                throw new IllegalArgumentException("Porównujemy tylko tę samą dobę: inne warunki w kroku " + i);
            }
        }
        double averagePrice = rule.steps().stream()
                .mapToDouble(step -> step.conditions().pricePlnPerKwh()).average().orElse(0);
        double ruleSoc = finalSoc(rule);
        double priceSoc = finalSoc(price);
        double ruleAdjusted = ruleDay.netCostPln() - ruleSoc * averagePrice;
        double priceAdjusted = priceDay.netCostPln() - priceSoc * averagePrice;
        double adjustedDifference = priceAdjusted - ruleAdjusted;
        StrategyType cheaper = Math.abs(adjustedDifference) < TIE_PLN ? null
                : adjustedDifference < 0 ? StrategyType.PRICE_BASED : StrategyType.RULE_BASED;
        Double selfSufficiency = ruleDay.selfSufficiency() == null || priceDay.selfSufficiency() == null
                ? null : priceDay.selfSufficiency() - ruleDay.selfSufficiency();
        return new StrategyComparison(averagePrice, ruleSoc, priceSoc, ruleAdjusted, priceAdjusted,
                priceDay.netCostPln() - ruleDay.netCostPln(), adjustedDifference,
                priceDay.importKwh() - ruleDay.importKwh(), priceDay.exportKwh() - ruleDay.exportKwh(),
                selfSufficiency, priceDay.peakImportKw() - ruleDay.peakImportKw(), priceSoc - ruleSoc, cheaper);
    }

    /** Stan magazynu na koniec ostatniego kroku; doba bez kroków = 0. */
    private static double finalSoc(SimulationResult result) {
        return result.steps().isEmpty() ? 0 : result.steps().getLast().batterySocKwh();
    }
}
