import { formatKw, formatKwh } from './format'
import { IDLE_KW, injection } from './scene/flows'
import type { AssetConfig, StepResult } from './types'

/** Co robi obiekt w wybranym kwadransie: nazwa wielkości i wartość. */
export interface Reading {
  name: string
  value: string
}

/** Odczyt zależy od rodzaju obiektu: magazyn ma kierunek pracy i stan, wiatrak wiatr, budynek zużycie i panele. */
export function assetReading(asset: AssetConfig, step: StepResult): Reading[] {
  const flow = step.flows.find(f => f.assetId === asset.id)
  if (!flow) return []
  const net = injection(flow)
  const idle = Math.abs(net) < IDLE_KW
  switch (asset.type) {
    case 'BATTERY':
      return [
        idle ? { name: 'magazyn', value: 'bez pracy' } : { name: net < 0 ? 'ładowanie' : 'rozładowanie', value: formatKw(Math.abs(net)) },
        { name: 'energia w magazynie', value: formatKwh(step.batterySocKwh) },
      ]
    case 'GRID':
      return [idle ? { name: 'sieć', value: 'bez wymiany' } : { name: net > 0 ? 'import' : 'eksport', value: formatKw(Math.abs(net)) }]
    case 'WIND_TURBINE':
      return [
        { name: 'produkcja', value: formatKw(flow.productionKw) },
        {
          name: 'wiatr na 80 m',
          value: `${step.conditions.weather.windSpeed80mMs.toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m/s`,
        },
      ]
    default:
      return [
        ...(asset.pvPeakKw > 0 ? [{ name: 'panele', value: formatKw(flow.productionKw) }] : []),
        { name: 'zużycie', value: formatKw(flow.consumptionKw) },
      ]
  }
}
