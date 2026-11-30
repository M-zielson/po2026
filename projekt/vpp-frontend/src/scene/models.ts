import * as THREE from 'three'
import type { AssetConfig } from '../types'
import { dimensions } from './layout'

const palette = {
  wall: 0xe8deca, roof: 0x596775, panel: 0x163e67, window: 0x66869a,
  metal: 0xd8e0e1, battery: 0x508b7f, grid: 0xbe8252,
}

function box(parent: THREE.Group, size: number[], at: number[], color: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]),
    new THREE.MeshStandardMaterial({ color, roughness: 0.8 }))
  mesh.position.set(at[0], at[1], at[2])
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function building(asset: AssetConfig) {
  const group = new THREE.Group()
  const { width, height, depth } = dimensions[asset.type]
  box(group, [width, height, depth], [0, height / 2, 0], palette.wall)
  box(group, [width + 1, 0.8, depth + 1], [0, height + 0.4, 0], palette.roof)
  const floors = asset.type === 'APARTMENT_BLOCK' ? 5 : asset.type === 'SCHOOL' ? 2 : 1
  for (let floor = 0; floor < floors; floor++) {
    for (let x = -width / 2 + 3; x < width / 2 - 1; x += 4) {
      for (const z of [-depth / 2 - 0.1, depth / 2 + 0.1]) {
        box(group, [1.8, 1.9, 0.2], [x, 2.6 + floor * 3.5, z], palette.window)
      }
    }
  }
  if (asset.pvPeakKw > 0) {
    for (const x of [-width / 4, width / 4]) {
      const panel = box(group, [width * 0.36, 0.35, depth * 0.65], [x, height + 1.2, 0], palette.panel)
      panel.rotation.x = -0.12
    }
  }
  return group
}

function wind() {
  const group = new THREE.Group()
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.5, 32, 12),
    new THREE.MeshStandardMaterial({ color: palette.metal, roughness: 0.6 }))
  tower.position.y = 16
  tower.castShadow = true
  group.add(tower)
  box(group, [3.2, 2.5, 6], [0, 32, 0], palette.metal)
  const rotor = new THREE.Group()
  rotor.position.set(0, 32, 3.5)
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group()
    arm.rotation.z = i * Math.PI * 2 / 3
    const blade = box(arm, [1, 12, 0.4], [0, 6, 0], 0xf2f5f3)
    blade.rotation.z = 0.08
    rotor.add(arm)
  }
  group.add(rotor)
  return group
}

/** Grupa zachowuje id z API oraz pozycję x/z bez zamiany osi. */
export function assetModel(asset: AssetConfig): THREE.Group {
  let group: THREE.Group
  switch (asset.type) {
    case 'APARTMENT_BLOCK':
    case 'HOUSE':
    case 'SCHOOL':
      group = building(asset)
      break
    case 'WIND_TURBINE':
      group = wind()
      break
    case 'BATTERY':
    case 'GRID': {
      group = new THREE.Group()
      const size = dimensions[asset.type]
      const color = asset.type === 'BATTERY' ? palette.battery : palette.grid
      box(group, [size.width, size.height, size.depth], [0, size.height / 2, 0], color)
      box(group, [size.width + 1, 0.5, size.depth + 1], [0, size.height + 0.25, 0], palette.roof)
      for (let x = -size.width / 2 + 2; x < size.width / 2; x += 3) {
        box(group, [0.3, size.height * 0.6, 0.2], [x, size.height / 2, size.depth / 2 + 0.1], palette.metal)
      }
      break
    }
  }
  group.name = asset.id
  group.userData.assetId = asset.id
  group.position.set(asset.position.x, 0, asset.position.z)
  return group
}

/** Zwalnia zasoby GPU także po zmianie widoku lub konfiguracji osiedla. */
export function disposeObjects(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  root.traverse(object => {
    if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
      geometries.add(object.geometry)
      const list = Array.isArray(object.material) ? object.material : [object.material]
      list.forEach(material => materials.add(material))
    }
  })
  geometries.forEach(geometry => geometry.dispose())
  materials.forEach(material => material.dispose())
}
