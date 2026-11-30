import { describe, expect, it } from 'vitest'
import { initialResult, updateResult } from './simulationSession'
import type { SimulationResponse, StepResult } from './types'

// Reduktor używa wyłącznie liczby kroków. Wartości pomiarów testuje chartData.test.ts.
function responseWithSteps(count: number) {
  return { result: { steps: Array<StepResult>(count) } } as SimulationResponse
}

describe('wspólny wynik panelu i makiety', () => {
  it.each([92, 96, 100])('pozwala wybrać ostatni z %i kwadransów', count => {
    const response = responseWithSteps(count)
    const state = updateResult(initialResult, { type: 'success', response })
    const selected = updateResult(state, { type: 'select', index: count - 1 })
    expect(selected.index).toBe(count - 1)
    expect(selected.response).toBe(response)
    expect(updateResult(selected, { type: 'select', index: count })).toBe(selected)
  })

  it('zachowuje poprzedni kwadrans podczas obliczeń i po błędzie, a po sukcesie wybiera pierwszy', () => {
    const previous = responseWithSteps(100)
    const selected = { ...initialResult, response: previous, index: 99 }
    const pending = updateResult(selected, { type: 'start' })
    expect(pending).toEqual({ ...selected, loading: true })
    const failed = updateResult(pending, { type: 'failure', error: 'Brak pogody' })
    expect(failed).toEqual({ ...selected, error: 'Brak pogody' })
    const retry = updateResult(failed, { type: 'start' })
    expect(retry.error).toBeNull()
    const next = responseWithSteps(92)
    expect(updateResult(retry, { type: 'success', response: next })).toEqual({ ...initialResult, response: next })
  })
})
