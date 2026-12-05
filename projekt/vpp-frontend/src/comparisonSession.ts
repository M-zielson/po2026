import { useCallback, useRef, useState } from 'react'
import { compare } from './api'
import type { ComparisonResponse, SimulationRequest } from './types'

/**
 * Stan zakładki „Porównanie strategii”: ostatni wynik, ładowanie i błąd. Trzyma go App, więc wynik
 * zostaje po przełączeniu zakładek. Nie zmienia wspólnej sesji panelu i makiety.
 */
export function useComparison() {
  const [response, setResponse] = useState<ComparisonResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pending = useRef(false)

  const run = useCallback(async (request: SimulationRequest) => {
    if (pending.current) return
    pending.current = true
    setLoading(true)
    setError(null)
    try {
      setResponse(await compare(request))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      pending.current = false
      setLoading(false)
    }
  }, [])

  return { response, loading, error, run }
}

export type ComparisonSession = ReturnType<typeof useComparison>
