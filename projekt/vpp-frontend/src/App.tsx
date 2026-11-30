import { useEffect, useState } from 'react'
import { ApiError, getEstate } from './api'
import { hashFor, VIEWS, viewFromHash, type View } from './navigation'
import type { EstateConfig } from './types'
import { EstateView } from './views/EstateView'
import { PanelView } from './views/PanelView'

/** Aktualny widok z adresu (#/panel, #/osiedle); zmienia się razem z adresem. */
function useHashView(): View {
  const [view, setView] = useState<View>(() => viewFromHash(window.location.hash))
  useEffect(() => {
    const onChange = () => setView(viewFromHash(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return view
}

/** Opis osiedla wczytywany raz i wspólny dla obu widoków. */
function useEstate(): { estate: EstateConfig | null; error: string | null } {
  const [estate, setEstate] = useState<EstateConfig | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    getEstate()
      .then(setEstate)
      .catch((e: unknown) => setError(e instanceof ApiError ? e.message : String(e)))
  }, [])
  return { estate, error }
}

export function App() {
  const view = useHashView()
  const { estate, error } = useEstate()

  return (
    <div className="app">
      <header className="app-header">
        <h1>Symulator VPP{estate ? ` – ${estate.name}` : ''}</h1>
        <nav>
          {VIEWS.map(({ view: v, label }) => (
            <a key={v} href={hashFor(v)} className={v === view ? 'active' : undefined}>
              {label}
            </a>
          ))}
        </nav>
      </header>

      <main>
        {error && <p className="error">Nie udało się wczytać osiedla: {error}</p>}
        {!error && !estate && <p>Wczytywanie osiedla…</p>}
        {estate && view === 'panel' && <PanelView estate={estate} />}
        {estate && view === 'osiedle' && <EstateView estate={estate} />}
      </main>
    </div>
  )
}
