import type {
  ApiErrorBody, ApiProblem, ComparisonResponse, DayRange, EstateConfig, SimulationRequest, SimulationResponse,
} from './types'

/**
 * Błąd z API: kod HTTP, czytelny komunikat z pola "error" i problemy z zapytaniem (pole + opis).
 * Przy kilku problemach komunikat ma je w kolejnych liniach – panel pokazuje go wprost.
 */
export class ApiError extends Error {
  readonly status: number
  readonly problems: ApiProblem[]

  constructor(status: number, message: string, problems: ApiProblem[] = []) {
    super(problems.length > 1 ? [message, ...problems.map(problemLine)].join('\n') : message)
    this.name = 'ApiError'
    this.status = status
    this.problems = problems
  }
}

/** Jedna linia problemu, np. „• outages[0].assetId: Nie ma elementu…”. */
export function problemLine(problem: ApiProblem): string {
  return problem.field ? `• ${problem.field}: ${problem.message}` : `• ${problem.message}`
}

/** Funkcja pobierająca – domyślnie fetch przeglądarki; testy podstawiają własną. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>

/** GET /api/estate – opis osiedla. */
export function getEstate(fetchFn: Fetch = fetch): Promise<EstateConfig> {
  return request<EstateConfig>(fetchFn, '/api/estate')
}

/** GET /api/days – dni z prawdziwą pogodą i cenami, do wyboru w kalendarzu. */
export function getDays(fetchFn: Fetch = fetch): Promise<DayRange> {
  return request<DayRange>(fetchFn, '/api/days')
}

/** POST /api/simulate – jedna doba: wyniki wszystkich kroków i metryki; signal pozwala przerwać zapytanie. */
export function simulate(body: SimulationRequest, fetchFn: Fetch = fetch, signal?: AbortSignal): Promise<SimulationResponse> {
  return request<SimulationResponse>(fetchFn, '/api/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
}

/** POST /api/compare – ta sama doba policzona strategią regułową i cenową; pole strategy jest pomijane. */
export function compare(body: SimulationRequest, fetchFn: Fetch = fetch, signal?: AbortSignal): Promise<ComparisonResponse> {
  return request<ComparisonResponse>(fetchFn, '/api/compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
}

/** Plik pobrany z serwera: treść i nazwa z nagłówka Content-Disposition. */
export interface DownloadedFile {
  blob: Blob
  filename: string
}

/**
 * POST /api/simulate/csv – ta sama doba jako plik CSV: wyniki kwadransów i kolumna events z dziennikiem.
 * Serwer liczy dobę od nowa; przy tym samym zapytaniu wynik jest ten sam co na ekranie.
 */
export async function downloadCsv(body: SimulationRequest, fetchFn: Fetch = fetch): Promise<DownloadedFile> {
  const response = await send(fetchFn, '/api/simulate/csv', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `wynik-${body.date}.csv`
  return { blob: await response.blob(), filename }
}

async function request<T>(fetchFn: Fetch, url: string, init?: RequestInit): Promise<T> {
  const response = await send(fetchFn, url, init)
  return (await response.json()) as T
}

/** Wysyła zapytanie; brak połączenia i kod błędu zamienia na ApiError. */
async function send(fetchFn: Fetch, url: string, init?: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetchFn(url, init)
  } catch {
    throw new ApiError(0, 'Brak połączenia z serwerem – czy działa java -jar vpp-app.jar --serve?')
  }
  if (!response.ok) {
    throw await apiError(response)
  }
  return response
}

async function apiError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as Partial<ApiErrorBody>
    if (typeof body.error === 'string') {
      const problems = Array.isArray(body.problems) ? body.problems.filter(isProblem) : []
      return new ApiError(response.status, body.error, problems)
    }
  } catch {
    // odpowiedź bez JSON-a – komunikat z samego kodu HTTP
  }
  return new ApiError(response.status, `Błąd serwera (HTTP ${response.status})`)
}

function isProblem(value: unknown): value is ApiProblem {
  const problem = value as ApiProblem | null
  return typeof problem?.field === 'string' && typeof problem.message === 'string'
}
