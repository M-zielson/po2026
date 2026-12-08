import { stepHours, toChartSeries } from './chartData'
import { dayChange } from './dayChange'
import { formatKwh, formatNumber, formatPln, formatPrice } from './format'
import type { ComparisonResponse, StepResult, StrategyType } from './types'

/**
 * Dane zakładki „Porównanie strategii” wyliczone z odpowiedzi /api/compare – czyste funkcje bez Reacta.
 * Różnice zawsze jako cenowa − regułowa.
 */

/**
 * Koszt doby narastająco [zł]: po każdym kroku suma (import − eksport) × czas kroku × cena.
 * Ostatnia wartość to koszt dnia z metryk (serwer sprzedaje eksport po cenie zakupu).
 */
export function cumulativeCostPln(steps: StepResult[]): number[] {
  let total = 0
  return steps.map(step => {
    const hours = stepHours(step.step)
    total += step.gridKw * hours * step.conditions.pricePlnPerKwh
    return total
  })
}

export interface ComparisonSeries {
  labels: string[]
  ruleCostPln: number[]
  priceCostPln: number[]
  ruleSocKwh: number[]
  priceSocKwh: number[]
  pricePlnPerKwh: number[]
}

export function toComparisonSeries(response: ComparisonResponse): ComparisonSeries {
  const rule = toChartSeries(response.ruleBased.result)
  const price = toChartSeries(response.priceBased.result)
  return {
    labels: rule.labels,
    ruleCostPln: cumulativeCostPln(response.ruleBased.result.steps),
    priceCostPln: cumulativeCostPln(response.priceBased.result.steps),
    ruleSocKwh: rule.socKwh,
    priceSocKwh: price.socKwh,
    pricePlnPerKwh: rule.pricePlnPerKwh,
  }
}

/** Wiersz tabeli: wartości obu strategii, różnica i która wypadła lepiej (null = bez oceny lub remis). */
export interface ComparisonRow {
  label: string
  /** Jednostka przy nazwie wiersza, a nie przy każdej liczbie: tabela mieści się wtedy na telefonie. */
  unit: string
  rule: string
  price: string
  difference: string
  better: StrategyType | null
  hint?: string
}

/** Lepsza strategia według wartości: 'lower' – mniej znaczy lepiej, 'higher' – więcej znaczy lepiej. */
function better(rule: number | null, price: number | null, goal: 'lower' | 'higher', tie: number): StrategyType | null {
  if (rule === null || price === null || Math.abs(price - rule) < tie) return null
  const priceWins = goal === 'lower' ? price < rule : price > rule
  return priceWins ? 'PRICE_BASED' : 'RULE_BASED'
}

/** Różnica ze znakiem: „+14,11”, „−3,2”, a bez różnicy „0,0”. */
function signed(value: number, digits: number): string {
  const text = formatNumber(Math.abs(value), digits)
  return text === formatNumber(0, digits) ? text : `${value > 0 ? '+' : '−'}${text}`
}

/** Mniejszej różnicy w magazynie nie widać po zaokrągleniu, więc korekta kosztu nic by nie zmieniła. */
const SAME_KWH = 0.05

/** Czy strategie kończą dobę z inną ilością energii w magazynie; dopiero wtedy koszt wymaga korekty. */
function storesDifferently(response: ComparisonResponse): boolean {
  return Math.abs(response.comparison.finalSocDifferenceKwh) >= SAME_KWH
}

