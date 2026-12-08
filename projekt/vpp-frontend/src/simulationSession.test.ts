import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, type simulate } from './api'
import { defaultDay } from './dayChange'
import { calculate, CHANGE_DELAY_MS, defaultRequest, initialResult, updateResult } from './simulationSession'
import { testDay } from './testDays'
import type { SimulationRequest, SimulationResponse } from './types'

const request = defaultRequest
const success = (response: SimulationResponse) => ({ type: 'success', request, response }) as const
const failure = (message: string) => ({ type: 'failure', error: { message, canRetry: true } }) as const
/** Stan po pierwszym wyniku z wybranym kwadransem. */
const shown = (response: SimulationResponse, index = 0) => ({ ...updateResult(initialResult, success(response)), index })

describe('wspólny wynik panelu i makiety', () => {
  it('ignoruje odtwarzanie bez wyniku, przy pojedynczym kroku i podczas obliczeń', () => {
    expect(updateResult(initialResult, { type: 'togglePlayback' })).toBe(initialResult)
    for (const count of [0, 1]) {
      const state = shown(testDay({ count }))
      expect(updateResult(state, { type: 'togglePlayback' })).toBe(state)
    }
    const loading = { ...shown(testDay()), loading: true }
    expect(updateResult(loading, { type: 'togglePlayback' })).toBe(loading)
  })

  it.each([92, 96, 100])('odtwarza i zapętla %i kroków, a po pauzie ignoruje spóźniony takt', count => {
    let state = updateResult(shown(testDay({ count }), count - 1), { type: 'togglePlayback' })
    state = updateResult(state, { type: 'tick' })
    expect(state.index).toBe(0)
    state = updateResult(state, { type: 'tick' })
    expect(state.index).toBe(1)
    state = updateResult(state, { type: 'togglePlayback' })
    expect(updateResult(state, { type: 'tick' })).toBe(state)
  })

  it('zachowuje prędkość, a ręczny wybór i zmiana ustawień zatrzymują zegar', () => {
    const response = testDay()
    let state = updateResult(shown(response), { type: 'togglePlayback' })
    state = updateResult(state, { type: 'speed', speed: 16 })
    expect(state.playing).toBe(true)
    expect(updateResult(state, { type: 'select', index: 95 })).toMatchObject({ index: 95, playing: false, speed: 16, response })
    const pending = updateResult(state, { type: 'start' })
    expect(pending.playing).toBe(false)
    expect(updateResult(pending, { type: 'tick' })).toBe(pending)
    expect(updateResult(pending, failure('Błąd'))).toMatchObject({ response, playing: false, speed: 16 })
    expect(updateResult(state, success(testDay()))).toMatchObject({ playing: false, speed: 16 })
  })

  it.each([92, 96, 100])('pozwala wybrać ostatni z %i kwadransów', count => {
    const state = shown(testDay({ count }))
    const selected = updateResult(state, { type: 'select', index: count - 1 })
    expect(selected.index).toBe(count - 1)
    expect(updateResult(selected, { type: 'select', index: count })).toBe(selected)
  })

  it('po błędzie zostają poprzedni wynik, jego zapytanie i kwadrans', () => {
    const before = shown(testDay(), 48)
    const pending = updateResult(before, { type: 'start' })
    expect(pending).toEqual({ ...before, loading: true })
    const failed = updateResult(pending, failure('Brak pogody'))
    expect(failed).toEqual({ ...before, error: { message: 'Brak pogody', canRetry: true } })
    expect(updateResult(failed, { type: 'start' }).error).toBeNull()
  })

  it('po przeliczeniu zostaje wybrana godzina, także w dni zmiany czasu', () => {
    const spring = testDay({ date: '2025-03-30', count: 92 })
    const autumn = testDay({ date: '2025-10-26', count: 100 })
    const index = (from: SimulationResponse, i: number, to: SimulationResponse) => updateResult(shown(from, i), success(to)).index
    expect(index(testDay(), 48, testDay())).toBe(48)
    // 12:00 wypada o 4 kwadranse wcześniej albo później
    expect(index(testDay(), 48, spring)).toBe(44)
    expect(index(testDay(), 48, autumn)).toBe(52)
    // 02:15 nie ma 30 marca, więc 03:00; powtórzone 02:15 wraca do zwykłego
    expect(index(testDay(), 9, spring)).toBe(8)
    expect(index(autumn, 13, testDay())).toBe(9)
    expect(index(autumn, 13, autumn)).toBe(13)
  })

  it('doba z ustawieniami domyślnymi staje się punktem odniesienia, zmieniona go nie zastępuje', () => {
    const base = testDay()
    const state = updateResult(shown(base), success(testDay({ settings: { exportLimitKw: 0 } })))
    expect(state.baseline).toBe(base)
    const fetched = testDay({ price: () => 1 })
    expect(updateResult(state, { type: 'baseline', response: fetched }).baseline).toBe(fetched)
  })
})

