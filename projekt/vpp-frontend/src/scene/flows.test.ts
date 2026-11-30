import { describe, expect, it } from 'vitest'
import type { AssetFlow, AssetType, StepResult } from '../types'
import { cableFlows, dayMaxKw, flowLook, injection } from './flows'
import type { CableNetwork } from './network'

/** Trzy obiekty na jednej linii: przyłącza do magistrali w x = 0, 10, 20. */
const NETWORK: CableNetwork = {
  trunkZ: 0,
  spurs: [
    { id: 'spur-a', assetId: 'a', type: 'APARTMENT_BLOCK', points: [{ x: 0, z: 5 }, { x: 0, z: 0 }], joinX: 0 },
    { id: 'spur-b', assetId: 'b', type: 'BATTERY', points: [{ x: 10, z: 5 }, { x: 10, z: 0 }], joinX: 10 },
    { id: 'spur-g', assetId: 'g', type: 'GRID', points: [{ x: 20, z: 5 }, { x: 20, z: 0 }], joinX: 20 },
  ],
  trunk: [
    { id: 'trunk-0', fromX: 0, toX: 10 },
    { id: 'trunk-1', fromX: 10, toX: 20 },
  ],
}

function flow(assetId: string, type: AssetType, productionKw: number, consumptionKw: number): AssetFlow {
  return { assetId, type, productionKw, consumptionKw }
}

/** Krok z podanymi przepływami; gridKw = import − eksport z przepływu przyłącza. */
function step(flows: AssetFlow[]): StepResult {
  const grid = flows.find((f) => f.type === 'GRID')!
  return {
    time: '2025-06-21T10:00:00Z', step: 'PT15M',
    conditions: { time: '2025-06-21T10:00:00Z', weather: { time: '', tiltedIrradianceWm2: 0, windSpeed80mMs: 0, temperatureC: 0, cloudCoverPct: 0 }, pricePlnPerKwh: 0.5 },
    flows, productionKw: 0, consumptionKw: 0, batteryKw: 0,
    gridKw: grid.productionKw - grid.consumptionKw, batterySocKwh: 0,
  }
}

describe('rozpływ mocy na kablach', () => {
  it('moc netto obiektu: produkcja − zużycie', () => {
    expect(injection(flow('a', 'HOUSE', 30, 12))).toBe(18)
  })

  it('południe: blok oddaje 30 kW, magazyn bierze 20, eksport 10 – wszystko płynie w stronę przyłącza', () => {
    const flows = cableFlows(NETWORK, step([
      flow('a', 'APARTMENT_BLOCK', 50, 20), // +30
      flow('b', 'BATTERY', 0, 20), // ładowanie: −20
      flow('g', 'GRID', 0, 10), // eksport: −10
    ]))

    expect(flows.get('spur-a')).toEqual({ kind: 'green', powerKw: 30, direction: 1 }) // od bloku do magistrali
    expect(flows.get('spur-b')).toEqual({ kind: 'purple', powerKw: 20, direction: -1 }) // z magistrali do magazynu
    expect(flows.get('spur-g')).toEqual({ kind: 'green', powerKw: 10, direction: -1 }) // eksport do sieci
    expect(flows.get('trunk-0')).toEqual({ kind: 'green', powerKw: 30, direction: 1 })
    expect(flows.get('trunk-1')).toEqual({ kind: 'green', powerKw: 10, direction: 1 })
  })

  it('wieczór: import z sieci płynie od przyłącza, pobór budynku na bursztynowo', () => {
    const flows = cableFlows(NETWORK, step([
      flow('a', 'APARTMENT_BLOCK', 0, 40), // −40
      flow('b', 'BATTERY', 15, 0), // rozładowanie: +15
      flow('g', 'GRID', 25, 0), // import: +25
    ]))

    expect(flows.get('spur-g')).toEqual({ kind: 'amber', powerKw: 25, direction: 1 })
    expect(flows.get('spur-a')).toEqual({ kind: 'amber', powerKw: 40, direction: -1 })
    expect(flows.get('spur-b')?.kind).toBe('purple')
    // magistrala niesie energię w stronę −x, do bloku
    expect(flows.get('trunk-0')).toEqual({ kind: 'amber', powerKw: 40, direction: -1 })
    expect(flows.get('trunk-1')).toEqual({ kind: 'amber', powerKw: 25, direction: -1 })
  })

  it('kabel bez przepływu jest bezczynny', () => {
    const flows = cableFlows(NETWORK, step([
      flow('a', 'APARTMENT_BLOCK', 0, 0), flow('b', 'BATTERY', 0, 0), flow('g', 'GRID', 0, 0),
    ]))

    for (const cable of flows.values()) {
      expect(cable).toEqual({ kind: 'idle', powerKw: 0, direction: 0 })
    }
  })

  it('największa moc doby to stała skala świecenia', () => {
    const steps = [
      step([flow('a', 'APARTMENT_BLOCK', 50, 20), flow('b', 'BATTERY', 0, 20), flow('g', 'GRID', 0, 10)]),
      step([flow('a', 'APARTMENT_BLOCK', 0, 40), flow('b', 'BATTERY', 15, 0), flow('g', 'GRID', 25, 0)]),
    ]
    expect(dayMaxKw(NETWORK, steps)).toBe(40)
  })
})

describe('wygląd kabla', () => {
  it('bez przepływu: nie świeci i nie ma punktów', () => {
    expect(flowLook({ kind: 'idle', powerKw: 0, direction: 0 }, 100, 50)).toEqual({ intensity: 0, particles: 0, speed: 0 })
  })

  it('większa moc: jaśniej, gęściej i szybciej', () => {
    const small = flowLook({ kind: 'green', powerKw: 5, direction: 1 }, 100, 50)
    const large = flowLook({ kind: 'green', powerKw: 100, direction: 1 }, 100, 50)

    expect(large.intensity).toBe(1)
    expect(small.intensity).toBeGreaterThan(0)
    expect(large.intensity).toBeGreaterThan(small.intensity)
    expect(large.particles).toBeGreaterThan(small.particles)
    expect(large.speed).toBeGreaterThan(small.speed)
  })

  it('liczba punktów rośnie z długością kabla i ma górną granicę', () => {
    const shortCable = flowLook({ kind: 'green', powerKw: 50, direction: 1 }, 100, 10)
    const longCable = flowLook({ kind: 'green', powerKw: 50, direction: 1 }, 100, 1000)

    expect(shortCable.particles).toBeGreaterThanOrEqual(1)
    expect(longCable.particles).toBe(40)
  })
})
