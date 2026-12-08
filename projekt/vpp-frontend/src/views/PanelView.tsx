import { useMemo } from 'react'
import { batteryWasActive, type ChartSeries } from '../chartData'
import {
  BAND_LABEL_STEPS, batteryChart, conditionsChart, currentStepLine, fitBandLabels, powerChart,
} from '../chartOptions'
import { STRATEGY_HINT, STRATEGY_LABEL } from '../comparison'
import { CalculationError } from '../components/CalculationError'
import { Chart } from '../components/Chart'
import { DataSources } from '../components/DataSources'
import { DayPicker } from '../components/DayPicker'
import { EventLog } from '../components/EventLog'
import { KpiCards } from '../components/KpiCards'
import { OperatorControls } from '../components/OperatorControls'
import { Switch } from '../components/Switch'
import { dayChange } from '../dayChange'
import { outageBands } from '../operatorSettings'
import { DARK, LIGHT } from '../palette'
import type { SimulationSession } from '../simulationSession'
import { priceCaption, priceFallbackNotice } from '../prices'
import type { AssetOutage, DayRange, EstateConfig } from '../types'
import { useMediaQuery, usePrefersDark } from '../useMediaQuery'

/**
 * Panel operatora: wybór dnia, pogody, cen i strategii, sterowanie i awarie, karty KPI, dziennik zdarzeń i trzy wykresy doby.
 * Nie ma przycisku liczenia: każda zmiana w formularzu od razu przelicza dobę (simulationSession.ts).
 */
export function PanelView({ estate, days, session, series }: {
  estate: EstateConfig
  days: DayRange
  session: SimulationSession
  series: ChartSeries | null
}) {
  const { request, setRequest, response, baseline, loading, shownRequest, index, selectStep } = session
  const { date, strategy = 'RULE_BASED' } = request
  const colors = usePrefersDark() ? DARK : LIGHT
  const labelSteps = useMediaQuery('(max-width: 1100px)') ? BAND_LABEL_STEPS.narrow : BAND_LABEL_STEPS.wide
  // Z odpowiedzi, nie z formularza: po błędzie zostaje poprzedni wynik, a formularz ma już nowe ustawienia.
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
  const change = useMemo(() => response && dayChange(baseline, response), [baseline, response])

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

      {response && charts && series && (
        <div className={loading ? 'results loading' : 'results'}>
          <p className="muted">
            {estate.name}, doba {shownDate} ({series.labels.length} kroków po 15 min)
          </p>
          {fallback && <p className="notice" role="status">{fallback}</p>}
          <KpiCards metrics={response.metrics} change={change} />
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
