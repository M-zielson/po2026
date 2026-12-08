import { stepHours } from './comparison'
import { formatKwh, formatPln } from './format'
import { clearSettings } from './operatorSettings'
import type { SimulationRequest, SimulationResponse } from './types'

/**
 * Co zmieniły ustawienia operatora: różnica między pokazaną dobą a tą samą dobą z ustawieniami domyślnymi
 * (strategia regułowa, automat, bez awarii i limitu). Czyste funkcje bez Reacta.
 */

/** Ta sama doba, pogoda i ceny, ale z ustawieniami domyślnymi. */
export function defaultDay(request: SimulationRequest): SimulationRequest {
  return { ...clearSettings(request), strategy: 'RULE_BASED' }
}

export function isDefaultDay({ result: { settings } }: SimulationResponse): boolean {
  return settings.strategy === 'RULE_BASED' && settings.batteryMode === 'AUTO' &&
    settings.outages.length === 0 && settings.exportLimitKw === null
}

/**
 * Czy obie doby mają te same kwadranse, pogodę i ceny. Samo zapytanie nie wystarczy: prognoza na dziś
 * może się zmienić między obliczeniami, a ceny RCE mogą zostać zastąpione syntetycznymi.
 */
export function sameConditions(a: SimulationResponse, b: SimulationResponse): boolean {
  const conditions = ({ result }: SimulationResponse) => JSON.stringify(result.steps.map(step => step.conditions))
  return conditions(a) === conditions(b)
}

export interface DayChange {
  cost: string
  importKwh: string
  exportKwh: string
  selfSufficiency: string
  /** Skąd różnica w koszcie; null, gdy z liczb nie wynika jedna przyczyna. */
  reason: string | null
}

/** Mniejszych różnic nie widać na kartach. */
const SAME_PLN = 0.005
const SAME_KWH = 0.05
const SAME_FRACTION = 0.0005
/** Przyczyna musi odpowiadać za co najmniej tę część zmiany. */
const MAIN_SHARE = 0.8

/** Różnica do doby domyślnej; null, gdy nie ma z czym porównać albo pokazana doba sama jest domyślna. */
export function dayChange(base: SimulationResponse | null, shown: SimulationResponse): DayChange | null {
  if (!base || isDefaultDay(shown) || !sameConditions(base, shown)) return null
  const before = base.metrics
  const after = shown.metrics
  const cost = after.netCostPln - before.netCostPln
  return {
    cost: Math.abs(cost) < SAME_PLN ? 'tyle samo co przy ustawieniach domyślnych'
      : `${formatPln(Math.abs(cost))} ${cost < 0 ? 'taniej' : 'drożej'} niż przy ustawieniach domyślnych`,
    importKwh: moreOrLess(after.importKwh - before.importKwh, formatKwh, SAME_KWH),
    exportKwh: moreOrLess(after.exportKwh - before.exportKwh, formatKwh, SAME_KWH),
    selfSufficiency: before.selfSufficiency === null || after.selfSufficiency === null ? ''
      : moreOrLess(after.selfSufficiency - before.selfSufficiency, formatPoints, SAME_FRACTION),
    reason: reason(base, shown),
  }
}

/** „o 113,0 kWh mniej”, „bez zmian”. */
function moreOrLess(difference: number, format: (value: number) => string, same: number): string {
  if (Math.abs(difference) < same) return 'bez zmian'
  return `o ${format(Math.abs(difference))} ${difference > 0 ? 'więcej' : 'mniej'}`
}

function formatPoints(fraction: number): string {
  return `${(100 * fraction).toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} pp`
}

function reason(base: SimulationResponse, shown: SimulationResponse): string | null {
  const sentences = [costReason(base, shown), storedEnergy(base, shown)].filter(sentence => sentence !== null)
  return sentences.length ? sentences.join(' ') : null
}

