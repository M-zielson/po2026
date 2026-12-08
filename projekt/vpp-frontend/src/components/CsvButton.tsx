import { useState } from 'react'
import { downloadCsv } from '../api'
import type { SimulationRequest } from '../types'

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

/** Pobieranie wyników doby i dziennika jako CSV. */
export function CsvButton({ request }: {
  /** Zapytanie, z którego powstał wynik – serwer liczy z niego tę samą dobę do pliku. */
  request: SimulationRequest | null
}) {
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

  return <>
    {error && <span className="error" role="alert">Nie udało się pobrać pliku: {error}</span>}
    <button type="button" onClick={() => void download()} disabled={downloading || !request}
      title="Wyniki wszystkich kwadransów i dziennik zdarzeń w jednym pliku CSV">
      {downloading ? 'Przygotowuję plik…' : 'Pobierz CSV'}
    </button>
  </>
}
