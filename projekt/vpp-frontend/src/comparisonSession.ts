import { useEffect, useState } from 'react'
import { compare } from './api'
import { comparisonRequest } from './operatorSettings'
import { CHANGE_DELAY_MS, toCalculationError, type CalculationError } from './simulationSession'
import type { ComparisonResponse, SimulationRequest } from './types'

type Outcome = { response: ComparisonResponse } | { error: CalculationError }

/** Po delayMs liczy obie strategie. Zwraca funkcję, która to przerywa: po niej spóźniona odpowiedź już nic nie zmieni. */
export function calculateComparison(request: SimulationRequest, delayMs: number, onDone: (outcome: Outcome) => void,
    compareFn: typeof compare = compare): () => void {
  const controller = new AbortController()
  const { signal } = controller
  const run = async () => {
    const outcome: Outcome = await compareFn(request, undefined, signal)
      .then(response => ({ response }), (e: unknown) => ({ error: toCalculationError(e) }))
    if (!signal.aborted) onDone(outcome)
  }
  const timer = setTimeout(() => void run(), delayMs)
  return () => {
    clearTimeout(timer)
    controller.abort()
  }
}

/**
 * Porównanie strategii dla ustawień doby. Liczy się samo, ale tylko przy otwartej zakładce (active) i tylko wtedy,
 * gdy ustawienia są inne niż w ostatnim wyniku. Trzyma je App, więc wynik zostaje po przełączeniu zakładek.
 */
export function useComparison(request: SimulationRequest, active: boolean) {
  // Zmiana strategii albo trybu magazynu w „Dobie” nie zmienia klucza, więc nie liczy porównania od nowa.
  const key = JSON.stringify(comparisonRequest(request))
  const [result, setResult] = useState<{ key: string; response: ComparisonResponse } | null>(null)
  const [error, setError] = useState<CalculationError | null>(null)
  const loading = result?.key !== key && error === null

  useEffect(() => {
    if (!active || !loading) return
    return calculateComparison(JSON.parse(key) as SimulationRequest, CHANGE_DELAY_MS, outcome => {
      if ('response' in outcome) setResult({ key, response: outcome.response })
      else setError(outcome.error)
    })
  }, [key, active, loading])

  // Błąd dotyczy jednych ustawień: po ich zmianie i po powrocie do zakładki próbujemy od nowa.
  useEffect(() => () => setError(null), [key, active])

  return { response: result?.response ?? null, loading, error, retry: () => setError(null) }
}

export type ComparisonSession = ReturnType<typeof useComparison>