/** Energia, która została w magazynie: doba zapłaciła za prąd, z którego skorzysta dopiero następna. */
function storedEnergy(base: SimulationResponse, shown: SimulationResponse): string | null {
  const finalSoc = ({ result }: SimulationResponse) => result.steps.at(-1)?.batterySocKwh ?? 0
  const difference = finalSoc(shown) - finalSoc(base)
  return Math.abs(difference) < 1 ? null
    : `Na koniec doby w magazynie zostaje ${moreOrLess(difference, formatKwh, SAME_KWH)}.`
}

/** Koszt dnia = koszt importu − przychód z eksportu, więc przyczyny szukamy w tej części, która przeważa. */
function costReason(base: SimulationResponse, shown: SimulationResponse): string | null {
  const importPln = shown.metrics.importCostPln - base.metrics.importCostPln
  const exportPln = base.metrics.exportRevenuePln - shown.metrics.exportRevenuePln
  if (Math.abs(importPln + exportPln) < SAME_PLN) return null
  const main = MAIN_SHARE * (Math.abs(importPln) + Math.abs(exportPln))
  const because = Math.abs(importPln) >= main ? importReason(base, shown, importPln)
    : Math.abs(exportPln) >= main ? exportReason(base, shown, exportPln) : null
  return because && `${importPln + exportPln < 0 ? 'Taniej' : 'Drożej'}, bo ${because}`
}

function importReason(base: SimulationResponse, shown: SimulationResponse, costPln: number): string | null {
  const kwh = shown.metrics.importKwh - base.metrics.importKwh
  const hours = costPln < 0 ? 'tańszych' : 'droższych'
  if (Math.abs(kwh) < SAME_KWH) return `osiedle kupuje tyle samo prądu, ale w ${hours} godzinach.`
  const amount = moreOrLess(kwh, formatKwh, SAME_KWH)
  // Mniej prądu za więcej pieniędzy (albo odwrotnie): zmieniły się godziny zakupu, nie tylko ilość.
  if (kwh > 0 !== costPln > 0) return `osiedle kupuje z sieci ${amount}, ale w ${hours} godzinach.`
  // Ilość musi tłumaczyć zmianę kosztu: 1 kWh więcej nie wyjaśnia 30 zł.
  const averagePrice = base.metrics.importKwh > 0 ? base.metrics.importCostPln / base.metrics.importKwh : null
  if (averagePrice !== null && kwh * averagePrice / costPln < MAIN_SHARE) return null
  return `osiedle kupuje z sieci ${amount}.`
}

/** costPln > 0: eksport przynosi mniej niż w dobie domyślnej. */
function exportReason(base: SimulationResponse, shown: SimulationResponse, costPln: number): string | null {
  let negativeKwh = 0
  let negativePln = 0
  shown.result.steps.forEach((step, i) => {
    const price = step.conditions.pricePlnPerKwh
    if (price >= 0) return
    const kwh = (Math.max(-step.gridKw, 0) - Math.max(-base.result.steps[i].gridKw, 0)) * stepHours(step.step)
    negativeKwh += kwh
    negativePln -= kwh * price
  })
  if (negativePln / costPln >= MAIN_SHARE && negativeKwh > 0 === costPln > 0) {
    return `gdy cena jest ujemna i za oddany prąd się dopłaca, osiedle oddaje go ${moreOrLess(negativeKwh, formatKwh, SAME_KWH)}.`
  }
  const kwh = shown.metrics.exportKwh - base.metrics.exportKwh
  if (Math.abs(kwh) < SAME_KWH) return `osiedle oddaje tyle samo prądu, ale w ${costPln < 0 ? 'droższych' : 'tańszych'} godzinach.`
  if (kwh > 0 === costPln > 0) return null
  return `osiedle oddaje do sieci ${moreOrLess(kwh, formatKwh, SAME_KWH)}, więc ${kwh > 0 ? 'więcej' : 'mniej'} na tym zarabia.`
}
