import type { EventType, SimulationEvent, StepResult } from './types'

/** Wiersz dziennika w panelu: zdarzenie, numer jego kwadransu i godzina do wyświetlenia. */
export interface EventRow {
  event: SimulationEvent
  /** Indeks kwadransu w result.steps; -1, gdy zdarzenie nie pasuje do żadnego kroku. */
  index: number
  /** Godzina lokalna z etykiet wykresów (poprawna także w dni zmiany czasu). */
  label: string
}

/**
 * Łączy zdarzenia z kwadransami: czas zdarzenia to początek kroku, więc szukamy kroku o tym samym czasie.
 * Godzinę bierzemy z etykiet panelu, żeby zgadzała się z osią wykresów i paskiem czasu.
 */
export function eventRows(events: SimulationEvent[], steps: StepResult[], labels: string[]): EventRow[] {
  const indexByTime = new Map(steps.map((step, i) => [Date.parse(step.time), i]))
  return events.map(event => {
    const index = indexByTime.get(Date.parse(event.time)) ?? -1
    return { event, index, label: labels[index] ?? event.time.slice(11, 16) }
  })
}

/**
 * Kropka zdarzenia: kolor energii z palette.ts, a dwa zdarzenia tej samej energii różni wypełnienie
 * (np. magazyn pełny – pełna kropka, rozładowany – sam obrys).
 */
export const EVENT_MARK: Record<EventType, { energy: 'battery' | 'import' | 'export'; ring: boolean }> = {
  BATTERY_FULL: { energy: 'battery', ring: false },
  BATTERY_EMPTY: { energy: 'battery', ring: true },
  GRID_IMPORT_START: { energy: 'import', ring: false },
  PEAK_IMPORT: { energy: 'import', ring: true },
  GRID_EXPORT_START: { energy: 'export', ring: false },
  EXPORT_LIMIT: { energy: 'export', ring: true },
}
