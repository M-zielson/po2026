import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { ApiError, getEstate } from './api'
import { hashFor, VIEWS, viewFromHash, type View } from './navigation'
import type { EstateConfig } from './types'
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

function SimulationViews({ estate, view }: { estate: EstateConfig; view: View }) {
  const session = useSimulationSession(view === 'panel')
  // Wynik porównania zostaje po przełączeniu zakładek; nie zmienia sesji panelu i makiety.
  const comparison = useComparison()
  const [assetId, selectAsset] = useState<string | null>(estate.assets[0]?.id ?? null)
  const { response, index } = session
  const series = useMemo(() => response && toChartSeries(response.result), [response])
  const step = response?.result.steps[index]
  return <>
    {view === 'panel' && response && step && series && <div className="controls">
      <label>Kwadrans symulacji · {response.result.timeline.date}{' '}
        <select value={index} onChange={event => session.selectStep(Number(event.target.value))}>
          {series.labels.map((label, i) => <option key={i} value={i}>{label}</option>)}
        </select>
      </label>
      <div>
        <AssetReading assets={estate.assets} id={assetId} onSelect={selectAsset} step={step} />
      </div>
    </div>}
    {view === 'panel' ? <PanelView estate={estate} session={session} series={series} />
      : view === 'porownanie' ? <ComparisonView estate={estate} comparison={comparison} initial={session.request} />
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
        {estate && <SimulationViews estate={estate} view={view} />}
      </main>
    </div>
  )
}
