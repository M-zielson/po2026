import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { simulate } from './api'
import type { SimulationRequest, SimulationResponse } from './types'
import { intervalMs, nextStep, type Speed } from './scene/timeline'

export const defaultRequest = {
  date: '2025-06-21', weather: 'openmeteo', prices: 'pse', strategy: 'RULE_BASED',
} satisfies SimulationRequest

interface ResultState {
  response: SimulationResponse | null
  index: number
  loading: boolean
  error: string | null
  playing: boolean
  speed: Speed
}

export const initialResult: ResultState = {
  response: null, index: 0, loading: false, error: null, playing: false, speed: 4,
}

type Action =
  | { type: 'start' }
  | { type: 'success'; response: SimulationResponse }
  | { type: 'failure'; error: string }
  | { type: 'select'; index: number }
  | { type: 'togglePlayback' }
  | { type: 'pause' }
  | { type: 'speed'; speed: Speed }
  | { type: 'tick' }

export function updateResult(state: ResultState, action: Action): ResultState {
  switch (action.type) {
    case 'start': return { ...state, loading: true, error: null, playing: false }
    case 'success': return { ...state, response: action.response, index: 0, loading: false, error: null, playing: false }
    case 'failure': return { ...state, loading: false, error: action.error }
    case 'select':
      if (!Number.isInteger(action.index) || action.index < 0 ||
          action.index >= (state.response?.result.steps.length ?? 0)) return state
      return { ...state, index: action.index, playing: false }
    case 'togglePlayback':
      if (state.loading || (state.response?.result.steps.length ?? 0) < 2) return state
      return { ...state, playing: !state.playing }
    case 'pause': return { ...state, playing: false }
    case 'speed': return { ...state, speed: action.speed }
    case 'tick':
      if (!state.playing || state.loading) return state
      return { ...state, index: nextStep(state.index, state.response?.result.steps.length ?? 0) }
  }
}

export function useSimulationSession(panelOpen: boolean) {
  const [request, setRequest] = useState<SimulationRequest>(defaultRequest)
  const [result, dispatch] = useReducer(updateResult, initialResult)
  /** Zapytanie, z którego powstał pokazany wynik (formularz mógł się od tej pory zmienić) – np. do pliku CSV. */
  const [shownRequest, setShownRequest] = useState<SimulationRequest | null>(null)
  const started = useRef(false)
  const pending = useRef(false)
  useEffect(() => {
    if (!result.playing) return
    const timer = window.setInterval(() => dispatch({ type: 'tick' }), intervalMs(result.speed))
    return () => window.clearInterval(timer)
  }, [result.playing, result.speed])
  const run = useCallback(async (parameters: SimulationRequest) => {
    if (pending.current) return
    pending.current = true
    dispatch({ type: 'start' })
    try {
      const response = await simulate(parameters)
      setShownRequest(parameters)
      dispatch({ type: 'success', response })
    } catch (error) {
      dispatch({ type: 'failure', error: error instanceof Error ? error.message : String(error) })
    } finally {
      pending.current = false
    }
  }, [])

  useEffect(() => {
    if (panelOpen && !started.current) {
      started.current = true
      if (!result.response) void run(defaultRequest)
    }
  }, [panelOpen, run, result.response])

  return {
    ...result, shownRequest, request, run,
    setRequest: (parameters: SimulationRequest) => {
      dispatch({ type: 'pause' })
      setRequest(parameters)
    },
    selectStep: (index: number) => dispatch({ type: 'select', index }),
    togglePlayback: () => dispatch({ type: 'togglePlayback' }),
    setSpeed: (speed: Speed) => dispatch({ type: 'speed', speed }),
  }
}

export type SimulationSession = ReturnType<typeof useSimulationSession>
