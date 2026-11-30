import { useState } from 'react'
import { ApiError, simulate } from '../api'
import { formatKw, formatKwh, formatPercent, formatPln } from '../format'
import type { EstateConfig, SimulationResponse, WeatherSource } from '../types'

/**
 * Panel operatora – SZKIELET (krok 5 M2): wybór dnia i pogody, „Symuluj”, metryki doby jako liczby.
 * Krok 6 M2 doda wykresy (Apache ECharts), wybór strategii i karty KPI.
 */
export function PanelView({ estate }: { estate: EstateConfig }) {
  const [date, setDate] = useState('2025-06-21')
  const [weather, setWeather] = useState<WeatherSource>('openmeteo')
  const [response, setResponse] = useState<SimulationResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function run() {
    setLoading(true)
    setError(null)
    try {
      setResponse(await simulate({ date, weather }))
    } catch (e) {
      setResponse(null)
      setError(e instanceof ApiError ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  const m = response?.metrics

  return (
    <section className="panel">
      <h2>Panel operatora</h2>
      <p className="muted">
        {estate.assets.length} elementów, lokalizacja {estate.location.latitude.toFixed(4)},{' '}
        {estate.location.longitude.toFixed(4)} ({estate.location.zone})
      </p>

      <div className="controls">
        <label>
          Dzień{' '}
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Pogoda{' '}
          <select value={weather} onChange={(e) => setWeather(e.target.value as WeatherSource)}>
            <option value="openmeteo">prawdziwa (Open-Meteo)</option>
            <option value="synthetic">syntetyczna</option>
          </select>
        </label>
        <button onClick={run} disabled={loading || !date}>
          {loading ? 'Liczę…' : 'Symuluj'}
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      {m && response && (
        <table className="metrics">
          <tbody>
            <tr><th>Kroków doby</th><td>{response.result.steps.length}</td></tr>
            <tr><th>Produkcja</th><td>{formatKwh(m.productionKwh)}</td></tr>
            <tr><th>Zużycie</th><td>{formatKwh(m.consumptionKwh)}</td></tr>
            <tr><th>Import</th><td>{formatKwh(m.importKwh)}</td></tr>
            <tr><th>Eksport</th><td>{formatKwh(m.exportKwh)}</td></tr>
            <tr><th>Samowystarczalność</th><td>{formatPercent(m.selfSufficiency)}</td></tr>
            <tr><th>Autokonsumpcja</th><td>{formatPercent(m.selfConsumption)}</td></tr>
            <tr><th>Koszt dnia</th><td>{formatPln(m.netCostPln)}</td></tr>
            <tr><th>Szczyt importu</th><td>{formatKw(m.peakImportKw)}</td></tr>
          </tbody>
        </table>
      )}
    </section>
  )
}
