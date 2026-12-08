import { useMemo } from 'react'
import { comparisonRows, STRATEGY_HINT, STRATEGY_LABEL, toComparisonSeries, verdict, type ComparisonRow, type Verdict } from '../comparison'
import type { ComparisonSession } from '../comparisonSession'
import { CalculationError } from '../components/CalculationError'
import { ComparisonAxis } from '../components/ComparisonAxis'
import { DataSources } from '../components/DataSources'
import { DayPicker } from '../components/DayPicker'
import { EventList } from '../components/EventLog'
import { OperatorControls } from '../components/OperatorControls'
import { eventRows } from '../eventLog'
import { priceCaption, priceFallbackNotice } from '../prices'
import type { SimulationSession } from '../simulationSession'
import type { DayRange, EstateConfig } from '../types'
import './ComparisonView.css'

/**
 * Porównanie strategii (UC8): ta sama doba policzona strategią regułową i cenową. Dzień, pogoda, ceny, awarie i limit
 * eksportu są wspólne z widokiem „Doba”, a wynik liczy się sam po otwarciu zakładki i po każdej zmianie.
 */
export function ComparisonView({ estate, days, session, comparison }: {
  estate: EstateConfig
  days: DayRange
  session: SimulationSession
  comparison: ComparisonSession
}) {
  const { request, setRequest, index, selectStep } = session
  const { response, loading, error, retry } = comparison
  const shown = useMemo(() => {
    if (!response) return null
    const { ruleBased, priceBased } = response
    const series = toComparisonSeries(response)
    return {
      series, verdict: verdict(response), rows: comparisonRows(response),
      ruleEvents: eventRows(ruleBased.events, ruleBased.result.steps, series.labels),
      priceEvents: eventRows(priceBased.events, priceBased.result.steps, series.labels),
    }
  }, [response])
  const capacityKwh = estate.assets.reduce((sum, asset) => sum + (asset.type === 'BATTERY' ? asset.capacityKwh : 0), 0)
  const fallback = response && priceFallbackNotice(response.ruleBased.priceSource)
  const manualBattery = request.batteryMode !== undefined && request.batteryMode !== 'AUTO'
  const results = loading ? 'results loading' : 'results'

  return (
    <div className="day comparison">
      <div className="day-result">
        <CalculationError error={error} shown={response?.ruleBased ?? null} strategy="obie strategie"
          assets={estate.assets} onRetry={retry} />
        {!response && loading && <p className="muted">Liczę obie strategie…</p>}
        {shown && <div className={results}><VerdictSummary verdict={shown.verdict} /></div>}
      </div>

      <section className="day-settings" aria-label="Ustawienia porównania">
        <DayPicker value={request.date} range={days} onChange={date => setRequest({ ...request, date })} />
        <DataSources request={request} onChange={setRequest} />
        {fallback && <p className="notice" role="status">{fallback}</p>}
        <OperatorControls assets={estate.assets} request={request} onChange={setRequest} batteryMode={false} />
        <p className="muted note">
          Te same ustawienia ma widok „Doba”.
          {manualBattery && ' Wybrany tam ręczny tryb magazynu jest tu pomijany, bo zastąpiłby decyzje obu strategii.'}
        </p>
      </section>

      <div className="day-main">
        {shown && <div className={results}>
          <ComparisonTable rows={shown.rows} />
          <ComparisonAxis series={shown.series} ruleEvents={shown.ruleEvents} priceEvents={shown.priceEvents}
            capacityKwh={capacityKwh} session={session} />
        </div>}
      </div>

      <div className="day-more">
        {shown && shown.ruleEvents.length + shown.priceEvents.length > 0 && (
          <details className="fold">
            <summary>
              Dzienniki obu strategii{' '}
              <span className="muted">regułowa: {shown.ruleEvents.length}, cenowa: {shown.priceEvents.length}</span>
            </summary>
            <div className="comparison-logs">
              <div><h3>Regułowa</h3><EventList rows={shown.ruleEvents} index={index} onSelect={selectStep} /></div>
              <div><h3>Cenowa</h3><EventList rows={shown.priceEvents} index={index} onSelect={selectStep} /></div>
            </div>
          </details>
        )}
        {response && <p className="muted note">{priceCaption(response.ruleBased.priceSource)}</p>}
      </div>
    </div>
  )
}

function VerdictSummary({ verdict: { cheaper, difference, reason } }: { verdict: Verdict }) {
  return (
    <section className="day-summary" aria-label="Wynik porównania">
      <p className="summary-label">Tańsza strategia</p>
      <p className="summary-cost">{cheaper === null ? 'Remis' : cheaper === 'RULE_BASED' ? 'Regułowa' : 'Cenowa'}</p>
      <p className="summary-change">{difference}</p>
      <p className="summary-reason">{reason}</p>
    </section>
  )
}

function ComparisonTable({ rows }: { rows: ComparisonRow[] }) {
  return (
    <table className="comparison-table">
      <thead>
        <tr>
          <td />
          <th scope="col" title={STRATEGY_HINT.RULE_BASED}>
            <i className="swatch" style={{ background: 'var(--rule-strategy)' }} />{STRATEGY_LABEL.RULE_BASED}
          </th>
          <th scope="col" title={STRATEGY_HINT.PRICE_BASED}>
            <i className="swatch" style={{ background: 'var(--price-strategy)' }} />{STRATEGY_LABEL.PRICE_BASED}
          </th>
          <th scope="col">różnica<div className="muted row-hint">cenowa − regułowa</div></th>
        </tr>
      </thead>
      <tbody>
        {rows.map(row => (
          <tr key={row.label}>
            <th scope="row">
              {row.label} <span className="muted">[{row.unit}]</span>
              {row.hint && <div className="muted row-hint">{row.hint}</div>}
            </th>
            <td className={row.better === 'RULE_BASED' ? 'better' : undefined}>{row.rule}</td>
            <td className={row.better === 'PRICE_BASED' ? 'better' : undefined}>{row.price}</td>
            <td>{row.difference}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
