import { describe, expect, it } from 'vitest'
import { initialResult, updateResult } from './simulationSession'
import type { SimulationResponse, StepResult } from './types'

// Reduktor używa wyłącznie liczby kroków. Wartości pomiarów testuje chartData.test.ts.
function responseWithSteps(count: number) {
  return { result: { steps: Array<StepResult>(count) } } as SimulationResponse
}

describe('wspólny wynik panelu i makiety', () => {
  it('ignoruje odtwarzanie bez wyniku, przy pojedynczym kroku i podczas obliczeń', () => {
    expect(updateResult(initialResult, { type: 'togglePlayback' })).toBe(initialResult)
    for (const count of [0, 1]) {
      const state = updateResult(initialResult, { type: 'success', response: responseWithSteps(count) })
      expect(updateResult(state, { type: 'togglePlayback' })).toBe(state)
    }
    const loading = { ...initialResult, response: responseWithSteps(96), loading: true }
    expect(updateResult(loading, { type: 'togglePlayback' })).toBe(loading)
  })

  it.each([92, 96, 100])('odtwarza i zapętla %i kroków, a po pauzie ignoruje spóźniony takt', count => {
    let state = updateResult(initialResult, { type: 'success', response: responseWithSteps(count) })
    state = updateResult({ ...state, index: count - 1 }, { type: 'togglePlayback' })
    state = updateResult(state, { type: 'tick' })
    expect(state.index).toBe(0)
    state = updateResult(state, { type: 'tick' })
    expect(state.index).toBe(1)
    state = updateResult(state, { type: 'togglePlayback' })
    expect(updateResult(state, { type: 'tick' })).toBe(state)
  })

  it('zachowuje prędkość, a ręczny wybór, edycja ustawień i obliczenia zatrzymują zegar', () => {
    const response = responseWithSteps(100)
    let state = updateResult(initialResult, { type: 'success', response })
    state = updateResult(state, { type: 'togglePlayback' })
    state = updateResult(state, { type: 'speed', speed: 16 })
    expect(state.playing).toBe(true)
    const selected = updateResult(state, { type: 'select', index: 99 })
    expect(selected).toMatchObject({ index: 99, playing: false, speed: 16, response })
    expect(updateResult(state, { type: 'pause' }).playing).toBe(false)
    const pending = updateResult(state, { type: 'start' })
    expect(pending.playing).toBe(false)
    expect(updateResult(pending, { type: 'tick' })).toBe(pending)
    const failed = updateResult(pending, { type: 'failure', error: 'Błąd' })
    expect(failed).toMatchObject({ response, playing: false, speed: 16 })
    const next = updateResult(state, { type: 'success', response: responseWithSteps(92) })
    expect(next).toMatchObject({ index: 0, playing: false, speed: 16 })
  })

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
