import { useMemo, useState } from 'react'
import { downloadCsv } from '../api'
import { EVENT_KIND, eventRows } from '../eventLog'
import type { SimulationRequest, SimulationResponse } from '../types'

/** Zapisuje pobrany plik na dysku użytkownika (przez tymczasowy link z atrybutem download). */
function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/**
 * Dziennik zdarzeń doby (z EventLogListener po stronie serwera) i pobieranie wyników jako CSV.
 * Kliknięcie zdarzenia wybiera jego kwadrans we wspólnej sesji – panel i makieta przechodzą do tej chwili.
 */
export function EventLog({ response, request, labels, index, onSelect }: {
  response: SimulationResponse
  /** Zapytanie, z którego powstał wynik – serwer liczy z niego tę samą dobę do pliku. */
  request: SimulationRequest | null
  labels: string[]
  index: number
  onSelect: (index: number) => void
}) {
  const rows = useMemo(() => eventRows(response.events, response.result.steps, labels),
    [response, labels])
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const download = async () => {
    if (!request) return
    setDownloading(true)
    setError(null)
    try {
      const file = await downloadCsv(request)
      saveFile(file.blob, file.filename)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <section className="event-log" aria-labelledby="event-log-title">
      <div className="event-log-heading">
        <h3 id="event-log-title">Dziennik doby</h3>
        <button type="button" onClick={() => void download()} disabled={downloading || !request}
          title="Wyniki wszystkich kwadransów i dziennik zdarzeń w jednym pliku CSV">
          {downloading ? 'Przygotowuję plik…' : 'Pobierz CSV'}
        </button>
      </div>
      {error && <p className="error">Nie udało się pobrać pliku: {error}</p>}
      {rows.length === 0 ? <p className="muted note">Tej doby nie było żadnych zdarzeń.</p> : (
        <ol className="event-list">
          {rows.map(({ event, index: stepIndex, label }, i) => (
            <li key={`${event.time}-${event.type}-${i}`}>
              <button type="button" disabled={stepIndex < 0} aria-current={stepIndex === index ? 'true' : undefined}
                onClick={() => onSelect(stepIndex)} title="Pokaż ten kwadrans">
                <span className={`event-dot event-${EVENT_KIND[event.type]}`} aria-hidden="true" />
                <time dateTime={event.time}>{label}</time>
                <span>{event.description}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
