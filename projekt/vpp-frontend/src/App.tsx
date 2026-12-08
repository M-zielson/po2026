import { lazy, Suspense, useEffect, useState } from 'react'
import { ApiError, getDays, getEstate } from './api'
import { hashFor, VIEWS, viewFromHash, type View } from './navigation'
import type { DayRange, EstateConfig } from './types'
import { DayView } from './views/DayView'
import { useComparison } from './comparisonSession'
import { useSimulationSession } from './simulationSession'

// Porównanie ma wykresy ECharts; wczytują się dopiero po jego otwarciu.
const ComparisonView = lazy(() => import('./views/ComparisonView').then((module) => ({ default: module.ComparisonView })))

/** Aktualny widok z adresu (#/doba, #/porownanie); zmienia się razem z adresem. */
function useHashView(): View {
  const [view, setView] = useState<View>(() => viewFromHash(window.location.hash))
  useEffect(() => {
    const onChange = () => setView(viewFromHash(window.location.hash))
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return view
}

interface Setup {
  estate: EstateConfig
  days: DayRange
}

/** Opis osiedla i zakres dni: wczytywane raz i wspólne dla wszystkich widoków. */
function useSetup(): { setup: Setup | null; error: string | null } {
  const [setup, setSetup] = useState<Setup | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    Promise.all([getEstate(), getDays()])
      .then(([estate, days]) => setSetup({ estate, days }))
      .catch((e: unknown) => setError(e instanceof ApiError ? e.message : String(e)))
  }, [])
  return { setup, error }
}

function SimulationViews({ estate, days, view }: Setup & { view: View }) {
  // Stan żyje nad widokami: ustawienia, kwadrans, obiekt i wynik porównania zostają po przełączeniu zakładek.
  const session = useSimulationSession()
  const comparison = useComparison()
  const [assetId, selectAsset] = useState<string | null>(estate.assets[0]?.id ?? null)
  return view === 'porownanie'
    ? <Suspense fallback={<p>Wczytywanie porównania…</p>}>
        <ComparisonView estate={estate} days={days} comparison={comparison} initial={session.request} />
      </Suspense>
    : <DayView estate={estate} days={days} session={session} assetId={assetId} onSelectAsset={selectAsset} />
}

export function App() {
  const view = useHashView()
  const { setup, error } = useSetup()

  return (
    <div className="app">
      <header className="app-header">
        <h1>Symulator VPP{setup ? ` – ${setup.estate.name}` : ''}</h1>
        <nav>
          {VIEWS.map(({ view: v, label }) => (
            <a key={v} href={hashFor(v)} className={v === view ? 'active' : undefined}>
              {label}
            </a>
          ))}
        </nav>
      </header>

      <main className={`view-${view}`}>
        {error && <p className="error">Nie udało się wczytać osiedla: {error}</p>}
        {!error && !setup && <p>Wczytywanie osiedla…</p>}
        {setup && <SimulationViews {...setup} view={view} />}
      </main>
    </div>
  )
}
