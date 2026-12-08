import { useMemo } from 'react'
import { batteryWasActive, type ChartSeries } from '../chartData'
import {
  BAND_LABEL_STEPS, batteryChart, conditionsChart, currentStepLine, DARK, fitBandLabels, LIGHT, powerChart,
} from '../chartOptions'
import { Chart } from '../components/Chart'
import { DayPicker } from '../components/DayPicker'
import { EventLog } from '../components/EventLog'
import { KpiCards } from '../components/KpiCards'
import { OperatorControls } from '../components/OperatorControls'
import { outageBands, settingsCaption } from '../operatorSettings'
import type { SimulationSession } from '../simulationSession'
import { priceCaption, priceFallbackNotice } from '../prices'
import type { AssetOutage, DayRange, EstateConfig, PriceSource, StrategyType, WeatherSource } from '../types'
import { useMediaQuery, usePrefersDark } from '../useMediaQuery'

/** Panel operatora: wybór dnia, pogody, cen i strategii, sterowanie i awarie, karty KPI, dziennik zdarzeń i trzy wykresy doby. */
export function PanelView({ estate, days, session, series }: {
  estate: EstateConfig
  days: DayRange
  session: SimulationSession
  series: ChartSeries | null
}) {
  const { request, setRequest, response, loading, error, run, shownRequest, index, selectStep } = session
  const { date, weather, prices, strategy } = request
  const colors = usePrefersDark() ? DARK : LIGHT
  const labelSteps = useMediaQuery('(max-width: 1100px)') ? BAND_LABEL_STEPS.narrow : BAND_LABEL_STEPS.wide
  // Z odpowiedzi, nie z formularza: formularz mógł się zmienić od ostatniego „Symuluj”.
  const settings = response?.result.settings
  const charts = useMemo(() => {
    if (!series || !settings) return null
    const { outages, exportLimitKw } = settings
    const isBattery = (id: string) => estate.assets.some(asset => asset.id === id && asset.type === 'BATTERY')
    const bands = (shown: AssetOutage[]) =>
      fitBandLabels(outageBands(shown, series.labels, estate.assets), series.labels.length, labelSteps)
    return {
      power: powerChart(series, colors, bands(outages), exportLimitKw),
      battery: batteryChart(series, colors, bands(outages.filter(outage => isBattery(outage.assetId)))),
      conditions: conditionsChart(series, colors),
    }
  }, [series, settings, colors, estate, labelSteps])
  const now = useMemo(() => currentStepLine(index, colors), [index, colors])

  const shownDate = response?.result.timeline.date
  const fallback = response && priceFallbackNotice(response.priceSource)
  const applied = settings && settingsCaption(settings, estate.assets)

  return (
    <section className="panel">
      <form
        className="controls"
        onSubmit={(e) => {
          e.preventDefault()
          void run(request)
        }}
      >
        <DayPicker value={date} range={days} onChange={day => setRequest({ ...request, date: day })} />
        <label>
          Pogoda{' '}
          <select value={weather} onChange={e => setRequest({ ...request, weather: e.target.value as WeatherSource })}>
            <option value="openmeteo">prawdziwa (Open-Meteo)</option>
            <option value="synthetic">syntetyczna</option>
          </select>
        </label>
        <label>
          Ceny{' '}
          <select value={prices} onChange={e => setRequest({ ...request, prices: e.target.value as PriceSource })}>
            <option value="pse">rynkowe RCE (PSE)</option>
            <option value="synthetic">syntetyczne</option>
          </select>
        </label>
        <label>
          Strategia{' '}
          <select value={strategy} onChange={e => setRequest({ ...request, strategy: e.target.value as StrategyType })}>
            <option value="RULE_BASED">regułowa</option>
            <option value="PRICE_BASED">cenowa</option>
          </select>
        </label>
        <button type="submit" disabled={loading}>
          {loading ? 'Liczę…' : 'Symuluj'}
        </button>
        <OperatorControls assets={estate.assets} request={request} onChange={setRequest} />
      </form>

      {error && <p className="error">{error}</p>}

      {response && charts && series && (
        <div className={loading ? 'results loading' : 'results'}>
          <p className="muted">
            {estate.name}, doba {shownDate} ({series.labels.length} kroków po 15 min)
          </p>
          {applied && <p className="notice">Doba policzona z ustawieniami: {applied}</p>}
          {fallback && <p className="notice" role="status">{fallback}</p>}
          <KpiCards metrics={response.metrics} />
          <EventLog response={response} request={shownRequest} labels={series.labels}
            index={index} onSelect={selectStep} />

          <h3>Moc osiedla</h3>
          <Chart option={charts.power} overlay={now} label="Wykres mocy osiedla w ciągu doby" />

          <h3>Magazyn energii</h3>
          {!batteryWasActive(series) && (
            <p className="muted note">
              Magazyn nie pracował tej doby – nie było nadwyżki produkcji do zmagazynowania albo osiedle nie ma magazynu.
            </p>
          )}
          <Chart option={charts.battery} overlay={now} height={220} label="Wykres stanu magazynu energii" />

          <h3>Cena energii i słońce</h3>
          <p className="muted note">{priceCaption(response.priceSource)}</p>
          <Chart option={charts.conditions} overlay={now} height={220} label="Wykres ceny energii i promieniowania" />
        </div>
      )}
    </section>
  )
}
