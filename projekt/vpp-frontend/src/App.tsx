import { lazy, Suspense, useEffect, useState } from 'react'
import { ApiError, getEstate } from './api'
import { hashFor, VIEWS, viewFromHash, type View } from './navigation'
import type { EstateConfig } from './types'
import { useSimulation } from './useSimulation'
import { PanelView } from './views/PanelView'

// Widok osiedla (Three.js) ładowany osobno: panel otwiera się bez pobierania biblioteki 3D.
const EstateView = lazy(() => import('./views/EstateView').then((module) => ({ default: module.EstateView })))

/** Krok doby pokazywany na makiecie po otwarciu: 12:00, gdy najwięcej się dzieje. */
const NOON_STEP = 48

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
  const simulation = useSimulation()
  const [step, setStep] = useState(NOON_STEP)
  const stepCount = simulation.response?.result.steps.length ?? 0

  // Nowa doba może mieć mniej kroków (zmiana czasu) – wybrany krok nie może wyjść poza nią.
  useEffect(() => {
    if (stepCount > 0) {
      setStep((current) => Math.min(current, stepCount - 1))
    }
  }, [stepCount])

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
        {estate && view === 'panel' && <PanelView estate={estate} simulation={simulation} />}
        {estate && view === 'osiedle' && (
          <Suspense fallback={<p>Wczytywanie makiety 3D…</p>}>
            <EstateView estate={estate} response={simulation.response} step={step} onStep={setStep} />
          </Suspense>
        )}
      </main>
    </div>
  )
}
