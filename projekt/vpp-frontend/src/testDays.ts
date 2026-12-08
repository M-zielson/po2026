import type { OperatorSettings, SimulationResponse, StepResult } from './types'

/** Wyniki do testów: doba w Warszawie z podaną liczbą kwadransów od lokalnej północy. */

/** Północe lokalne w UTC: zwykła doba letnia i oba dni zmiany czasu. */
const MIDNIGHT_UTC: Record<string, string> = {
  '2025-06-21': '2025-06-20T22:00:00Z',
  '2025-03-30': '2025-03-29T23:00:00Z',
  '2025-10-26': '2025-10-25T22:00:00Z',
}

/** Doba z mocą na przyłączu (+ import, − eksport) i ceną dla kolejnych kwadransów; metryki liczone jak na serwerze. */
export function testDay({ date = '2025-06-21', count = 96, settings = {}, grid = () => 0, price = () => 0.5, finalSocKwh = 0 }: {
  date?: string
  count?: number
  settings?: Partial<OperatorSettings>
  grid?: (i: number) => number
  price?: (i: number) => number
  finalSocKwh?: number
} = {}): SimulationResponse {
  const start = Date.parse(MIDNIGHT_UTC[date])
  const steps = Array.from({ length: count }, (_, i) => {
    const time = new Date(start + i * 15 * 60_000).toISOString()
    return {
      time, step: 'PT15M', conditions: { time, pricePlnPerKwh: price(i) }, gridKw: grid(i),
      batterySocKwh: i === count - 1 ? finalSocKwh : 0,
    } as StepResult
  })
  const sum = (value: (step: StepResult) => number) => steps.reduce((total, step) => total + value(step) / 4, 0)
  const importCostPln = sum(s => Math.max(s.gridKw, 0) * s.conditions.pricePlnPerKwh)
  const exportRevenuePln = sum(s => Math.max(-s.gridKw, 0) * s.conditions.pricePlnPerKwh)
  return {
    result: {
      timeline: { date, step: 'PT15M', zone: 'Europe/Warsaw' },
      settings: { strategy: 'RULE_BASED', batteryMode: 'AUTO', outages: [], exportLimitKw: null, seed: 42, ...settings },
      steps,
    },
    metrics: {
      importKwh: sum(s => Math.max(s.gridKw, 0)), exportKwh: sum(s => Math.max(-s.gridKw, 0)),
      importCostPln, exportRevenuePln, netCostPln: importCostPln - exportRevenuePln, selfSufficiency: 0.5,
    },
  } as SimulationResponse
}
