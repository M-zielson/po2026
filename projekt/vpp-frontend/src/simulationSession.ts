import { useEffect, useReducer, useState } from 'react'
import { ApiError, simulate } from './api'
import { sameLocalTime, stepLabels } from './chartData'
import { defaultDay, isDefaultDay, sameConditions } from './dayChange'
import type { SimulationRequest, SimulationResponse } from './types'
import { intervalMs, nextStep, type Speed } from './scene/timeline'

export const defaultRequest = {
  date: '2025-06-21', weather: 'openmeteo', prices: 'pse', strategy: 'RULE_BASED',
} satisfies SimulationRequest

/** Tyle czekamy od ostatniej zmiany, żeby przeciąganie suwaka nie wysyłało zapytania za zapytaniem. */
export const CHANGE_DELAY_MS = 200

export interface CalculationError {
  message: string
  /** false = serwer odrzucił ustawienia (400), więc to samo zapytanie znów się nie uda. */
  canRetry: boolean
}

interface ResultState {
  response: SimulationResponse | null
  /** Zapytanie, z którego powstał pokazany wynik (po błędzie formularz ma już inne) – np. do pliku CSV. */
  shownRequest: SimulationRequest | null
  /** Ostatnia doba z ustawieniami domyślnymi, do porównania; może dotyczyć innego dnia (sprawdza to dayChange). */
  baseline: SimulationResponse | null
  index: number
  /** Od zmiany ustawień do wyniku albo błędu. */
  loading: boolean
  error: CalculationError | null
  playing: boolean
  speed: Speed
}

export const initialResult: ResultState = {
  response: null, shownRequest: null, baseline: null, index: 0, loading: true, error: null, playing: false, speed: 4,
}

type Action =
  | { type: 'start' }
  | { type: 'success'; request: SimulationRequest; response: SimulationResponse }
  | { type: 'baseline'; response: SimulationResponse }
  | { type: 'failure'; error: CalculationError }
  | { type: 'select'; index: number }
  | { type: 'togglePlayback' }
  | { type: 'speed'; speed: Speed }
  | { type: 'tick' }

export function updateResult(state: ResultState, action: Action): ResultState {
  switch (action.type) {
    case 'start': return { ...state, loading: true, error: null, playing: false }
    case 'success': return {
      ...state, response: action.response, shownRequest: action.request,
      baseline: isDefaultDay(action.response) ? action.response : state.baseline,
      index: sameTimeIndex(state, action.response), loading: false, error: null, playing: false,
    }
    case 'baseline': return { ...state, baseline: action.response }
    case 'failure': return { ...state, loading: false, error: action.error }
    case 'select':
      if (!Number.isInteger(action.index) || action.index < 0 ||
          action.index >= (state.response?.result.steps.length ?? 0)) return state
      return { ...state, index: action.index, playing: false }
    case 'togglePlayback':
      if (state.loading || (state.response?.result.steps.length ?? 0) < 2) return state
      return { ...state, playing: !state.playing }
    case 'speed': return { ...state, speed: action.speed }
    case 'tick':
      if (!state.playing || state.loading) return state
      return { ...state, index: nextStep(state.index, state.response?.result.steps.length ?? 0) }
  }
}

/** Kwadrans nowego wyniku o tej samej godzinie co wybrany w poprzednim; pierwszy wynik zaczyna się od północy. */
function sameTimeIndex({ response, index }: ResultState, next: SimulationResponse): number {
  return response ? sameLocalTime(stepLabels(next.result), stepLabels(response.result)[index] ?? '') : 0
}

/**
 * Po delayMs liczy dobę, a potem – jeśli jest potrzebna do porównania – tę samą dobę z ustawieniami domyślnymi.
 * Zwraca funkcję, która to przerywa: po niej żadna spóźniona odpowiedź nie zmieni już wyniku.
 */
export function calculate(request: SimulationRequest, baseline: SimulationResponse | null, delayMs: number,
    dispatch: (action: Action) => void, simulateFn: typeof simulate = simulate): () => void {
  const controller = new AbortController()
  const { signal } = controller

  const run = async () => {
    let response: SimulationResponse
    try {
      response = await simulateFn(request, undefined, signal)
    } catch (e) {
      if (!signal.aborted) dispatch({ type: 'failure', error: toCalculationError(e) })
      return
    }
    if (signal.aborted) return
    dispatch({ type: 'success', request, response })

    if (isDefaultDay(response) || (baseline && sameConditions(baseline, response))) return
    try {
      const base = await simulateFn(defaultDay(request), undefined, signal)
      if (!signal.aborted) dispatch({ type: 'baseline', response: base })
    } catch {
      // Główny wynik jest poprawny; bez doby domyślnej karty po prostu nie pokażą różnicy.
    }
  }

  const timer = setTimeout(() => void run(), delayMs)
  return () => {
    clearTimeout(timer)
    controller.abort()
  }
}

export function toCalculationError(e: unknown): CalculationError {
  return {
    message: e instanceof Error ? e.message : String(e),
    canRetry: !(e instanceof ApiError && e.status === 400),
  }
}

/**
 * Sesja doby, wspólna dla ustawień, makiety i osi. Doba liczy się sama: po otwarciu strony i po każdej zmianie ustawień.
 * Nowa zmiana przerywa poprzednie obliczenie, więc na ekranie zawsze zostaje wynik ostatniej.
 */
export function useSimulationSession() {
  const [{ request, delayMs }, setTask] = useState<{ request: SimulationRequest; delayMs: number }>(
    { request: defaultRequest, delayMs: 0 })
  const [result, dispatch] = useReducer(updateResult, initialResult)

  // Zależy tylko od zapytania: doba domyślna jest aktualna w chwili zmiany, a jej nadejście nie ma liczyć od nowa.
  useEffect(() => calculate(request, result.baseline, delayMs, dispatch), [request, delayMs])

  useEffect(() => {
    if (!result.playing) return
    const timer = window.setInterval(() => dispatch({ type: 'tick' }), intervalMs(result.speed))
    return () => window.clearInterval(timer)
  }, [result.playing, result.speed])

  const start = (next: SimulationRequest, delay: number) => {
    dispatch({ type: 'start' })
    setTask({ request: next, delayMs: delay })
  }

  return {
    ...result, request,
    setRequest: (next: SimulationRequest) => start(next, CHANGE_DELAY_MS),
    // Kopia zapytania: nowy obiekt uruchamia obliczenie jeszcze raz.
    retry: () => start({ ...request }, 0),
    selectStep: (index: number) => dispatch({ type: 'select', index }),
    togglePlayback: () => dispatch({ type: 'togglePlayback' }),
    setSpeed: (speed: Speed) => dispatch({ type: 'speed', speed }),
  }
}

export type SimulationSession = ReturnType<typeof useSimulationSession>
