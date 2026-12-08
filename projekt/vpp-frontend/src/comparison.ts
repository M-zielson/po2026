import { toChartSeries } from './chartData'
import { formatKw, formatKwh, formatPercent, formatPln } from './format'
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

/** Długość kroku z zapisu ISO-8601 (PT15M, PT1H) w godzinach. */
export function stepHours(duration: string): number {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(duration)
  if (!match) throw new Error(`Nieobsługiwana długość kroku: ${duration}`)
  const [, h = '0', m = '0', s = '0'] = match
  return Number(h) + Number(m) / 60 + Number(s) / 3600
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

/** Różnica ze znakiem: „+14,11 zł”, „−3,2 kWh”, „±0,00 zł”. */
function signed(value: number, format: (abs: number) => string, tie: number): string {
  if (Math.abs(value) < tie) return `±${format(0)}`
  return `${value > 0 ? '+' : '−'}${format(Math.abs(value))}`
}

export function comparisonRows(response: ComparisonResponse): ComparisonRow[] {
  const r = response.ruleBased.metrics
  const p = response.priceBased.metrics
  const c = response.comparison
  const pp = (fraction: number) => `${(100 * fraction).toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} pp`
  return [
    {
      label: 'Koszt dnia', rule: formatPln(r.netCostPln), price: formatPln(p.netCostPln),
      difference: signed(c.netCostDifferencePln, formatPln, 0.005),
      better: better(r.netCostPln, p.netCostPln, 'lower', 0.005),
    },
    {
      label: 'Koszt z korektą o magazyn', rule: formatPln(c.ruleAdjustedCostPln), price: formatPln(c.priceAdjustedCostPln),
      difference: signed(c.adjustedCostDifferencePln, formatPln, 0.005), better: c.cheaper,
      hint: 'koszt dnia − energia w magazynie na koniec doby × średnia cena doby',
    },
    {
      label: 'Import z sieci', rule: formatKwh(r.importKwh), price: formatKwh(p.importKwh),
      difference: signed(c.importDifferenceKwh, formatKwh, 0.05), better: better(r.importKwh, p.importKwh, 'lower', 0.05),
    },
    {
      label: 'Eksport do sieci', rule: formatKwh(r.exportKwh), price: formatKwh(p.exportKwh),
      difference: signed(c.exportDifferenceKwh, formatKwh, 0.05), better: null,
    },
    {
      label: 'Samowystarczalność', rule: formatPercent(r.selfSufficiency), price: formatPercent(p.selfSufficiency),
      difference: c.selfSufficiencyDifference === null ? '—' : signed(c.selfSufficiencyDifference, pp, 0.0005),
      better: better(r.selfSufficiency, p.selfSufficiency, 'higher', 0.0005),
    },
    {
      label: 'Szczyt importu', rule: formatKw(r.peakImportKw), price: formatKw(p.peakImportKw),
      difference: signed(c.peakImportDifferenceKw, formatKw, 0.05), better: better(r.peakImportKw, p.peakImportKw, 'lower', 0.05),
    },
    {
      label: 'Magazyn na koniec doby', rule: formatKwh(c.ruleFinalSocKwh), price: formatKwh(c.priceFinalSocKwh),
      difference: signed(c.finalSocDifferenceKwh, formatKwh, 0.05), better: null,
    },
  ]
}

export const STRATEGY_LABEL: Record<StrategyType, string> = { RULE_BASED: 'regułowa', PRICE_BASED: 'cenowa' }

/** Co robi strategia, jednym zdaniem pod przełącznikiem. Progi cenowe to PriceThresholds z vpp-engine. */
export const STRATEGY_HINT: Record<StrategyType, string> = {
  RULE_BASED: 'Ładuje magazyn nadwyżką produkcji i oddaje ją, gdy produkcji brakuje.',
  PRICE_BASED: 'Ładuje magazyn poniżej 0,50 zł/kWh, rozładowuje powyżej 0,90 zł/kWh. Pomiędzy działa jak regułowa.',
}

/** Werdykt pod tabelą, np. „Po korekcie o magazyn taniej wychodzi strategia cenowa – o 41,62 zł.” */
export function verdict(response: ComparisonResponse): string {
  const c = response.comparison
  if (c.cheaper === null) return 'Po korekcie o magazyn obie strategie kosztują tyle samo.'
  return `Po korekcie o magazyn taniej wychodzi strategia ${STRATEGY_LABEL[c.cheaper]} – o ${formatPln(Math.abs(c.adjustedCostDifferencePln))}.`
}
