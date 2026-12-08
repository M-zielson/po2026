import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './api'
import { calculateComparison } from './comparisonSession'
import { CHANGE_DELAY_MS } from './simulationSession'
import type { ComparisonResponse, SimulationRequest } from './types'

const request: SimulationRequest = { date: '2025-06-21', outages: [], exportLimitKw: null }
const response = { comparison: { cheaper: 'RULE_BASED' } } as ComparisonResponse

/** Udawany serwer: odpowiada po 100 ms i zapamiętuje zapytania z ich sygnałami. */
function server(answer: () => ComparisonResponse = () => response) {
  const calls: { body: SimulationRequest; signal?: AbortSignal }[] = []
  const compareFn = async (body: SimulationRequest, _fetch?: unknown, signal?: AbortSignal) => {
    calls.push({ body, signal })
    await new Promise(resolve => setTimeout(resolve, 100))
    return answer()
  }
  return { calls, compareFn }
}

describe('liczenie porównania', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('czeka na koniec zmian i liczy tylko ostatnie ustawienia', async () => {
    const { calls, compareFn } = server()
    const onDone = vi.fn()
    calculateComparison({ ...request, exportLimitKw: 50 }, CHANGE_DELAY_MS, onDone, compareFn)()
    calculateComparison({ ...request, exportLimitKw: 100 }, CHANGE_DELAY_MS, onDone, compareFn)
    await vi.runAllTimersAsync()
    expect(calls.map(call => call.body.exportLimitKw)).toEqual([100])
    expect(onDone.mock.calls).toEqual([[{ response }]])
  })

  it('przerwane zapytanie dostaje sygnał, a jego spóźniona odpowiedź i błąd nic nie zmieniają', async () => {
    for (const answer of [() => response, () => { throw new Error('przerwane') }]) {
      const { calls, compareFn } = server(answer)
      const onDone = vi.fn()
      const cancel = calculateComparison(request, 0, onDone, compareFn)
      await vi.advanceTimersByTimeAsync(50)
      cancel()
      await vi.runAllTimersAsync()
      expect(calls[0].signal?.aborted).toBe(true)
      expect(onDone).not.toHaveBeenCalled()
    }
  })

  it.each([[400, false], [503, true]])('po błędzie %i ponowna próba: %s', async (status, canRetry) => {
    const { compareFn } = server(() => { throw new ApiError(status, 'Nie udało się') })
    const onDone = vi.fn()
    calculateComparison(request, 0, onDone, compareFn)
    await vi.runAllTimersAsync()
    expect(onDone.mock.calls).toEqual([[{ error: { message: 'Nie udało się', canRetry } }]])
  })
})
