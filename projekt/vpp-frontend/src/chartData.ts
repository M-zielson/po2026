import type { SimulationResult } from './types'

/**
 * Dane osi doby i porównania wyliczone z wyniku symulacji – po jednej wartości na krok doby.
 * Czyste funkcje bez Reacta, więc łatwo je przetestować.
 */
export interface ChartSeries {
  /** Czas lokalny osiedla „HH:mm”; powtórzona godzina przy zmianie czasu dostaje dopisek „(2)”. */
  labels: string[]
  productionKw: number[]
  consumptionKw: number[]
  /** Import z sieci ≥ 0 (z dodatniego gridKw). */
  importKw: number[]
  /** Eksport do sieci ≥ 0 (z ujemnego gridKw). */
  exportKw: number[]
  /** + ładowanie, − rozładowanie magazynu. */
  batteryKw: number[]
  socKwh: number[]
  pricePlnPerKwh: number[]
}

const formatters = new Map<string, Intl.DateTimeFormat>()

/** Czas ISO-8601 (UTC) jako „HH:mm” w strefie osiedla, np. "2025-06-21T10:00:00Z" → "12:00" w Warszawie latem. */
export function localTimeLabel(isoUtc: string, zone: string): string {
  let formatter = formatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('pl-PL', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
    formatters.set(zone, formatter)
  }
  return formatter.format(new Date(isoUtc))
}

/** Etykiety kolejnych kwadransów doby w czasie lokalnym osiedla. */
export function stepLabels({ timeline, steps }: SimulationResult): string[] {
  const seen = new Map<string, number>()
  return steps.map((step) => {
    const label = localTimeLabel(step.time, timeline.zone)
    const count = (seen.get(label) ?? 0) + 1
    seen.set(label, count)
    // 25 października godzina 02:00–03:00 występuje dwa razy – etykiety muszą być rozróżnialne
    return count === 1 ? label : `${label} (${count})`
  })
}

/**
 * Numer kwadransa o tej samej godzinie w innej dobie. Powtórzona godzina („02:15 (2)”) przechodzi w zwykłą,
 * a gdy godziny nie ma (zmiana czasu na letni), bierzemy najbliższą następną.
 */
export function sameLocalTime(labels: string[], label: string): number {
  const exact = labels.indexOf(label)
  if (exact >= 0) return exact
  const time = label.slice(0, 5)
  const next = labels.findIndex(other => other.slice(0, 5) >= time)
  return next >= 0 ? next : Math.max(labels.length - 1, 0)
}

/** Długość kroku z zapisu ISO-8601 (PT15M, PT1H) w godzinach. */
export function stepHours(duration: string): number {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(duration)
  if (!match) throw new Error(`Nieobsługiwana długość kroku: ${duration}`)
  const [, h = '0', m = '0', s = '0'] = match
  return Number(h) + Number(m) / 60 + Number(s) / 3600
}

export function toChartSeries(result: SimulationResult): ChartSeries {
  return {
    labels: stepLabels(result),
    productionKw: result.steps.map((s) => s.productionKw),
    consumptionKw: result.steps.map((s) => s.consumptionKw),
    importKw: result.steps.map((s) => Math.max(s.gridKw, 0)),
    exportKw: result.steps.map((s) => Math.max(-s.gridKw, 0)),
    batteryKw: result.steps.map((s) => s.batteryKw),
    socKwh: result.steps.map((s) => s.batterySocKwh),
    pricePlnPerKwh: result.steps.map((s) => s.conditions.pricePlnPerKwh),
  }
}
