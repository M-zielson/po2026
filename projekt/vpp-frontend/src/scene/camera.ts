import * as THREE from 'three'
import type { AssetConfig } from '../types'
import { dimensions } from './layout'

/** Część kadru, którą może zająć osiedle; reszta to margines. */
const FILL = 0.9

export interface CameraView {
  position: THREE.Vector3
  /** Punkt na wysokości targetY, na który patrzy kamera i wokół którego się obraca. */
  target: THREE.Vector3
}

/**
 * Najbliższy widok z podanego kierunku, w którym mieszczą się wszystkie bryły, wyśrodkowany w kadrze.
 *
 * W układzie kamery (u w prawo, v w górę, w do widza) róg bryły mieści się w poziomie, gdy |u − cu| ≤ t · (cw − w),
 * gdzie t to tangens połowy kąta widzenia. Najdalsze rogi z prawej i z lewej wyznaczają więc wprost środek cu
 * i odległość cw; w pionie tak samo, a z obu odległości liczy się większa.
 *
 * @param direction jednostkowy kierunek od osiedla do kamery, z góry (y > 0)
 * @param fov pionowy kąt widzenia w stopniach
 */
export function fitView(assets: AssetConfig[], direction: THREE.Vector3, targetY: number, fov: number, aspect: number): CameraView {
  const right = new THREE.Vector3(0, 1, 0).cross(direction).normalize()
  const up = new THREE.Vector3().crossVectors(direction, right)
  const tanVertical = FILL * Math.tan(THREE.MathUtils.degToRad(fov) / 2)
  const corners = assetCorners(assets)
  const fit = (axis: THREE.Vector3, tan: number) => {
    const most = Math.max(...corners.map(corner => corner.dot(axis) + tan * corner.dot(direction)))
    const least = Math.max(...corners.map(corner => -corner.dot(axis) + tan * corner.dot(direction)))
    return { center: (most - least) / 2, distance: (most + least) / (2 * tan) }
  }
  const horizontal = fit(right, tanVertical * aspect)
  const vertical = fit(up, tanVertical)
  const position = new THREE.Vector3()
    .addScaledVector(right, horizontal.center)
    .addScaledVector(up, vertical.center)
    .addScaledVector(direction, Math.max(horizontal.distance, vertical.distance))
  const target = position.clone().addScaledVector(direction, (targetY - position.y) / direction.y)
  return { position, target }
}

/** Rogi prostopadłościanów opisanych na bryłach; puste osiedle to sam plac. */
export function assetCorners(assets: AssetConfig[]): THREE.Vector3[] {
  const boxes = assets.length > 0 ? assets.map(asset => ({ ...asset.position, ...dimensions[asset.type] }))
    : [{ x: 0, z: 0, width: 80, height: 0, depth: 80 }]
  return boxes.flatMap(({ x, z, width, height, depth }) =>
    [-1, 1].flatMap(i => [-1, 1].flatMap(j => [0, height].map(y => new THREE.Vector3(x + i * width / 2, y, z + j * depth / 2)))))
}
