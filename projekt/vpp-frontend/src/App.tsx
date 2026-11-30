import { useEffect, useMemo, useState } from 'react'
import { ApiError, getEstate } from './api'
import { hashFor, VIEWS, viewFromHash, type View } from './navigation'
import type { EstateConfig } from './types'
import { EstateView } from './views/EstateView'
import { PanelView } from './views/PanelView'
import { AssetReading } from './components/AssetReading'
import { toChartSeries } from './chartData'
import { useSimulationSession } from './simulationSession'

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
  const [assetId, selectAsset] = useState<string | null>(estate.assets[0]?.id ?? null)
  const { response, index } = session
  const series = useMemo(() => response && toChartSeries(response.result), [response])
  const step = response?.result.steps[index]
  return <>
    {response && step && series && <div className="controls">
      <label>Kwadrans symulacji · {response.result.timeline.date}{' '}
        <select value={index} onChange={event => session.selectStep(Number(event.target.value))}>
          {series.labels.map((label, i) => <option key={i} value={i}>{label}</option>)}
        </select>
      </label>
      {view === 'panel' && <div>
        <AssetReading assets={estate.assets} id={assetId} onSelect={selectAsset} step={step} />
      </div>}
    </div>}
    {view === 'panel' ? <PanelView estate={estate} session={session} series={series} />
      : <EstateView estate={estate} selectedId={assetId} onSelect={selectAsset} step={step} />}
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
