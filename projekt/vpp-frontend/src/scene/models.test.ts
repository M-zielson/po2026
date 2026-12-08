import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import type { AssetConfig, AssetType } from '../types'
import { assetModel, disposeObjects } from './models'

function asset(type: AssetType, pvPeakKw = 0): AssetConfig {
  return { id: 'zasób-1', name: 'Zasób', type, pvPeakKw, ratedPowerKw: 0,
    capacityKwh: 0, dwellings: 0, position: { x: -60, z: 45 } }
}

describe('modele zasobów', () => {
  it.each<AssetType>(['APARTMENT_BLOCK', 'HOUSE', 'SCHOOL', 'WIND_TURBINE', 'BATTERY', 'GRID'])(
    'tworzy widoczne bryły %s pod id z API', type => {
      const model = assetModel(asset(type))
      expect(model.userData.assetId).toBe('zasób-1')
      expect(model.position.toArray()).toEqual([-60, 0, 45])
      const bounds = new THREE.Box3().setFromObject(model)
      expect(bounds.isEmpty()).toBe(false)
      expect(bounds.min.y).toBeGreaterThanOrEqual(0)
      disposeObjects(model)
    })

  it('dodaje PV do budynku z instalacją dachową', () => {
    const without = assetModel(asset('HOUSE'))
    const withPv = assetModel(asset('HOUSE', 5))
    expect(withPv.children.length).toBe(without.children.length + 2)
    expect(withPv.userData.assetId).toBe(without.userData.assetId)
    disposeObjects(without)
    disposeObjects(withPv)
  })

  it('nazywa części zmieniane w czasie doby (okna z numerami, panele, wirnik, magazyn, przyłącze)', () => {
    const parts = (model: THREE.Object3D) => {
      const found: string[] = []
      model.traverse(o => { if (o.userData.part) found.push(o.userData.part) })
      return found
    }
    const block = assetModel(asset('APARTMENT_BLOCK', 30))
    const windows: number[] = []
    block.traverse(o => { if (o.userData.part === 'window') windows.push(o.userData.index) })
    expect(windows).toEqual(windows.map((_, i) => i)) // kolejne numery od 0, bez powtórzeń
    expect(windows.length).toBeGreaterThan(20)
    expect(parts(block).filter(p => p === 'pv')).toHaveLength(2)
    expect(parts(assetModel(asset('WIND_TURBINE')))).toEqual(['rotor', 'blade', 'blade', 'blade'])
    expect(parts(assetModel(asset('BATTERY')))).toEqual(['battery-body', 'battery-level'])
    expect(parts(assetModel(asset('GRID')))).toEqual(['grid-body'])
    disposeObjects(block)
  })

  it('zwalnia każdą współdzieloną geometrię i materiał raz', () => {
    const geometry = new THREE.BoxGeometry()
    const material = new THREE.MeshStandardMaterial()
    const disposeGeometry = vi.spyOn(geometry, 'dispose')
    const disposeMaterial = vi.spyOn(material, 'dispose')
    const root = new THREE.Group()
    root.add(new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, material))
    disposeObjects(root)
    expect(disposeGeometry).toHaveBeenCalledTimes(1)
    expect(disposeMaterial).toHaveBeenCalledTimes(1)
  })
})
