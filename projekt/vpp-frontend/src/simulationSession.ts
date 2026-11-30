import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { simulate } from './api'
import type { SimulationRequest, SimulationResponse } from './types'

export const defaultRequest = {
  date: '2025-06-21', weather: 'openmeteo', strategy: 'RULE_BASED',
} satisfies SimulationRequest

interface ResultState {
  response: SimulationResponse | null
  index: number
  loading: boolean
  error: string | null
}

export const initialResult: ResultState = { response: null, index: 0, loading: false, error: null }

type Action =
  | { type: 'start' }
  | { type: 'success'; response: SimulationResponse }
  | { type: 'failure'; error: string }
  | { type: 'select'; index: number }

export function updateResult(state: ResultState, action: Action): ResultState {
  switch (action.type) {
    case 'start': return { ...state, loading: true, error: null }
    case 'success': return { response: action.response, index: 0, loading: false, error: null }
    case 'failure': return { ...state, loading: false, error: action.error }
    case 'select':
      if (!Number.isInteger(action.index) || action.index < 0 ||
          action.index >= (state.response?.result.steps.length ?? 0)) return state
      return { ...state, index: action.index }
  }
}

export function useSimulationSession(panelOpen: boolean) {
  const [request, setRequest] = useState<SimulationRequest>(defaultRequest)
  const [result, dispatch] = useReducer(updateResult, initialResult)
  const started = useRef(false)
  const pending = useRef(false)
  const run = useCallback(async (parameters: SimulationRequest) => {
    if (pending.current) return
    pending.current = true
    dispatch({ type: 'start' })
    try {
      dispatch({ type: 'success', response: await simulate(parameters) })
    } catch (error) {
      dispatch({ type: 'failure', error: error instanceof Error ? error.message : String(error) })
    } finally {
      pending.current = false
    }
  }, [])

  useEffect(() => {
    if (panelOpen && !started.current) {
      started.current = true
      void run(defaultRequest)
    }
  }, [panelOpen, run])

  return { ...result, request, setRequest, run, selectStep: (index: number) => dispatch({ type: 'select', index }) }
}

export type SimulationSession = ReturnType<typeof useSimulationSession>
