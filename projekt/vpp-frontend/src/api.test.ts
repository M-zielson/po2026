import { describe, expect, it } from 'vitest'
import { ApiError, compare, downloadCsv, getDays, getEstate, problemLine, simulate, type Fetch } from './api'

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

  it('GET /api/days zwraca zakres dni', async () => {
    const { fetchFn, calls } = fakeFetch(200, { first: '2024-06-14', last: '2026-12-08' })

    expect(await getDays(fetchFn)).toEqual({ first: '2024-06-14', last: '2026-12-08' })
    expect(calls[0].url).toBe('/api/days')
  })

  it('POST /api/simulate wysyła JSON z zapytaniem', async () => {
    const { fetchFn, calls } = fakeFetch(200, { result: { steps: [] }, metrics: {} })

    await simulate({ date: '2025-06-21', weather: 'synthetic' }, fetchFn)

    expect(calls[0].url).toBe('/api/simulate')
    expect(calls[0].init?.method).toBe('POST')
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ date: '2025-06-21', weather: 'synthetic' })
  })

  it('symulację można przerwać: sygnał trafia do fetch', async () => {
    const { fetchFn, calls } = fakeFetch(200, {})
    const { signal } = new AbortController()

    await simulate({ date: '2025-06-21' }, fetchFn, signal)

    expect(calls[0].init?.signal).toBe(signal)
  })

  it('błąd z API ma kod HTTP i komunikat z pola error', async () => {
    const { fetchFn } = fakeFetch(503, { error: 'Brak pogody dla 2027-05-01' })

    const error = await simulate({ date: '2027-05-01' }, fetchFn).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(503)
    expect((error as ApiError).message).toBe('Brak pogody dla 2027-05-01')
  })

  it('kilka problemów z zapytaniem trafia do komunikatu w osobnych liniach', async () => {
    const problems = [
      { field: 'outages[0].assetId', message: 'Nie ma elementu „wiatrak-9”' },
      { field: 'exportLimitKw', message: 'Limit eksportu nie może być ujemny: -5.0' },
    ]
    const { fetchFn } = fakeFetch(400, { error: 'Niepoprawne ustawienia operatora (2 problemy)', problems })

    const error = (await simulate({ date: '2025-06-21' }, fetchFn).catch((e: unknown) => e)) as ApiError

    expect(error.problems).toEqual(problems)
    expect(error.message).toBe([
      'Niepoprawne ustawienia operatora (2 problemy)',
      '• outages[0].assetId: Nie ma elementu „wiatrak-9”',
      '• exportLimitKw: Limit eksportu nie może być ujemny: -5.0',
    ].join('\n'))
  })

  it('jeden problem jest już w komunikacie z pola error – bez powtórzenia', async () => {
    const problems = [{ field: 'seed', message: 'oczekiwano liczby całkowitej' }]
    const { fetchFn } = fakeFetch(400, { error: 'Niepoprawne zapytanie: seed: oczekiwano liczby całkowitej', problems })

    const error = (await compare({ date: '2025-06-21' }, fetchFn).catch((e: unknown) => e)) as ApiError

    expect(error.message).toBe('Niepoprawne zapytanie: seed: oczekiwano liczby całkowitej')
    expect(error.problems).toHaveLength(1)
  })

  it('problem bez pola to sama treść, a niepoprawne wpisy są pomijane', async () => {
    expect(problemLine({ field: '', message: 'Brak treści' })).toBe('• Brak treści')
    const { fetchFn } = fakeFetch(400, { error: 'Zły', problems: [{ field: 1 }, null, { field: 'date', message: 'x' }] })

    const error = (await simulate({ date: 'x' }, fetchFn).catch((e: unknown) => e)) as ApiError

    expect(error.problems).toEqual([{ field: 'date', message: 'x' }])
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

  it('POST /api/simulate/csv zwraca plik z nazwą z nagłówka', async () => {
    const calls: { url: string; init?: RequestInit }[] = []
    const fetchFn: Fetch = async (url, init) => {
      calls.push({ url, init })
      return new Response('time,events\n2025-06-21T00:00+02:00,\n', {
        status: 200,
        headers: { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="wynik-2025-06-21.csv"' },
      })
    }

    const file = await downloadCsv({ date: '2025-06-21', weather: 'synthetic', seed: 7 }, fetchFn)

    expect(calls[0].url).toBe('/api/simulate/csv')
    expect(calls[0].init?.method).toBe('POST')
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ date: '2025-06-21', weather: 'synthetic', seed: 7 })
    expect(file.filename).toBe('wynik-2025-06-21.csv')
    expect(await file.blob.text()).toContain('time,events')
  })

  it('plik CSV bez nagłówka z nazwą dostaje nazwę od daty', async () => {
    const fetchFn: Fetch = async () => new Response('time\n', { status: 200 })

    expect((await downloadCsv({ date: '2025-10-18' }, fetchFn)).filename).toBe('wynik-2025-10-18.csv')
  })

  it('błąd przy pobieraniu CSV to ApiError z komunikatem serwera', async () => {
    const { fetchFn } = fakeFetch(400, { error: 'Pole date jest wymagane' })

    await expect(downloadCsv({ date: '' }, fetchFn)).rejects.toThrow('Pole date jest wymagane')
  })

  it('POST /api/compare wysyła zapytanie i zwraca obie doby', async () => {
    const { fetchFn, calls } = fakeFetch(200, { ruleBased: {}, priceBased: {}, comparison: { cheaper: 'PRICE_BASED' } })

    const response = await compare({ date: '2025-06-21', weather: 'openmeteo' }, fetchFn)

    expect(calls[0].url).toBe('/api/compare')
    expect(calls[0].init?.method).toBe('POST')
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ date: '2025-06-21', weather: 'openmeteo' })
    expect(response.comparison.cheaper).toBe('PRICE_BASED')
  })

  it('błąd porównania to ApiError z komunikatem serwera', async () => {
    const { fetchFn } = fakeFetch(503, { error: 'Brak pogody dla 2027-05-01' })

    await expect(compare({ date: '2027-05-01' }, fetchFn)).rejects.toThrow('Brak pogody dla 2027-05-01')
  })
})
