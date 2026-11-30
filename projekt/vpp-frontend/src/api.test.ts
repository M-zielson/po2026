import { describe, expect, it } from 'vitest'
import { ApiError, getEstate, simulate, type Fetch } from './api'

/** Udawany fetch: zapamiętuje zapytanie i zwraca podaną odpowiedź. */
function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; init?: RequestInit }[] = []
  const fetchFn: Fetch = async (url, init) => {
    calls.push({ url, init })
    const text = typeof body === 'string' ? body : JSON.stringify(body)
    return new Response(text, { status, headers: { 'Content-Type': 'application/json' } })
  }
  return { fetchFn, calls }
}

describe('klient API', () => {
  it('GET /api/estate zwraca osiedle', async () => {
    const { fetchFn, calls } = fakeFetch(200, { name: 'Osiedle Słoneczne', location: {}, assets: [] })

    const estate = await getEstate(fetchFn)

    expect(estate.name).toBe('Osiedle Słoneczne')
    expect(calls[0].url).toBe('/api/estate')
  })

  it('POST /api/simulate wysyła JSON z zapytaniem', async () => {
    const { fetchFn, calls } = fakeFetch(200, { result: { steps: [] }, metrics: {} })

    await simulate({ date: '2025-06-21', weather: 'synthetic' }, fetchFn)

    expect(calls[0].url).toBe('/api/simulate')
    expect(calls[0].init?.method).toBe('POST')
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ date: '2025-06-21', weather: 'synthetic' })
  })

  it('błąd z API ma kod HTTP i komunikat z pola error', async () => {
    const { fetchFn } = fakeFetch(503, { error: 'Brak pogody dla 2027-05-01' })

    const error = await simulate({ date: '2027-05-01' }, fetchFn).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(503)
    expect((error as ApiError).message).toBe('Brak pogody dla 2027-05-01')
  })

  it('błąd bez JSON-a daje komunikat z kodem HTTP', async () => {
    const { fetchFn } = fakeFetch(502, '<html>Bad Gateway</html>')

    await expect(getEstate(fetchFn)).rejects.toThrow('Błąd serwera (HTTP 502)')
  })

  it('brak połączenia daje podpowiedź, jak uruchomić serwer', async () => {
    const failing: Fetch = async () => {
      throw new TypeError('Failed to fetch')
    }

    await expect(getEstate(failing)).rejects.toThrow('vpp-app.jar --serve')
  })
})
