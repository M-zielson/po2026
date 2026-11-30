import { describe, expect, it } from 'vitest'
import estateJson from '../../../data/estate.json'
import type { AssetConfig, EstateConfig } from '../types'
import { dimensions } from './layout'
import { buildNetwork, chooseTrunkZ, polylineLength } from './network'

/** Prawdziwy plik osiedla z repo (pola pominięte w JSON mają w API wartość 0). */
const ESTATE = estateJson as unknown as EstateConfig
const DEFAULTS = { pvPeakKw: 0, ratedPowerKw: 0, capacityKwh: 0, dwellings: 0 }
const ASSETS: AssetConfig[] = ESTATE.assets.map((a) => ({ ...DEFAULTS, ...(a as Partial<AssetConfig>) }) as AssetConfig)

function house(id: string, x: number, z: number): AssetConfig {
  return { id, type: 'HOUSE', name: id, pvPeakKw: 5, ratedPowerKw: 0, capacityKwh: 0, dwellings: 1, position: { x, z } }
}

describe('sieć kabli osiedla', () => {
  const network = buildNetwork(ASSETS)

  it('magistrala biegnie najszerszą „ulicą” – między blokami a magazynem', () => {
    // bloki kończą się na z = −32, magazyn zaczyna na z = −4
    expect(network.trunkZ).toBe(-18)
  })

  it('każdy obiekt ma odgałęzienie kończące się na magistrali', () => {
    expect(network.spurs.map((s) => s.assetId).sort()).toEqual(ASSETS.map((a) => a.id).sort())
    for (const spur of network.spurs) {
      const last = spur.points[spur.points.length - 1]
      expect(last.z).toBe(network.trunkZ)
      expect(spur.joinX).toBe(last.x)
    }
  })

  it('kable biegną pod kątem prostym (każdy odcinek wzdłuż x albo z)', () => {
    for (const spur of network.spurs) {
      for (let i = 1; i < spur.points.length; i++) {
        const a = spur.points[i - 1]
        const b = spur.points[i]
        expect(a.x === b.x || a.z === b.z).toBe(true)
      }
    }
  })

  it('żaden kabel nie przechodzi przez inny obiekt (dom z drugiego rzędu idzie bokiem)', () => {
    for (const spur of network.spurs) {
      const last = spur.points[spur.points.length - 1]
      const start = spur.points[spur.points.length - 2]
      for (const other of ASSETS.filter((a) => a.id !== spur.assetId)) {
        const { width, depth } = dimensions[other.type]
        const insideX = last.x > other.position.x - width / 2 && last.x < other.position.x + width / 2
        const lowZ = Math.min(start.z, last.z)
        const highZ = Math.max(start.z, last.z)
        const overlapsZ = highZ > other.position.z - depth / 2 && lowZ < other.position.z + depth / 2
        expect(insideX && overlapsZ, `${spur.assetId} przez ${other.id}`).toBe(false)
      }
    }
    expect(network.spurs.find((s) => s.assetId === 'house-5')!.points).toHaveLength(3)
  })

  it('magistrala łączy wszystkie przyłącza bez przerw', () => {
    const joins = [...new Set(network.spurs.map((s) => s.joinX))].sort((a, b) => a - b)
    expect(network.trunk).toHaveLength(joins.length - 1)
    expect(network.trunk[0].fromX).toBe(joins[0])
    expect(network.trunk[network.trunk.length - 1].toX).toBe(joins[joins.length - 1])
    for (let i = 1; i < network.trunk.length; i++) {
      expect(network.trunk[i].fromX).toBe(network.trunk[i - 1].toX)
    }
  })

  it('jeden rząd obiektów: magistrala biegnie tuż za nim', () => {
    const z = chooseTrunkZ([house('a', 0, 0), house('b', 20, 0)])
    expect(z).toBeGreaterThan(dimensions.HOUSE.depth / 2)
  })

  it('długość łamanej', () => {
    expect(polylineLength([{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 4 }])).toBe(7)
  })
})
