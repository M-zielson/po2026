import type { AssetConfig, StepResult } from '../types'
import { IDLE_KW } from './flows'

/**
 * Wygląd obiektów makiety w jednym kwadransie – czyste funkcje, liczone z wyniku symulacji.
 */

export type BatteryMode = 'charge' | 'discharge' | 'idle'
export type GridMode = 'import' | 'export' | 'idle'

export interface AssetLook {
  /** Awaria w tym kwadransie: panele budynku, łopaty wiatraka albo bryła magazynu świecą na czerwono. */
  failed: boolean
  /** Świecenie paneli 0–1: produkcja / moc szczytowa paneli. */
  pvGlow: number
  /** Odsetek zapalonych okien 0–1 (tylko po zmroku, rośnie ze zużyciem budynku). */
  windowsLit: number
  /** Obroty wirnika na sekundę (0 = stoi). */
  rotorRps: number
  /** Stan naładowania 0–1 i kierunek pracy – tylko magazyn. */
  battery?: { soc: number; mode: BatteryMode }
  /** Kierunek wymiany z siecią i jej względna moc 0–1 – tylko przyłącze. */
  grid?: { mode: GridMode; level: number }
}

/** Obroty wirnika przy mocy znamionowej i najmniejsze widoczne obroty (ok. 9 i 30 obr./min). */
const ROTOR_MIN_RPS = 0.15
const ROTOR_MAX_RPS = 0.5

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** Największe zużycie każdego obiektu w ciągu doby – skala zapalania okien. */
export function consumptionPeaks(steps: StepResult[]): Map<string, number> {
  const peaks = new Map<string, number>()
  for (const step of steps) {
    for (const flow of step.flows) {
      peaks.set(flow.assetId, Math.max(peaks.get(flow.assetId) ?? 0, flow.consumptionKw))
    }
  }
  return peaks
}

/**
 * Wygląd wszystkich obiektów w kroku.
 * @param daylight 0 – noc, 1 – dzień (z {@link skyLook}); okna świecą tylko po zmroku
 * @param peaks największe zużycie obiektów w dobie ({@link consumptionPeaks})
 * @param maxKw największa moc na kablu w dobie – skala świecenia przyłącza
 * @param failed id obiektów zepsutych w tym kroku (failedAssets z operatorSettings.ts)
 */
export function assetLooks(assets: AssetConfig[], step: StepResult, daylight: number,
  peaks: Map<string, number>, maxKw: number, failed: ReadonlySet<string>): Map<string, AssetLook> {
  const flows = new Map(step.flows.map((flow) => [flow.assetId, flow]))
  const capacity = assets.filter((a) => a.type === 'BATTERY').reduce((sum, a) => sum + a.capacityKwh, 0)
  const darkness = 1 - clamp01(daylight)
  const looks = new Map<string, AssetLook>()

  for (const asset of assets) {
    const flow = flows.get(asset.id)
    const production = flow?.productionKw ?? 0
    const consumption = flow?.consumptionKw ?? 0
    const look: AssetLook = { failed: failed.has(asset.id), pvGlow: 0, windowsLit: 0, rotorRps: 0 }

    switch (asset.type) {
      case 'APARTMENT_BLOCK':
      case 'HOUSE':
      case 'SCHOOL': {
        look.pvGlow = asset.pvPeakKw > 0 ? clamp01(production / asset.pvPeakKw) : 0
        const peak = peaks.get(asset.id) ?? 0
        look.windowsLit = peak > 0 ? darkness * clamp01(consumption / peak) : 0
        break
      }
      case 'WIND_TURBINE': {
        const ratio = asset.ratedPowerKw > 0 ? clamp01(production / asset.ratedPowerKw) : 0
        look.rotorRps = production > IDLE_KW ? ROTOR_MIN_RPS + (ROTOR_MAX_RPS - ROTOR_MIN_RPS) * ratio : 0
        break
      }
      case 'BATTERY': {
        const mode: BatteryMode = step.batteryKw > IDLE_KW ? 'charge' : step.batteryKw < -IDLE_KW ? 'discharge' : 'idle'
        look.battery = { soc: capacity > 0 ? clamp01(step.batterySocKwh / capacity) : 0, mode }
        break
      }
      case 'GRID': {
        const mode: GridMode = step.gridKw > IDLE_KW ? 'import' : step.gridKw < -IDLE_KW ? 'export' : 'idle'
        look.grid = { mode, level: maxKw > 0 ? clamp01(Math.abs(step.gridKw) / maxKw) : 0 }
        break
      }
    }
    looks.set(asset.id, look)
  }
  return looks
}

/**
 * Stała „kolejność zapalania” okna 0–1 (skrót FNV-1a z id obiektu i numeru okna).
 * Okno świeci, gdy jego ranga < odsetka zapalonych okien – przy odtwarzaniu doby okna
 * zapalają się i gasną zawsze w tym samym porządku, bez migotania.
 */
export function windowRank(assetId: string, index: number): number {
  let hash = 0x811c9dc5
  for (const char of `${assetId}#${index}`) {
    hash ^= char.charCodeAt(0)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0) / 0x1_0000_0000
}