export function comparisonRows(response: ComparisonResponse): ComparisonRow[] {
  const r = response.ruleBased.metrics
  const p = response.priceBased.metrics
  const c = response.comparison
  const percent = (fraction: number | null) => fraction === null ? '—' : formatNumber(100 * fraction, 1)
  const energy = (value: number) => formatNumber(value, 1)
  const money = (value: number) => formatNumber(value, 2)
  const stored = storesDifferently(response)
  return [
    {
      label: 'Koszt dnia', unit: 'zł', rule: money(r.netCostPln), price: money(p.netCostPln),
      difference: signed(c.netCostDifferencePln, 2),
      // Gdy w magazynie zostaje różna ilość energii, o wyniku rozstrzyga dopiero koszt z korektą.
      better: stored ? null : better(r.netCostPln, p.netCostPln, 'lower', 0.005),
    },
    ...stored ? [{
      label: 'Koszt z korektą o magazyn', unit: 'zł', rule: money(c.ruleAdjustedCostPln), price: money(c.priceAdjustedCostPln),
      difference: signed(c.adjustedCostDifferencePln, 2), better: c.cheaper,
      hint: 'koszt dnia minus wartość energii, która została w magazynie',
    }, {
      label: 'Magazyn na koniec doby', unit: 'kWh', rule: energy(c.ruleFinalSocKwh), price: energy(c.priceFinalSocKwh),
      difference: signed(c.finalSocDifferenceKwh, 1), better: null,
    }] : [],
    {
      label: 'Import z sieci', unit: 'kWh', rule: energy(r.importKwh), price: energy(p.importKwh),
      difference: signed(c.importDifferenceKwh, 1), better: better(r.importKwh, p.importKwh, 'lower', 0.05),
    },
    {
      label: 'Eksport do sieci', unit: 'kWh', rule: energy(r.exportKwh), price: energy(p.exportKwh),
      difference: signed(c.exportDifferenceKwh, 1), better: null,
    },
    {
      label: 'Samowystarczalność', unit: '%', rule: percent(r.selfSufficiency), price: percent(p.selfSufficiency),
      difference: c.selfSufficiencyDifference === null ? '—' : `${signed(100 * c.selfSufficiencyDifference, 1)} pp`,
      better: better(r.selfSufficiency, p.selfSufficiency, 'higher', 0.0005),
    },
    {
      label: 'Szczyt importu', unit: 'kW', rule: energy(r.peakImportKw), price: energy(p.peakImportKw),
      difference: signed(c.peakImportDifferenceKw, 1), better: better(r.peakImportKw, p.peakImportKw, 'lower', 0.05),
    },
  ]
}

export const STRATEGY_LABEL: Record<StrategyType, string> = { RULE_BASED: 'regułowa', PRICE_BASED: 'cenowa' }

/** Co robi strategia, jednym zdaniem pod przełącznikiem. Progi cenowe to PriceThresholds z vpp-engine. */
export const STRATEGY_HINT: Record<StrategyType, string> = {
  RULE_BASED: 'Ładuje magazyn nadwyżką produkcji i oddaje ją, gdy produkcji brakuje.',
  PRICE_BASED: 'Ładuje magazyn poniżej 0,50 zł/kWh, rozładowuje powyżej 0,90 zł/kWh. Pomiędzy działa jak regułowa.',
}

export interface Verdict {
  /** Tańsza strategia; null = obie kosztują tyle samo. */
  cheaper: StrategyType | null
  /** Np. „88,17 zł taniej niż cenowa”. */
  difference: string
  /** Skąd różnica; null, gdy z liczb nie wynika jedna przyczyna. */
  reason: string | null
}

/** Która strategia wychodzi taniej, o ile i dlaczego. Rozstrzyga koszt z korektą o magazyn. */
export function verdict(response: ComparisonResponse): Verdict {
  const c = response.comparison
  const stored = storesDifferently(response)
  const other = c.cheaper === 'RULE_BASED' ? 'PRICE_BASED' : 'RULE_BASED'
  return {
    cheaper: c.cheaper,
    difference: c.cheaper === null ? 'obie strategie kosztują tyle samo'
      : `${formatPln(Math.abs(c.adjustedCostDifferencePln))} taniej niż ${STRATEGY_LABEL[other]}${stored ? ', po korekcie o magazyn' : ''}`,
    reason: stored ? storedReason(response) : costReason(response),
  }
}

function storedReason({ comparison: c }: ComparisonResponse): string {
  return `Na koniec doby w magazynie zostaje ${formatKwh(c.ruleFinalSocKwh)} (regułowa) i ${formatKwh(c.priceFinalSocKwh)} (cenowa). ` +
    `Ten prąd przyda się następnego dnia, więc odejmujemy od kosztu jego wartość po średniej cenie doby: ${formatPrice(c.averagePricePlnPerKwh)}.`
}

/** Przyczyna z dayChange („Drożej, bo…”) opisuje dobę cenową na tle regułowej, więc mówi, której strategii dotyczy. */
function costReason({ ruleBased, priceBased }: ComparisonResponse): string | null {
  const reason = dayChange(ruleBased, priceBased)?.reason
  return reason ? `Cenowa wychodzi ${reason[0].toLowerCase()}${reason.slice(1)}` : null
}
