import { useCallback, useEffect, useState } from 'react'
import { ApiError, simulate } from './api'
import type { SimulationRequest, SimulationResponse } from './types'

/** Dzień pokazywany po otwarciu aplikacji – zapisany w repo, więc działa także bez internetu. */
export const DEFAULT_REQUEST: SimulationRequest = { date: '2025-06-21', weather: 'openmeteo', strategy: 'RULE_BASED' }

/** Wynik symulacji wspólny dla panelu i widoku osiedla („oba widoki korzystają z tej samej paczki wyników”). */
export interface SimulationState {
  response: SimulationResponse | null
  loading: boolean
  error: string | null
  run: (request: SimulationRequest) => Promise<void>
}

/** Ostatni wynik POST /api/simulate; po starcie od razu liczy dzień domyślny, żeby widoki nie były puste. */
export function useSimulation(initial: SimulationRequest = DEFAULT_REQUEST): SimulationState {
  const [response, setResponse] = useState<SimulationResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = useCallback(async (request: SimulationRequest) => {
    setLoading(true)
    setError(null)
    try {
      setResponse(await simulate(request))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void run(initial) // tylko przy starcie aplikacji
  }, [run]) // eslint-disable-line react-hooks/exhaustive-deps

  return { response, loading, error, run }
}
