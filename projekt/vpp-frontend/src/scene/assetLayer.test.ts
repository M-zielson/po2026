import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { AssetConfig, AssetType } from '../types'
import { createAssetLayer, LOOK_COLORS } from './assetLayer'
import type { AssetLook } from './assetLook'
import { assetModel, disposeObjects } from './models'

function asset(id: string, type: AssetType, pvPeakKw = 0): AssetConfig {
  return { id, type, name: id, pvPeakKw, ratedPowerKw: 50, capacityKwh: 200, dwellings: 0, position: { x: 0, z: 0 } }
}

const OFF: AssetLook = { failed: false, pvGlow: 0, windowsLit: 0, rotorRps: 0 }

function find(model: THREE.Object3D, part: string) {
  let found: THREE.Object3D | undefined
  model.traverse((o) => { if (o.userData.part === part) found ??= o })
  return found as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
}

describe('warstwa obiektów makiety', () => {
  const models = [
    assetModel(asset('block', 'APARTMENT_BLOCK', 30)),
    assetModel(asset('wind', 'WIND_TURBINE')),
    assetModel(asset('battery', 'BATTERY')),
    assetModel(asset('grid', 'GRID')),
  ]
  const [block, wind, battery, grid] = models
  const windowCount = (() => { let n = 0; block.traverse((o) => { if (o.userData.part === 'window') n++ }); return n })()

  it('okna: świeci ok. tylu, ile wynosi odsetek, a zawsze te same', () => {
    const layer = createAssetLayer(models)
    layer.apply(new Map([['block', { ...OFF, windowsLit: 0.5 }]]))
    const half = layer.litWindows('block')
    expect(half).toBeGreaterThan(windowCount * 0.25)
    expect(half).toBeLessThan(windowCount * 0.75)
    layer.apply(new Map([['block', { ...OFF, windowsLit: 0.5 }]]))
    expect(layer.litWindows('block')).toBe(half)
    layer.apply(new Map([['block', { ...OFF, windowsLit: 1 }]]))
    expect(layer.litWindows('block')).toBe(windowCount)
    layer.apply(null)
    expect(layer.litWindows('block')).toBe(0)
  })

  it('panele świecą na niebiesko tym mocniej, im więcej produkują', () => {
    const layer = createAssetLayer(models)
    layer.apply(new Map([['block', { ...OFF, pvGlow: 0.2 }]]))
    const weak = find(block, 'pv').material.emissiveIntensity
    layer.apply(new Map([['block', { ...OFF, pvGlow: 1 }]]))
    expect(find(block, 'pv').material.emissiveIntensity).toBeGreaterThan(weak)
    expect(find(block, 'pv').material.emissive.equals(LOOK_COLORS.pv)).toBe(true)
  })

  it('wirnik obraca się tylko przy produkcji: 0,5 obr./s przez 0,5 s = ćwierć obrotu', () => {
    const layer = createAssetLayer(models)
    const rotor = find(wind, 'rotor')
    layer.apply(new Map([['wind', OFF]]))
    expect(layer.animate(0.5)).toBe(false)
    expect(rotor.rotation.z).toBe(0)
    layer.apply(new Map([['wind', { ...OFF, rotorRps: 0.5 }]]))
    expect(layer.animate(0.5)).toBe(true)
    expect(rotor.rotation.z).toBeCloseTo(-Math.PI / 2)
  })

  it('słupek magazynu ma wysokość stanu naładowania i pulsuje przy pracy', () => {
    const layer = createAssetLayer(models)
    const level = find(battery, 'battery-level')
    layer.apply(new Map([['battery', { ...OFF, battery: { soc: 0.75, mode: 'charge' } }]]))
    expect(level.scale.y).toBe(0.75)
    const before = level.material.emissiveIntensity
    layer.animate(0.3)
    expect(level.material.emissiveIntensity).not.toBe(before)
    layer.apply(new Map([['battery', { ...OFF, battery: { soc: 0, mode: 'idle' } }]]))
    expect(level.scale.y).toBeGreaterThan(0) // pusty magazyn nadal ma widoczne dno słupka
  })

  it.each([['panele', block, 'pv'], ['łopaty wiatraka', wind, 'blade'], ['bryła magazynu', battery, 'battery-body']])(
    'awaria: %s na czerwono, a po niej zwykły wygląd', (_, model, part) => {
      const layer = createAssetLayer(models)
      const { material } = find(model, part)
      layer.apply(new Map([[model.name, { ...OFF, failed: true }]]))
      expect(material.emissive.equals(LOOK_COLORS.failure)).toBe(true)
      expect(material.emissiveIntensity).toBeGreaterThan(0)
      layer.apply(new Map([[model.name, OFF]]))
      expect(material.emissiveIntensity).toBe(0)
      layer.apply(new Map([[model.name, { ...OFF, failed: true }]]))
      layer.apply(null)
      expect(material.emissiveIntensity).toBe(0)
    })

  it('przyłącze: pomarańcz przy imporcie, zieleń przy eksporcie, zgaszone bez wymiany', () => {
    const layer = createAssetLayer(models)
    const body = find(grid, 'grid-body')
    layer.apply(new Map([['grid', { ...OFF, grid: { mode: 'import', level: 1 } }]]))
    expect(body.material.emissive.equals(LOOK_COLORS.import)).toBe(true)
    expect(body.material.emissiveIntensity).toBeCloseTo(0.4)
    layer.apply(new Map([['grid', { ...OFF, grid: { mode: 'export', level: 0 } }]]))
    expect(body.material.emissive.equals(LOOK_COLORS.export)).toBe(true)
    layer.apply(new Map([['grid', { ...OFF, grid: { mode: 'idle', level: 0 } }]]))
    expect(body.material.emissiveIntensity).toBe(0)
    models.forEach(disposeObjects)
  })
})
