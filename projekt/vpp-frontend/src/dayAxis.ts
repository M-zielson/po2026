import type { ChartSeries } from './chartData'
import type { EventRow } from './eventLog'

/**
 * Oś doby bez Reacta: skale, kształty linii, godziny i zamiana pozycji myszy na kwadrans.
 *
 * Rysunek wiersza ma szerokość równą liczbie kwadransów (92, 96 albo 100) i wysokość w pikselach, a CSS rozciąga
 * go na szerokość strony. Kwadrans i zajmuje miejsce od i do i + 1, a jego wartość leży w środku.
 */

/** Ciąg kwadransów od first do last włącznie. */
export interface Run {
  first: number
  last: number
}

/** Najdłuższe ciągi kwadransów spełniających warunek. */
export function runsWhere(count: number, matches: (index: number) => boolean): Run[] {
  const runs: Run[] = []
  for (let i = 0; i < count; i++) {
    if (!matches(i)) continue
    const current = runs.at(-1)
    if (current && current.last === i - 1) current.last = i
    else runs.push({ first: i, last: i })
  }
  return runs
}

// ---------- skale ----------

const POWER_STEP_KW = 50
const PRICE_STEP_PLN = 0.25

/** Zakresy wierszy z mocą [kW]: największa produkcja lub zużycie, import i eksport, w górę do 50 kW. */
export interface PowerRange {
  powerKw: number
  importKw: number
  exportKw: number
}

/**
 * Zakres obejmuje też dobę domyślną. Dzięki temu po awarii albo limicie widać, że krzywa spada,
 * a nie że skala dopasowała się do mniejszych wartości.
 */
export function powerRange(days: ChartSeries[]): PowerRange {
  const top = (...series: ((day: ChartSeries) => number[])[]) =>
    roundUp(Math.max(1, ...days.flatMap(day => series.flatMap(values => values(day)))), POWER_STEP_KW)
  return {
    powerKw: top(day => day.productionKw, day => day.consumptionKw),
    importKw: top(day => day.importKw),
    exportKw: top(day => day.exportKw),
  }
}

/** Zakres ceny [zł/kWh] zawsze z zerem, bo to ono oddziela zarabianie na eksporcie od dopłacania. */
export function priceRange(prices: number[]): { min: number; max: number } {
  return {
    // „+ 0” zamienia −0 na 0
    min: -roundUp(Math.max(0, ...prices.map(price => -price)), PRICE_STEP_PLN) + 0,
    max: roundUp(Math.max(PRICE_STEP_PLN, ...prices), PRICE_STEP_PLN),
  }
}

function roundUp(value: number, step: number): number {
  // Poprawka na ułamki dwójkowe: 0,75 / 0,25 nie może dać 3,0000001.
  return Math.ceil(value / step - 1e-9) * step
}

/** Wartości z podpisem na skali mocy: co 100 kW, a w niskim wierszu sam jego koniec. */
export function powerTicks(maxKw: number): number[] {
  if (maxKw < 100) return [maxKw]
  return Array.from({ length: Math.floor(maxKw / 100) }, (_, i) => 100 * (i + 1))
}

/**
 * Wartości z podpisem na skali kosztu [zł]: okrągłe, najwyżej pięć odstępów. Zero jest zawsze, a pierwsza i ostatnia
 * wartość obejmują cały koszt, także ujemny (osiedle zarabia na eksporcie).
 */
export function costTicks(costs: number[]): number[] {
  const low = Math.min(0, ...costs)
  const high = Math.max(0, ...costs)
  const span = Math.max(high - low, 1)
  const power = 10 ** Math.floor(Math.log10(span / 4))
  const step = power * ([1, 2, 5].find(factor => span / (power * factor) <= 4) ?? 10)
  const first = -roundUp(-low, step) / step
  const last = Math.max(roundUp(high, step) / step, first + 1)
  return Array.from({ length: Math.round(last - first) + 1 }, (_, i) => (Math.round(first) + i) * step)
}

// ---------- kształty ----------

type Scale = (value: number) => number

const round = (value: number) => Math.round(value * 10) / 10

/** Linia przez środki kwadransów, dociągnięta do początku i końca doby. */
export function linePath(values: number[], y: Scale): string {
  if (values.length === 0) return ''
  const points = values.map((value, i) => `${i + 0.5} ${round(y(value))}`)
  return `M0 ${round(y(values[0]))}L${points.join('L')}L${values.length} ${round(y(values[values.length - 1]))}`
}

