import { lazy, Suspense, useMemo } from 'react'
import { toChartSeries } from '../chartData'
import { STRATEGY_HINT, STRATEGY_LABEL } from '../comparison'
import { AssetBar } from '../components/AssetBar'
import { AssetTable } from '../components/AssetTable'
import { CalculationError } from '../components/CalculationError'
import { CsvButton } from '../components/CsvButton'
import { DataSources } from '../components/DataSources'
import { DayAxis } from '../components/DayAxis'
import { DayPicker } from '../components/DayPicker'
import { DaySummary } from '../components/DaySummary'
import { EventLog } from '../components/EventLog'
import { OperatorControls } from '../components/OperatorControls'
import { Switch } from '../components/Switch'
import { dayChange, isDefaultDay, sameConditions } from '../dayChange'
import { eventRows } from '../eventLog'
import { priceCaption, priceFallbackNotice } from '../prices'
import type { SimulationSession } from '../simulationSession'
import type { DayRange, EstateConfig } from '../types'
import './DayView.css'

// Three.js jest większe niż cała reszta strony, więc makieta dochodzi po ustawieniach, koszcie i osi.
// Gdy się nie wczyta, zostaje komunikat w jej miejscu, a reszta działa dalej.
const EstateScene = lazy(() => import('../scene/EstateScene').then(
  module => ({ default: module.EstateScene }),
  () => ({ default: () => <p className="scene-message" role="alert">Nie udało się wczytać makiety 3D. Odśwież stronę.</p> }),
))

/**
 * Główny ekran: po lewej wynik i ustawienia, po prawej makieta, a pod nią oś doby.
 * Nie ma przycisku liczenia: każda zmiana ustawień od razu przelicza dobę (simulationSession.ts).
 */
export function DayView({ estate, days, session, assetId, onSelectAsset }: {
  estate: EstateConfig
  days: DayRange
  session: SimulationSession
  /** Obiekt zaznaczony na makiecie. */
  assetId: string | null
  onSelectAsset: (id: string | null) => void
}) {
  const { request, setRequest, response, baseline, index, loading } = session
  const { strategy = 'RULE_BASED' } = request

  const series = useMemo(() => response && toChartSeries(response.result), [response])
  const change = useMemo(() => response && dayChange(baseline, response), [baseline, response])
  const base = useMemo(() => baseline && response && sameConditions(baseline, response) ? toChartSeries(baseline.result) : null,
    [baseline, response])
  const events = useMemo(() => response && series ? eventRows(response.events, response.result.steps, series.labels) : [],
    [response, series])
  const fallback = response && priceFallbackNotice(response.priceSource)
  const label = series?.labels[index] ?? ''
  const results = loading ? 'results loading' : 'results'

  return (
    <div className="day">
      <div className="day-result">
        <CalculationError error={session.error} shown={response} assets={estate.assets} onRetry={session.retry}
          strategy={`strategia ${STRATEGY_LABEL[response?.result.settings.strategy ?? strategy]}`} />
        {!response && loading && <p className="muted">Liczę dobę…</p>}
        {response && <div className={results}>
          <DaySummary metrics={response.metrics} change={change} isDefault={isDefaultDay(response)} />
        </div>}
      </div>

      <section className="day-settings" aria-label="Ustawienia doby">
        <DayPicker value={request.date} range={days} onChange={date => setRequest({ ...request, date })} />
        <DataSources request={request} onChange={setRequest} />
        {fallback && <p className="notice" role="status">{fallback}</p>}
        <div className="strategy">
          <Switch label="Strategia" value={strategy} options={STRATEGY_LABEL}
            onChange={next => setRequest({ ...request, strategy: next })} />
          <p className="muted note">{STRATEGY_HINT[strategy]}</p>
        </div>
        <OperatorControls assets={estate.assets} request={request} onChange={setRequest} />
      </section>

      <div className="day-main">
        <section className="estate" aria-label="Makieta osiedla">
          <div className="estate-stage">
            <Suspense fallback={<p className="scene-message">Wczytywanie makiety 3D…</p>}>
              <EstateScene estate={estate} selectedId={assetId} onSelect={onSelectAsset}
                result={response?.result ?? null} index={index} label={label} />
            </Suspense>
          </div>
          {/* Ustawienia z odpowiedzi, nie z formularza: po błędzie zostaje poprzedni wynik, a formularz ma już nowe. */}
          <AssetBar assets={estate.assets} id={assetId} onSelect={onSelectAsset} step={response?.result.steps[index]}
            outages={response?.result.settings.outages ?? []} label={label} />
        </section>
        {response && series && <div className={results}>
          <DayAxis series={series} base={base} settings={response.result.settings} events={events} assets={estate.assets}
            session={session} actions={<CsvButton request={session.shownRequest} />} />
        </div>}
      </div>

      <div className="day-more">
        <EventLog rows={events} index={index} onSelect={session.selectStep} />
        <AssetTable assets={estate.assets} onSelect={onSelectAsset} />
        {response && <p className="muted note">{priceCaption(response.priceSource)}</p>}
      </div>
    </div>
  )
}
