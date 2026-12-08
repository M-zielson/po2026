import type { PriceSource, SimulationRequest, WeatherSource } from '../types'
import { Switch } from './Switch'

const WEATHER: Record<WeatherSource, string> = { openmeteo: 'prawdziwa', synthetic: 'syntetyczna' }
const PRICES: Record<PriceSource, string> = { pse: 'rynkowe RCE', synthetic: 'syntetyczne' }

/** Skąd wziąć pogodę i ceny: wspólne dla panelu i porównania strategii. */
export function DataSources({ request, onChange }: {
  request: SimulationRequest
  onChange: (request: SimulationRequest) => void
}) {
  return <>
    <Switch label="Pogoda" value={request.weather ?? 'openmeteo'} options={WEATHER}
      onChange={weather => onChange({ ...request, weather })} />
    <Switch label="Ceny prądu" value={request.prices ?? 'pse'} options={PRICES}
      onChange={prices => onChange({ ...request, prices })} />
  </>
}