/** Pole między linią a zerem. */
export function areaPath(values: number[], y: Scale): string {
  return values.length === 0 ? '' : `${linePath(values, y)}V${round(y(0))}H0Z`
}

/** Linia schodkowa: cena jest stała przez cały kwadrans. */
export function stepPath(values: number[], y: Scale): string {
  if (values.length === 0) return ''
  return `M0 ${round(y(values[0]))}${values.map((value, i) => `V${round(y(value))}H${i + 1}`).join('')}`
}

/** Pole między schodkami a zerem. */
export function stepAreaPath(values: number[], y: Scale): string {
  return values.length === 0 ? '' : `${stepPath(values, y)}V${round(y(0))}H0Z`
}

// ---------- czas ----------

export interface HourTick {
  /** Pozycja na osi: początek kwadransa, a dla końca doby liczba kwadransów. */
  position: number
  label: string
}

/** Pełne godziny co everyHours, z końcem doby; w dni zmiany czasu odstępy są takie jak w rzeczywistości. */
export function hourTicks(labels: string[], everyHours: number): HourTick[] {
  const ticks = labels.flatMap((label, position) =>
    // powtórzona godzina ma dopisek „(2)”, więc podpis dostaje tylko pierwsza
    /^\d\d:00$/.test(label) && Number(label.slice(0, 2)) % everyHours === 0 ? [{ position, label }] : [])
  return [...ticks, { position: labels.length, label: '24:00' }]
}

/** Kwadrans pod wskaźnikiem; fraction to położenie na osi od 0 do 1 (poza osią – najbliższy kwadrans). */
export function stepAt(fraction: number, count: number): number {
  return Math.min(Math.max(Math.floor(fraction * count), 0), count - 1)
}

/** Co robi naciśnięty wskaźnik: samo dotknięcie, przesuwanie czasu czy przewijanie strony palcem. */
export type Gesture = 'tap' | 'drag' | 'scroll'

/** Tyle pikseli palec może drgnąć podczas zwykłego dotknięcia. */
const TAP_SLOP_PX = 8

/**
 * Gest po przesunięciu o dx, dy od miejsca dotknięcia. Rozstrzyga go pierwszy wyraźny ruch: w poziomie przesuwa
 * czas, w pionie przewija stronę i nie może przy okazji zmienić godziny.
 */
export function nextGesture(gesture: Gesture, dx: number, dy: number): Gesture {
  if (gesture !== 'tap' || Math.max(Math.abs(dx), Math.abs(dy)) < TAP_SLOP_PX) return gesture
  return Math.abs(dx) > Math.abs(dy) ? 'drag' : 'scroll'
}

/** Kwadrans po naciśnięciu klawisza: strzałki o kwadrans, Page Up i Page Down o godzinę; null = inny klawisz. */
export function stepAfterKey(key: string, index: number, count: number): number | null {
  const to = (next: number) => Math.min(Math.max(next, 0), count - 1)
  switch (key) {
    case 'ArrowRight': case 'ArrowUp': return to(index + 1)
    case 'ArrowLeft': case 'ArrowDown': return to(index - 1)
    case 'PageUp': return to(index + 4)
    case 'PageDown': return to(index - 4)
    case 'Home': return 0
    case 'End': return count - 1
    default: return null
  }
}

// ---------- zdarzenia ----------

export interface PlacedEvent {
  row: EventRow
  /** Piętro kropki; zdarzenia bliżej niż minGap kwadransów stoją jedno nad drugim. */
  lane: number
}

export function placeEvents(rows: EventRow[], minGap: number): PlacedEvent[] {
  const lastInLane: number[] = []
  return rows.filter(row => row.index >= 0).map(row => {
    const free = lastInLane.findIndex(last => row.index - last >= minGap)
    const lane = free >= 0 ? free : lastInLane.length
    lastInLane[lane] = row.index
    return { row, lane }
  })
}

/** Ostatnie zdarzenia do podanego kwadransa włącznie (kilka, jeśli wypadły w tej samej chwili). */
export function latestEvents(rows: EventRow[], index: number): EventRow[] {
  const latest = Math.max(-1, ...rows.map(row => row.index).filter(i => i <= index))
  return latest < 0 ? [] : rows.filter(row => row.index === latest)
}
