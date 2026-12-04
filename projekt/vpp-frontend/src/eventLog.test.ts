import { describe, expect, it } from 'vitest'
import { eventRows } from './eventLog'
import type { SimulationEvent, StepResult } from './types'

const steps = ['2025-06-20T22:00:00Z', '2025-06-20T22:15:00Z', '2025-06-20T22:30:00Z']
  .map(time => ({ time }) as StepResult)
const labels = ['00:00', '00:15', '00:30']

const event = (time: string, type: SimulationEvent['type'] = 'BATTERY_EMPTY'): SimulationEvent =>
  ({ time, type, description: 'Magazyn rozładowany' })

describe('dziennik zdarzeń w panelu', () => {
  it('zdarzenie trafia do kwadransu o tym samym czasie i dostaje jego etykietę', () => {
    const rows = eventRows([event('2025-06-20T22:30:00Z')], steps, labels)
    expect(rows).toEqual([{ event: event('2025-06-20T22:30:00Z'), index: 2, label: '00:30' }])
  })

  it('porównuje chwile, nie zapis tekstu (np. z milisekundami)', () => {
    expect(eventRows([event('2025-06-20T22:15:00.000Z')], steps, labels)[0].index).toBe(1)
  })

  it('zdarzenie spoza doby nie wskazuje kwadransu', () => {
    const [row] = eventRows([event('2025-06-21T09:00:00Z')], steps, labels)
    expect(row.index).toBe(-1)
    expect(row.label).toBe('09:00')
  })

  it('kolejność zdarzeń zostaje taka jak z serwera', () => {
    const rows = eventRows([event('2025-06-20T22:15:00Z', 'PEAK_IMPORT'), event('2025-06-20T22:15:00Z')], steps, labels)
    expect(rows.map(row => row.event.type)).toEqual(['PEAK_IMPORT', 'BATTERY_EMPTY'])
  })
})
