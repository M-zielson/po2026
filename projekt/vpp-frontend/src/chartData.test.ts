import { describe, expect, it } from 'vitest'
import { batteryWasActive, localTimeLabel, toChartSeries } from './chartData'
import { batteryChart, conditionsChart, LIGHT, powerChart } from './chartOptions'
import type { SimulationResult, StepResult } from './types'

const ZONE = 'Europe/Warsaw'
const QUARTER_MS = 15 * 60 * 1000

/** Krok z zachowanym bilansem: gridKw = zużycie + bateria − produkcja. */
function step(time: string, productionKw: number, consumptionKw: number, batteryKw = 0, socKwh = 0): StepResult {
  return {
    time,
    step: 'PT15M',
    conditions: {
      time,
      weather: { time, tiltedIrradianceWm2: 500, windSpeed80mMs: 4, temperatureC: 15, cloudCoverPct: 20 },
      pricePlnPerKwh: 0.6,
    },
    flows: [],
    productionKw,
    consumptionKw,
    batteryKw,
    gridKw: consumptionKw + batteryKw - productionKw,
    batterySocKwh: socKwh,
  }
}

/** Doba o podanej liczbie kroków zaczynająca się w podanej chwili UTC (lokalna północ). */
function day(date: string, startUtc: string, count: number): SimulationResult {
  const start = Date.parse(startUtc)
  const steps = Array.from({ length: count }, (_, i) =>
    step(new Date(start + i * QUARTER_MS).toISOString(), 0, 10))
  return {
    timeline: { date, step: 'PT15M', zone: ZONE },
    settings: { strategy: 'RULE_BASED', batteryMode: 'AUTO', outages: [], exportLimitKw: null, seed: 42 },
    steps,
  }
}

describe('etykiety czasu w strefie osiedla', () => {
  it('czas UTC zamieniony na lokalny – lato UTC+2, zima UTC+1', () => {
    expect(localTimeLabel('2025-06-21T10:00:00Z', ZONE)).toBe('12:00')
    expect(localTimeLabel('2026-01-15T10:00:00Z', ZONE)).toBe('11:00')
  })

  it('zwykła doba: 96 kroków od 00:00 do 23:45', () => {
    const labels = toChartSeries(day('2025-06-21', '2025-06-20T22:00:00Z', 96)).labels

    expect(labels).toHaveLength(96)
    expect(labels[0]).toBe('00:00')
    expect(labels[48]).toBe('12:00')
    expect(labels[95]).toBe('23:45')
  })

  it('zmiana czasu na letni: 92 kroki, godzina 02:xx nie istnieje', () => {
    const labels = toChartSeries(day('2025-03-30', '2025-03-29T23:00:00Z', 92)).labels

    expect(labels).toHaveLength(92)
    expect(labels).toContain('01:45')
    expect(labels).not.toContain('02:00')
    expect(labels).toContain('03:00')
    expect(labels[91]).toBe('23:45')
  })

  it('zmiana czasu na zimowy: 100 kroków, powtórzona 02:xx ma dopisek „(2)”', () => {
    const labels = toChartSeries(day('2025-10-26', '2025-10-25T22:00:00Z', 100)).labels

    expect(labels).toHaveLength(100)
    expect(labels.filter((l) => l.startsWith('02:15'))).toEqual(['02:15', '02:15 (2)'])
    expect(new Set(labels).size).toBe(100)
  })
})

describe('serie wykresów', () => {
  it('gridKw rozbity na import i eksport, oba nieujemne', () => {
    const result = day('2025-06-21', '2025-06-20T22:00:00Z', 0)
    result.steps = [
      step('2025-06-20T22:00:00Z', 0, 20), // import 20
      step('2025-06-20T22:15:00Z', 60, 25), // eksport 35
    ]

    const s = toChartSeries(result)

    expect(s.importKw).toEqual([20, 0])
    expect(s.exportKw).toEqual([0, 35])
    expect(s.productionKw).toEqual([0, 60])
    expect(s.consumptionKw).toEqual([20, 25])
    expect(s.pricePlnPerKwh).toEqual([0.6, 0.6])
    expect(s.irradianceWm2).toEqual([500, 500])
  })

  it('magazyn bez pracy jest rozpoznawany (silnik bez podłączonej baterii)', () => {
    const idle = toChartSeries(day('2025-06-21', '2025-06-20T22:00:00Z', 4))
    const active = day('2025-06-21', '2025-06-20T22:00:00Z', 0)
    active.steps = [step('2025-06-20T22:00:00Z', 40, 20, 10, 2.5)]

    expect(batteryWasActive(idle)).toBe(false)
    expect(batteryWasActive(toChartSeries(active))).toBe(true)
  })

  it('opcje wykresów mają oś czasu z etykietami i oczekiwane serie', () => {
    const s = toChartSeries(day('2025-06-21', '2025-06-20T22:00:00Z', 96))

    const power = powerChart(s, LIGHT) as { xAxis: { data: string[] }; series: { name: string }[] }
    expect(power.xAxis.data).toHaveLength(96)
    expect(power.series.map((x) => x.name)).toEqual(['Produkcja', 'Zużycie', 'Import z sieci', 'Eksport do sieci'])
    expect((batteryChart(s, LIGHT) as { series: unknown[] }).series).toHaveLength(2)
    expect((conditionsChart(s, LIGHT) as { series: unknown[] }).series).toHaveLength(2)
  })
})
