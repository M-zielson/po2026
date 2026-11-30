import type { EstateConfig, SimulationRequest, SimulationResponse } from './types'

/** Błąd z API: kod HTTP i czytelny komunikat z pola "error" odpowiedzi. */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Funkcja pobierająca – domyślnie fetch przeglądarki; testy podstawiają własną. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>

/** GET /api/estate – opis osiedla. */
export function getEstate(fetchFn: Fetch = fetch): Promise<EstateConfig> {
  return request<EstateConfig>(fetchFn, '/api/estate')
}

/** POST /api/simulate – jedna doba: wyniki wszystkich kroków i metryki. */
export function simulate(body: SimulationRequest, fetchFn: Fetch = fetch): Promise<SimulationResponse> {
  return request<SimulationResponse>(fetchFn, '/api/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function request<T>(fetchFn: Fetch, url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetchFn(url, init)
  } catch {
    throw new ApiError(0, 'Brak połączenia z serwerem – czy działa java -jar vpp-app.jar --serve?')
  }
  if (!response.ok) {
    throw new ApiError(response.status, await errorMessage(response))
  }
  return (await response.json()) as T
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown }
    if (typeof body.error === 'string') {
      return body.error
    }
  } catch {
    // odpowiedź bez JSON-a – komunikat z samego kodu HTTP
  }
  return `Błąd serwera (HTTP ${response.status})`
}
