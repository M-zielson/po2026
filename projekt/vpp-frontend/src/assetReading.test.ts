import { describe, expect, it } from 'vitest'
import { assetReading } from './assetReading'
import type { AssetConfig, AssetType, StepResult } from './types'

function asset(type: AssetType, pvPeakKw = 0): AssetConfig {
  return { id: 'a', type, name: 'Obiekt', pvPeakKw, ratedPowerKw: 0, capacityKwh: 0, dwellings: 0, position: { x: 0, z: 0 } }
}

function step(type: AssetType, productionKw: number, consumptionKw: number): StepResult {
  return {
    flows: [{ assetId: 'a', type, productionKw, consumptionKw }],
    batterySocKwh: 120, conditions: { weather: { windSpeed80mMs: 7 } },
  } as StepResult
}

describe('odczyt obiektu w wybranym kwadransie', () => {
  it('budynek z panelami ma produkcję i zużycie, bez paneli samo zużycie', () => {
    expect(assetReading(asset('HOUSE', 8), step('HOUSE', 5, 1.5))).toEqual([
      { name: 'panele', value: '5,0 kW' }, { name: 'zużycie', value: '1,5 kW' },
    ])
    expect(assetReading(asset('HOUSE'), step('HOUSE', 0, 1.5))).toEqual([{ name: 'zużycie', value: '1,5 kW' }])
  })

  it('magazyn pokazuje kierunek pracy i energię', () => {
    const energy = { name: 'energia w magazynie', value: '120,0 kWh' }
    expect(assetReading(asset('BATTERY'), step('BATTERY', 0, 40))).toEqual([{ name: 'ładowanie', value: '40,0 kW' }, energy])
    expect(assetReading(asset('BATTERY'), step('BATTERY', 40, 0))).toEqual([{ name: 'rozładowanie', value: '40,0 kW' }, energy])
    expect(assetReading(asset('BATTERY'), step('BATTERY', 0, 0))).toEqual([{ name: 'magazyn', value: 'bez pracy' }, energy])
  })

  it('przyłącze odróżnia import od eksportu', () => {
    expect(assetReading(asset('GRID'), step('GRID', 30, 0))).toEqual([{ name: 'import', value: '30,0 kW' }])
    expect(assetReading(asset('GRID'), step('GRID', 0, 30))).toEqual([{ name: 'eksport', value: '30,0 kW' }])
    expect(assetReading(asset('GRID'), step('GRID', 0, 0))).toEqual([{ name: 'sieć', value: 'bez wymiany' }])
  })

  it('wiatrak ma obok mocy prędkość wiatru', () => {
    expect(assetReading(asset('WIND_TURBINE'), step('WIND_TURBINE', 90, 0))).toEqual([
      { name: 'produkcja', value: '90,0 kW' }, { name: 'wiatr na 80 m', value: '7,0 m/s' },
    ])
  })

  it('obiekt, którego nie ma w wyniku, nie ma odczytu', () => {
    expect(assetReading({ ...asset('HOUSE'), id: 'inny' }, step('HOUSE', 1, 1))).toEqual([])
  })
})
