import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { AssetConfig, AssetType } from '../types'
import { assetCorners, fitView } from './camera'

const asset = (type: AssetType, x: number, z: number) => ({ id: `${type}-${x}`, type, position: { x, z } }) as AssetConfig
const estate = [asset('APARTMENT_BLOCK', 300, 200), asset('HOUSE', 340, 260), asset('GRID', 420, 210), asset('WIND_TURBINE', 400, 290)]
const direction = new THREE.Vector3(0.5, 0.85, 1.25).normalize()
const FOV = 40

/** Położenie rogów brył w kadrze: od −1 do 1 w obu osiach. */
function onScreen(assets: AssetConfig[], aspect: number) {
  const { position, target } = fitView(assets, direction, 10, FOV, aspect)
  const camera = new THREE.PerspectiveCamera(FOV, aspect, 0.1, 10000)
  camera.position.copy(position)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  const points = assetCorners(assets).map(corner => corner.project(camera))
  const range = (values: number[]) => ({ min: Math.min(...values), max: Math.max(...values) })
  return { x: range(points.map(p => p.x)), y: range(points.map(p => p.y)) }
}

describe('widok początkowy makiety', () => {
  it('na szerokiej i niskiej makiecie osiedle wypełnia wysokość', () => {
    const { x, y } = onScreen(estate, 3.2)
    expect(y.min).toBeCloseTo(-0.9)
    expect(y.max).toBeCloseTo(0.9)
    expect(Math.max(-x.min, x.max)).toBeLessThan(0.9)
  })

  it('na wąskiej makiecie (telefon) wypełnia szerokość', () => {
    const { x, y } = onScreen(estate, 0.7)
    expect(x.min).toBeCloseTo(-0.9)
    expect(x.max).toBeCloseTo(0.9)
    expect(Math.max(-y.min, y.max)).toBeLessThan(0.9)
  })

  it('kamera patrzy na punkt o podanej wysokości', () => {
    expect(fitView(estate, direction, 10, FOV, 2).target.y).toBeCloseTo(10)
  })

  it('puste osiedle też ma widok', () => {
    const { x, y } = onScreen([], 2)
    expect(Math.max(x.max, y.max)).toBeCloseTo(0.9)
  })
})
