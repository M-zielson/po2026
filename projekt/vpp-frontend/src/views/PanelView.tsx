import { useMemo } from 'react'
import { toChartSeries, type ChartSeries } from '../chartData'
import { STRATEGY_HINT, STRATEGY_LABEL } from '../comparison'
import { CalculationError } from '../components/CalculationError'
import { CsvButton } from '../components/CsvButton'
import { DataSources } from '../components/DataSources'
import { DayAxis } from '../components/DayAxis'
import { DayPicker } from '../components/DayPicker'
import { EventLog } from '../components/EventLog'
import { KpiCards } from '../components/KpiCards'
import { OperatorControls } from '../components/OperatorControls'
import { Switch } from '../components/Switch'
import { dayChange, sameConditions } from '../dayChange'
import { eventRows } from '../eventLog'
import { priceCaption, priceFallbackNotice } from '../prices'
import type { SimulationSession } from '../simulationSession'
import type { DayRange, EstateConfig } from '../types'

/**
 * Panel operatora: wybór dnia, pogody, cen i strategii, sterowanie i awarie, karty KPI, oś doby i dziennik zdarzeń.
 * Nie ma przycisku liczenia: każda zmiana w formularzu od razu przelicza dobę (simulationSession.ts).
 */
export function PanelView({ estate, days, session, series }: {
  estate: EstateConfig
  days: DayRange
  session: SimulationSession
  series: ChartSeries | null
}) {
  const { request, setRequest, response, baseline, loading } = session
  const { date, strategy = 'RULE_BASED' } = request
  const change = useMemo(() => response && dayChange(baseline, response), [baseline, response])
  const base = useMemo(() => baseline && response && sameConditions(baseline, response) ? toChartSeries(baseline.result) : null,
    [baseline, response])
  const events = useMemo(() => response && series ? eventRows(response.events, response.result.steps, series.labels) : [],
    [response, series])
  const fallback = response && priceFallbackNotice(response.priceSource)

  return (
    <section className="panel">
      <div className="controls">
        <DayPicker value={date} range={days} onChange={day => setRequest({ ...request, date: day })} />
        <DataSources request={request} onChange={setRequest} />
        <div className="strategy">
          <Switch label="Strategia magazynu" value={strategy} options={STRATEGY_LABEL}
            onChange={next => setRequest({ ...request, strategy: next })} />
          <p className="muted note">{STRATEGY_HINT[strategy]}</p>
        </div>
        <OperatorControls assets={estate.assets} request={request} onChange={setRequest} />
      </div>

      <CalculationError session={session} assets={estate.assets} />
      {!response && loading && <p className="muted">Liczę dobę…</p>}

      {response && series && (
        <div className={loading ? 'results loading' : 'results'}>
          {fallback && <p className="notice" role="status">{fallback}</p>}
          <KpiCards metrics={response.metrics} change={change} />
          {/* Ustawienia z odpowiedzi, nie z formularza: po błędzie zostaje poprzedni wynik, a formularz ma już nowe. */}
          <DayAxis series={series} base={base} settings={response.result.settings} events={events} assets={estate.assets}
            session={session} actions={<CsvButton request={session.shownRequest} />} />
          <EventLog rows={events} index={session.index} onSelect={session.selectStep} />
          <p className="muted note">{priceCaption(response.priceSource)}</p>
        </div>
      )}
    </section>
  )
}
