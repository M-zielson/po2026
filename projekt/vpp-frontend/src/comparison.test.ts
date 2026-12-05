import { describe, expect, it } from 'vitest'
import { comparisonRows, cumulativeCostPln, stepHours, toComparisonSeries, verdict } from './comparison'
import type { ComparisonResponse, DayMetrics, SimulationResponse, StepResult, StrategyComparison } from './types'

/** Krok 15 min o podanej wymianie z siecią (+ pobór, − oddawanie), cenie i stanie magazynu. */
function step(time: string, gridKw: number, price: number, soc = 0): StepResult {
  return {
    time, step: 'PT15M', flows: [], productionKw: 0, consumptionKw: 0, batteryKw: 0, gridKw, batterySocKwh: soc,
    conditions: { time, pricePlnPerKwh: price, weather: { time, tiltedIrradianceWm2: 0, windSpeed80mMs: 0, temperatureC: 0, cloudCoverPct: 0 } },
  }
}

const metrics = (m: Partial<DayMetrics>): DayMetrics => ({
  productionKwh: 0, consumptionKwh: 0, importKwh: 0, exportKwh: 0, batteryChargeKwh: 0, batteryDischargeKwh: 0,
  selfSufficiency: null, selfConsumption: null, importCostPln: 0, exportRevenuePln: 0, netCostPln: 0,
  peakImportKw: 0, peakExportKw: 0, ...m,
})

function day(steps: StepResult[], m: Partial<DayMetrics>): SimulationResponse {
  return {
    result: { timeline: { date: '2025-06-21', step: 'PT15M', zone: 'Europe/Warsaw' }, settings: {} as never, steps },
    metrics: metrics(m), events: [], priceSource: { origin: 'SYNTHETIC', note: null },
  }
}

const COMPARISON: StrategyComparison = {
  averagePricePlnPerKwh: 0.6, ruleFinalSocKwh: 0, priceFinalSocKwh: 10,
  ruleAdjustedCostPln: 6, priceAdjustedCostPln: 4, netCostDifferencePln: 4, adjustedCostDifferencePln: -2,
  importDifferenceKwh: 10, exportDifferenceKwh: 0, selfSufficiencyDifference: -0.252, peakImportDifferenceKw: 40,
  finalSocDifferenceKwh: 10, cheaper: 'PRICE_BASED',
}

// Ten sam scenariusz co StrategyComparisonTest po stronie Javy: ceny 0,40 i 0,80 zł.
const RESPONSE: ComparisonResponse = {
  ruleBased: day([step('2025-06-20T22:00:00Z', 20, 0.4), step('2025-06-20T22:15:00Z', 20, 0.8)],
    { netCostPln: 6, importKwh: 10, peakImportKw: 20, selfSufficiency: 0.636 }),
  priceBased: day([step('2025-06-20T22:00:00Z', 60, 0.4, 10), step('2025-06-20T22:15:00Z', 20, 0.8, 10)],
    { netCostPln: 10, importKwh: 20, peakImportKw: 60, selfSufficiency: 0.384 }),
  comparison: COMPARISON,
}

describe('porównanie strategii', () => {
  it('długość kroku z zapisu ISO-8601', () => {
    expect(stepHours('PT15M')).toBe(0.25)
    expect(stepHours('PT1H')).toBe(1)
    expect(stepHours('PT1H30M')).toBe(1.5)
    expect(() => stepHours('P1D')).toThrow('P1D')
  })

  it('koszt narastająco: 20 kW × 0,25 h × 0,40 zł = 2 zł, potem + 4 zł', () => {
    expect(cumulativeCostPln(RESPONSE.ruleBased.result.steps)).toEqual([2, 6])
  })

  it('eksport obniża koszt narastająco', () => {
    expect(cumulativeCostPln([step('2025-06-21T10:00:00Z', -40, 0.5)])).toEqual([-5])
  })

  it('serie wykresów: koszt kończy się kosztem dnia z metryk, magazyn i cena z kroków', () => {
    const series = toComparisonSeries(RESPONSE)
    expect(series.labels).toEqual(['00:00', '00:15'])
    expect(series.ruleCostPln.at(-1)).toBeCloseTo(RESPONSE.ruleBased.metrics.netCostPln)
    expect(series.priceCostPln.at(-1)).toBeCloseTo(RESPONSE.priceBased.metrics.netCostPln)
    expect(series.priceSocKwh).toEqual([10, 10])
    expect(series.pricePlnPerKwh).toEqual([0.4, 0.8])
  })

  it('tabela: różnice ze znakiem i lepsza wartość w każdym wierszu', () => {
    const rows = Object.fromEntries(comparisonRows(RESPONSE).map(row => [row.label, row]))
    expect(rows['Koszt dnia'].difference.replace(/ /g, ' ')).toBe('+4,00 zł')
    expect(rows['Koszt dnia'].better).toBe('RULE_BASED')
    expect(rows['Koszt z korektą o magazyn'].difference.replace(/ /g, ' ')).toBe('−2,00 zł')
    expect(rows['Koszt z korektą o magazyn'].better).toBe('PRICE_BASED')
    expect(rows['Samowystarczalność'].difference).toBe('−25,2 pp')
    expect(rows['Samowystarczalność'].better).toBe('RULE_BASED')
    expect(rows['Szczyt importu'].better).toBe('RULE_BASED')
    expect(rows['Eksport do sieci'].better).toBeNull()
    expect(rows['Eksport do sieci'].difference.replace(/ /g, ' ')).toBe('±0,0 kWh')
  })

  it('brak samowystarczalności to kreska i brak oceny', () => {
    const response = { ...RESPONSE, comparison: { ...COMPARISON, selfSufficiencyDifference: null },
      ruleBased: { ...RESPONSE.ruleBased, metrics: metrics({ selfSufficiency: null }) } }
    const row = comparisonRows(response).find(r => r.label === 'Samowystarczalność')!
    expect(row.difference).toBe('—')
    expect(row.better).toBeNull()
  })

  it('werdykt po korekcie o magazyn', () => {
    expect(verdict(RESPONSE).replace(/ /g, ' ')).toBe('Po korekcie o magazyn taniej wychodzi strategia cenowa – o 2,00 zł.')
    expect(verdict({ ...RESPONSE, comparison: { ...COMPARISON, cheaper: null } })).toContain('tyle samo')
  })
})
