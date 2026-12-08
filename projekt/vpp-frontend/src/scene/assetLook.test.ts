import { describe, expect, it } from 'vitest'
import type { AssetConfig, AssetFlow, AssetType, StepResult } from '../types'
import { assetLooks, consumptionPeaks, windowRank } from './assetLook'

function asset(id: string, type: AssetType, extra: Partial<AssetConfig> = {}): AssetConfig {
  return { id, type, name: id, pvPeakKw: 0, ratedPowerKw: 0, capacityKwh: 0, dwellings: 0, position: { x: 0, z: 0 }, ...extra }
}

const ASSETS = [
  asset('block', 'APARTMENT_BLOCK', { pvPeakKw: 30, dwellings: 40 }),
  asset('wind', 'WIND_TURBINE', { ratedPowerKw: 50 }),
  asset('battery', 'BATTERY', { ratedPowerKw: 100, capacityKwh: 200 }),
  asset('grid', 'GRID'),
]

function step(flows: AssetFlow[], batteryKw: number, gridKw: number, batterySocKwh: number): StepResult {
  return {
    time: '2025-06-21T10:00:00Z', step: 'PT15M',
    conditions: { time: '', weather: { time: '', tiltedIrradianceWm2: 0, windSpeed80mMs: 0, temperatureC: 0, cloudCoverPct: 0 }, pricePlnPerKwh: 0.5 },
    flows, productionKw: 0, consumptionKw: 0, batteryKw, gridKw, batterySocKwh,
  }
}

const f = (assetId: string, type: AssetType, productionKw: number, consumptionKw: number): AssetFlow =>
  ({ assetId, type, productionKw, consumptionKw })

/** Żaden obiekt nie ma awarii. */
const NONE = new Set<string>()

describe('wygląd obiektów w kwadransie', () => {
  // Południe: panele bloku dają 24 z 30 kW, wiatrak 25 z 50 kW, magazyn ładuje 40 kW
  // do 150 z 200 kWh, eksport 20 kW przy największej mocy kabla w dobie 80 kW.
  const noon = step([
    f('block', 'APARTMENT_BLOCK', 24, 6), f('wind', 'WIND_TURBINE', 25, 0),
    f('battery', 'BATTERY', 0, 40), f('grid', 'GRID', 0, 20),
  ], 40, -20, 150)
  const peaks = new Map([['block', 12]])

  it('panele świecą proporcjonalnie do produkcji: 24 / 30 kW = 0,8', () => {
    expect(assetLooks(ASSETS, noon, 1, peaks, 80, NONE).get('block')!.pvGlow).toBeCloseTo(0.8)
  })

  it('w dzień okna nie świecą, nawet przy zużyciu', () => {
    expect(assetLooks(ASSETS, noon, 1, peaks, 80, NONE).get('block')!.windowsLit).toBe(0)
  })

  it('po zmroku świeci tyle okien, ile wynosi zużycie względem szczytu doby: 6 / 12 kW = 0,5', () => {
    expect(assetLooks(ASSETS, noon, 0, peaks, 80, NONE).get('block')!.windowsLit).toBeCloseTo(0.5)
  })

  it('wirnik: pół mocy znamionowej → obroty w połowie między 0,15 a 0,5 obr./s', () => {
    expect(assetLooks(ASSETS, noon, 1, peaks, 80, NONE).get('wind')!.rotorRps).toBeCloseTo(0.325)
  })

  it('wirnik stoi, gdy wiatrak nie produkuje (wiatr poniżej progu startu)', () => {
    const calm = step([f('wind', 'WIND_TURBINE', 0, 0)], 0, 0, 0)
    expect(assetLooks(ASSETS, calm, 1, peaks, 80, NONE).get('wind')!.rotorRps).toBe(0)
  })

  it('magazyn: 150 / 200 kWh = 0,75 i ładowanie', () => {
    expect(assetLooks(ASSETS, noon, 1, peaks, 80, NONE).get('battery')!.battery).toEqual({ soc: 0.75, mode: 'charge' })
  })

  it('przyłącze: eksport 20 kW przy skali 80 kW → 0,25', () => {
    expect(assetLooks(ASSETS, noon, 1, peaks, 80, NONE).get('grid')!.grid).toEqual({ mode: 'export', level: 0.25 })
  })

  it('wieczór: magazyn oddaje, sieć importuje', () => {
    const evening = step([f('battery', 'BATTERY', 50, 0), f('grid', 'GRID', 30, 0)], -50, 30, 60)
    const looks = assetLooks(ASSETS, evening, 0, peaks, 80, NONE)
    expect(looks.get('battery')!.battery!.mode).toBe('discharge')
    expect(looks.get('grid')!.grid!.mode).toBe('import')
  })

  it('awaria dotyczy tylko zepsutego obiektu i nie gasi okien budynku', () => {
    const looks = assetLooks(ASSETS, noon, 0, peaks, 80, new Set(['block']))
    expect(looks.get('block')).toMatchObject({ failed: true, windowsLit: 0.5 })
    expect(looks.get('wind')!.failed).toBe(false)
  })

  it('szczyt zużycia każdego obiektu w dobie', () => {
    const steps = [
      step([f('block', 'APARTMENT_BLOCK', 0, 5)], 0, 5, 0),
      step([f('block', 'APARTMENT_BLOCK', 0, 9)], 0, 9, 0),
    ]
    expect(consumptionPeaks(steps).get('block')).toBe(9)
  })
})

describe('kolejność zapalania okien', () => {
  it('stała dla tego samego okna i z zakresu 0–1', () => {
    expect(windowRank('block-1', 3)).toBe(windowRank('block-1', 3))
    for (let i = 0; i < 50; i++) {
      const rank = windowRank('block-1', i)
      expect(rank).toBeGreaterThanOrEqual(0)
      expect(rank).toBeLessThan(1)
    }
  })

  it('rozłożona równomiernie: przy połowie zapalonych świeci ok. połowa z 400 okien', () => {
    const lit = Array.from({ length: 400 }, (_, i) => windowRank(`block-${i % 4}`, i)).filter((r) => r < 0.5).length
    expect(lit).toBeGreaterThan(160)
    expect(lit).toBeLessThan(240)
  })
})
