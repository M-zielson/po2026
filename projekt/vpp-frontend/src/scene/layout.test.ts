import { describe, expect, it } from 'vitest'
import type { AssetConfig, AssetType } from '../types'
import { assetLabels, dimensions, estateBounds } from './layout'

const asset = (type: AssetType, x = 0, z = 0): AssetConfig => ({
  id: type, type, name: type, pvPeakKw: 0, ratedPowerKw: 0, capacityKwh: 0,
  dwellings: 0, position: { x, z },
})

describe('układ makiety', () => {
  it('obsługuje wszystkie typy z API', () => {
    const types: AssetType[] = ['APARTMENT_BLOCK', 'HOUSE', 'SCHOOL', 'WIND_TURBINE', 'BATTERY', 'GRID']
    for (const type of types) {
      expect(assetLabels[type]).toBeTruthy()
      const bounds = estateBounds([asset(type, 500, -200)])
      expect(bounds.x).toBe(500)
      expect(bounds.z).toBe(-200)
      expect(bounds.width).toBe(dimensions[type].width)
      expect(bounds.depth).toBe(dimensions[type].depth)
      expect(bounds.height).toBeGreaterThan(0)
    }
  })

  it('obejmuje skrajne obiekty i zachowuje niezależne osie x/z', () => {
    const bounds = estateBounds([asset('HOUSE', -100, 10), asset('HOUSE', 60, 90)])
    expect(bounds).toEqual({ x: -20, z: 50, width: 172, depth: 90, height: 7 })
  })

  it('wyznacza widok pustego osiedla i odrzuca błędne współrzędne', () => {
    expect(estateBounds([]).width).toBeGreaterThan(0)
    expect(() => estateBounds([asset('HOUSE', NaN)])).toThrow('HOUSE')
  })
})
