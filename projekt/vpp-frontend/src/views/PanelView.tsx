import { useEffect, useMemo, useState } from 'react'
import { batteryWasActive, toChartSeries } from '../chartData'
import { batteryChart, conditionsChart, DARK, LIGHT, powerChart } from '../chartOptions'
import { Chart } from '../components/Chart'
import { KpiCards } from '../components/KpiCards'
import type { EstateConfig, StrategyType, WeatherSource } from '../types'
import { DEFAULT_REQUEST, type SimulationState } from '../useSimulation'

/** Jasny / ciemny motyw strony – wykresy dobierają do niego kolory. */
function usePrefersDark(): boolean {
  const query = '(prefers-color-scheme: dark)'
  const [dark, setDark] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const onChange = () => setDark(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
  return dark
}

/** Panel operatora: wybór dnia, pogody i strategii, karty KPI i trzy wykresy doby. */
export function PanelView({ estate, simulation }: { estate: EstateConfig; simulation: SimulationState }) {
  const { response, loading, error, run } = simulation
  const shown = response?.result
  // Formularz startuje od dnia, który jest już policzony (np. po powrocie z widoku osiedla).
  const [date, setDate] = useState(shown?.timeline.date ?? DEFAULT_REQUEST.date)
  const [weather, setWeather] = useState<WeatherSource>(DEFAULT_REQUEST.weather ?? 'openmeteo')
  const [strategy, setStrategy] = useState<StrategyType>(shown?.settings.strategy ?? 'RULE_BASED')
  const colors = usePrefersDark() ? DARK : LIGHT

  const series = useMemo(() => (response ? toChartSeries(response.result) : null), [response])
  const charts = useMemo(
    () =>
      series && {
        power: powerChart(series, colors),
        battery: batteryChart(series, colors),
        conditions: conditionsChart(series, colors),
      },
    [series, colors],
  )

  const shownDate = response?.result.timeline.date

  return (
    <section className="panel">
      <form
        className="controls"
        onSubmit={(e) => {
          e.preventDefault()
          void run({ date, weather, strategy })
        }}
      >
        <label>
          Dzień <input type="date" value={date} required onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Pogoda{' '}
          <select value={weather} onChange={(e) => setWeather(e.target.value as WeatherSource)}>
            <option value="openmeteo">prawdziwa (Open-Meteo)</option>
            <option value="synthetic">syntetyczna</option>
          </select>
        </label>
        <label>
          Strategia{' '}
          <select value={strategy} onChange={(e) => setStrategy(e.target.value as StrategyType)}>
            <option value="RULE_BASED">regułowa</option>
            <option value="PRICE_BASED" disabled>
              cenowa (od M3)
            </option>
          </select>
        </label>
        <button type="submit" disabled={loading || !date}>
          {loading ? 'Liczę…' : 'Symuluj'}
        </button>
      </form>

      {error && <p className="error">{error}</p>}

      {response && charts && series && (
        <div className={loading ? 'results loading' : 'results'}>
          <p className="muted">
            {estate.name}, doba {shownDate} ({series.labels.length} kroków po 15 min)
          </p>
          <KpiCards metrics={response.metrics} />

          <h3>Moc osiedla</h3>
          <Chart option={charts.power} label="Wykres mocy osiedla w ciągu doby" />

          <h3>Magazyn energii</h3>
          {!batteryWasActive(series) && (
            <p className="muted note">
              Magazyn nie pracował tej doby – nie było nadwyżki produkcji do zmagazynowania albo osiedle nie ma magazynu.
            </p>
          )}
          <Chart option={charts.battery} height={220} label="Wykres stanu magazynu energii" />

          <h3>Cena energii i słońce</h3>
          <Chart option={charts.conditions} height={220} label="Wykres ceny energii i promieniowania" />
        </div>
      )}
    </section>
  )
}