describe('liczenie na żywo', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  /** Serwer, który odpowiada po podanym czasie i nie zważa na przerwanie – jak odpowiedź będąca już w drodze. */
  function server(delayMs = 10, answer = (body: SimulationRequest) =>
    testDay({ settings: { strategy: body.strategy, exportLimitKw: body.exportLimitKw ?? null } })) {
    const requests: SimulationRequest[] = []
    const simulateFn: typeof simulate = async body => {
      requests.push(body)
      await new Promise(resolve => setTimeout(resolve, delayMs))
      return answer(body)
    }
    return { requests, simulateFn }
  }

  it('szybkie zmiany pod rząd wysyłają tylko ostatnie zapytanie', async () => {
    const { requests, simulateFn } = server()
    const dispatch = vi.fn()
    for (const exportLimitKw of [200, 150, 100]) {
      const cancel = calculate({ ...request, exportLimitKw }, testDay(), CHANGE_DELAY_MS, dispatch, simulateFn)
      await vi.advanceTimersByTimeAsync(50)
      if (exportLimitKw !== 100) cancel()
    }
    await vi.runAllTimersAsync()
    expect(requests.map(r => r.exportLimitKw)).toEqual([100])
    expect(dispatch).toHaveBeenCalledOnce()
  })

  it('przerwane zapytanie dostaje sygnał, a jego spóźniona odpowiedź i błąd nic nie zmieniają', async () => {
    for (const answer of [() => testDay(), () => { throw new Error('przerwane') }]) {
      const { simulateFn } = server(1000, answer)
      const dispatch = vi.fn()
      let signal: AbortSignal | undefined
      const cancel = calculate(request, null, 0, dispatch, (body, fetchFn, s) => { signal = s; return simulateFn(body, fetchFn, s) })
      await vi.advanceTimersByTimeAsync(500)
      cancel()
      await vi.runAllTimersAsync()
      expect(signal?.aborted).toBe(true)
      expect(dispatch).not.toHaveBeenCalled()
    }
  })

  it('dobę domyślną dolicza po głównym wyniku i tylko wtedy, gdy jej brakuje', async () => {
    const changed = { ...request, exportLimitKw: 50 }
    const calls = async (body: SimulationRequest, baseline: SimulationResponse | null) => {
      const { requests, simulateFn } = server()
      const dispatch = vi.fn()
      calculate(body, baseline, 0, dispatch, simulateFn)
      await vi.runAllTimersAsync()
      return { requests, actions: dispatch.mock.calls.map(([action]) => action.type) }
    }
    expect(await calls(request, null)).toEqual({ requests: [request], actions: ['success'] })
    expect(await calls(changed, testDay())).toEqual({ requests: [changed], actions: ['success'] })
    const both = { requests: [changed, defaultDay(changed)], actions: ['success', 'baseline'] }
    expect(await calls(changed, null)).toEqual(both)
    // policzona wcześniej doba domyślna miała inne ceny
    expect(await calls(changed, testDay({ price: () => 1 }))).toEqual(both)
  })

  it('błąd doby domyślnej nie psuje głównego wyniku', async () => {
    const { simulateFn } = server(10, body => {
      if (body.exportLimitKw === null) throw new Error('Brak połączenia')
      return testDay({ settings: { exportLimitKw: 50 } })
    })
    const dispatch = vi.fn()
    calculate({ ...request, exportLimitKw: 50 }, null, 0, dispatch, simulateFn)
    await vi.runAllTimersAsync()
    expect(dispatch.mock.calls.map(([action]) => action.type)).toEqual(['success'])
  })

  it.each([[400, false], [503, true], [0, true]])('po błędzie %i ponowna próba: %s', async (status, canRetry) => {
    const { simulateFn } = server(10, () => { throw new ApiError(status, 'Nie udało się') })
    const dispatch = vi.fn()
    calculate(request, null, 0, dispatch, simulateFn)
    await vi.runAllTimersAsync()
    expect(dispatch.mock.calls).toEqual([[{ type: 'failure', error: { message: 'Nie udało się', canRetry } }]])
  })
})
