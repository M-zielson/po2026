import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { ApiError, getDays, getEstate } from './api'
import { hashFor, VIEWS, viewFromHash, type View } from './navigation'
import type { DayRange, EstateConfig } from './types'
import { PanelView } from './views/PanelView'
import { AssetReading } from './components/AssetReading'
import { toChartSeries } from './chartData'
import { useComparison } from './comparisonSession'
import { useSimulationSession } from './simulationSession'
import { ComparisonView } from './views/ComparisonView'
import { TimeBar } from './scene/TimeBar'

// Widok osiedla (Three.js) ładowany osobno: panel otwiera się bez pobierania biblioteki 3D.
const EstateView = lazy(() => import('./views/EstateView').then((module) => ({ default: module.EstateView })))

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
  const session = useSimulationSession(view === 'panel')
  // Wynik porównania zostaje po przełączeniu zakładek; nie zmienia sesji panelu i makiety.
  const comparison = useComparison()
  const [assetId, selectAsset] = useState<string | null>(estate.assets[0]?.id ?? null)
  const { response, index } = session
  const series = useMemo(() => response && toChartSeries(response.result), [response])
  const step = response?.result.steps[index]
  return <>
    {view === 'panel' && response && step && series && <div className="controls">
      <label className="field">Kwadrans symulacji
        <select value={index} onChange={event => session.selectStep(Number(event.target.value))}>
          {series.labels.map((label, i) => <option key={i} value={i}>{label}</option>)}
        </select>
      </label>
      <div className="asset-reading">
        <AssetReading assets={estate.assets} id={assetId} onSelect={selectAsset} step={step} />
      </div>
    </div>}
    {view === 'panel' ? <PanelView estate={estate} days={days} session={session} series={series} />
      : view === 'porownanie' ? <ComparisonView estate={estate} days={days} comparison={comparison} initial={session.request} />
      : <Suspense fallback={<p>Wczytywanie makiety 3D…</p>}>
          <EstateView estate={estate} selectedId={assetId} onSelect={selectAsset}
            session={session} labels={series?.labels ?? []} />
        </Suspense>}
    {view !== 'porownanie' && response && series && <TimeBar
      steps={response.result.steps} labels={series.labels} step={index} onStep={session.selectStep}
      playing={session.playing} speed={session.speed} onPlay={session.togglePlayback}
      onSpeed={session.setSpeed} loading={session.loading} />}
  </>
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

      <main>
        {error && <p className="error">Nie udało się wczytać osiedla: {error}</p>}
        {!error && !setup && <p>Wczytywanie osiedla…</p>}
        {setup && <SimulationViews {...setup} view={view} />}
      </main>
    </div>
  )
}
