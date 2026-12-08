import { useMemo, useState } from 'react'
import { DARK, LIGHT, comparisonBatteryChart, comparisonCostChart } from '../chartOptions'
import { Chart } from '../components/Chart'
import { DayPicker } from '../components/DayPicker'
import { comparisonRows, STRATEGY_LABEL, toComparisonSeries, verdict } from '../comparison'
import type { ComparisonSession } from '../comparisonSession'
import { EVENT_KIND, eventRows } from '../eventLog'
import { formatKwh, formatPln } from '../format'
import { comparisonRequest, settingsCaption } from '../operatorSettings'
import { priceCaption, priceFallbackNotice } from '../prices'
import type {
  DayRange, EstateConfig, PriceSource, SimulationRequest, SimulationResponse, StrategyType, WeatherSource,
} from '../types'
import { usePrefersDark } from '../useMediaQuery'

/** Dziennik jednej strategii w wersji do czytania (bez wyboru kwadransa – porównanie nie zmienia sesji panelu). */
function CompactEventLog({ title, response, labels }: { title: string; response: SimulationResponse; labels: string[] }) {
  const rows = eventRows(response.events, response.result.steps, labels)
  return (
    <div>
      <h4>{title}</h4>
      {rows.length === 0 ? <p className="muted note">Brak zdarzeń.</p> : (
        <ol className="event-list compact">
          {rows.map(({ event, label }, i) => (
            <li key={`${event.time}-${event.type}-${i}`}>
              <span className={`event-dot event-${EVENT_KIND[event.type]}`} aria-hidden="true" />
              <time dateTime={event.time}>{label}</time>
              <span>{event.description}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

/**
 * Porównanie strategii (UC8): ta sama doba – pogoda i ceny – policzona strategią regułową i cenową.
 * Tabela KPI z różnicą i lepszą wartością, koszt narastająco, stan magazynu na tle ceny i oba dzienniki.
 */
export function ComparisonView({ estate, days, comparison, initial }: {
  estate: EstateConfig
  days: DayRange
  comparison: ComparisonSession
  /** Formularz panelu – punkt wyjścia porównania: dzień, pogoda, ceny, awarie i limit eksportu. */
  initial: SimulationRequest
}) {
  const [request, setRequest] = useState<SimulationRequest>(() => comparisonRequest(initial))
  const fromPanel = settingsCaption(request, estate.assets)
  const manualBattery = initial.batteryMode !== undefined && initial.batteryMode !== 'AUTO'
  const { response, loading, error, run } = comparison
  const colors = usePrefersDark() ? DARK : LIGHT
  const series = useMemo(() => response && toComparisonSeries(response), [response])
  const charts = useMemo(() => series && {
    cost: comparisonCostChart(series, colors),
    battery: comparisonBatteryChart(series, colors),
  }, [series, colors])
  const rows = useMemo(() => response && comparisonRows(response), [response])
  const c = response?.comparison
  const fallback = response && priceFallbackNotice(response.ruleBased.priceSource)
  const applied = response && settingsCaption(response.ruleBased.result.settings, estate.assets)
  const strategies: StrategyType[] = ['RULE_BASED', 'PRICE_BASED']

  return (
    <section className="panel comparison">
      <form className="controls" onSubmit={(e) => {
        e.preventDefault()
        void run(request)
      }}>
        <DayPicker value={request.date} range={days} onChange={day => setRequest({ ...request, date: day })} />
        <label>
          Pogoda{' '}
          <select value={request.weather} onChange={e => setRequest({ ...request, weather: e.target.value as WeatherSource })}>
            <option value="openmeteo">prawdziwa (Open-Meteo)</option>
            <option value="synthetic">syntetyczna</option>
          </select>
        </label>
        <label>
          Ceny{' '}
          <select value={request.prices ?? 'pse'} onChange={e => setRequest({ ...request, prices: e.target.value as PriceSource })}>
            <option value="pse">rynkowe RCE (PSE)</option>
            <option value="synthetic">syntetyczne</option>
          </select>
        </label>
        <button type="submit" disabled={loading}>{loading ? 'Liczę obie strategie…' : 'Porównaj strategie'}</button>
      </form>
      {fromPanel && <p className="muted note">Ustawienia z panelu: {fromPanel}</p>}
      {manualBattery && (
        <p className="muted note">Ręczny tryb magazynu z panelu jest tu pomijany – zastąpiłby decyzje obu strategii.</p>
      )}

      {error && <p className="error">{error}</p>}
      {!response && !loading && !error && (
        <p className="muted">
          Policz wybrany dzień strategią regułową i cenową na tej samej pogodzie i cenach – zobaczysz, która wychodzi taniej i dlaczego.
        </p>
      )}

      {response && c && rows && series && charts && (
        <div className={loading ? 'results loading' : 'results'}>
          <p className="muted">
            {estate.name}, doba {response.ruleBased.result.timeline.date} – ta sama pogoda i ceny dla obu strategii.{' '}
            {priceCaption(response.ruleBased.priceSource)}
          </p>
          {applied && <p className="notice">Obie doby policzone z ustawieniami: {applied}</p>}
          {fallback && <p className="notice" role="status">{fallback}</p>}
          <table className="comparison-table">
            <thead>
              <tr><th /><th>regułowa</th><th>cenowa</th><th>różnica <span className="muted">(cenowa − regułowa)</span></th></tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.label}>
                  <th scope="row">{row.label}{row.hint && <div className="muted row-hint">{row.hint}</div>}</th>
                  {strategies.map(strategy => (
                    <td key={strategy} className={row.better === strategy ? 'better' : undefined}
                      title={row.better === strategy ? 'lepsza wartość' : undefined}>
                      {strategy === 'RULE_BASED' ? row.rule : row.price}
                    </td>
                  ))}
                  <td>{row.difference}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="verdict">{verdict(response)}</p>
          {Math.abs(c.finalSocDifferenceKwh) >= 1 && (
            <p className="muted note">
              Strategie kończą dobę z innym stanem magazynu ({formatKwh(c.ruleFinalSocKwh)} i {formatKwh(c.priceFinalSocKwh)}).
              Energia, która została, przyda się następnego dnia, dlatego wyceniamy ją po średniej cenie doby
              ({formatPln(c.averagePricePlnPerKwh)}/kWh) i odejmujemy od kosztu.
            </p>
          )}

          <h3>Koszt doby narastająco</h3>
          <Chart option={charts.cost} height={240} label="Wykres kosztu doby narastająco dla obu strategii" />

          <h3>Magazyn obu strategii na tle ceny</h3>
          <Chart option={charts.battery} height={240} label="Wykres stanu magazynu obu strategii i ceny energii" />

          <h3>Dzienniki doby</h3>
          <div className="comparison-logs">
            <CompactEventLog title={`Strategia ${STRATEGY_LABEL.RULE_BASED}`} response={response.ruleBased} labels={series.labels} />
            <CompactEventLog title={`Strategia ${STRATEGY_LABEL.PRICE_BASED}`} response={response.priceBased} labels={series.labels} />
          </div>
        </div>
      )}
    </section>
  )
}
