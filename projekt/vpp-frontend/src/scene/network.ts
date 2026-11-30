import type { AssetConfig, AssetType } from '../types'
import { dimensions } from './layout'

/**
 * Sieć kabli osiedla na makiecie: główna magistrala biegnąca „ulicą” wzdłuż osi x i odgałęzienia
 * od każdego obiektu, poprowadzone pod kątem prostym. Czyste funkcje bez Three.js – łatwe do testów.
 */

export interface Point {
  x: number
  z: number
}

/** Odgałęzienie od obiektu do magistrali: punkty od ściany obiektu do miejsca przyłączenia. */
export interface Spur {
  id: string
  assetId: string
  type: AssetType
  points: Point[]
  /** Położenie x przyłączenia do magistrali. */
  joinX: number
}

/** Odcinek magistrali między dwoma kolejnymi przyłączami. */
export interface TrunkSegment {
  id: string
  fromX: number
  toX: number
}

export interface CableNetwork {
  trunkZ: number
  spurs: Spur[]
  trunk: TrunkSegment[]
}

/** Odstęp kabla od ściany obiektu [m]. */
const CLEARANCE = 1.5

interface Footprint {
  id: string
  minX: number
  maxX: number
  minZ: number
  maxZ: number
}

function footprint(asset: AssetConfig): Footprint {
  const { width, depth } = dimensions[asset.type]
  const { x, z } = asset.position
  return { id: asset.id, minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 }
}

/**
 * Położenie magistrali w osi z: środek najszerszej „ulicy”, czyli przerwy między rzędami obiektów.
 * Gdy wszystkie obiekty stoją w jednym rzędzie, magistrala biegnie tuż za nimi.
 */
export function chooseTrunkZ(assets: AssetConfig[]): number {
  if (assets.length === 0) {
    return 0
  }
  const intervals = assets.map(footprint).map((f) => [f.minZ, f.maxZ]).sort((a, b) => a[0] - b[0])
  const merged: number[][] = [[...intervals[0]]]
  for (const [from, to] of intervals.slice(1)) {
    const last = merged[merged.length - 1]
    if (from <= last[1]) {
      last[1] = Math.max(last[1], to)
    } else {
      merged.push([from, to])
    }
  }
  let best: { z: number; width: number } | null = null
  for (let i = 0; i + 1 < merged.length; i++) {
    const width = merged[i + 1][0] - merged[i][1]
    if (!best || width > best.width) {
      best = { z: (merged[i][1] + merged[i + 1][0]) / 2, width }
    }
  }
  return best ? best.z : merged[merged.length - 1][1] + 2 * CLEARANCE
}

/** Czy pionowy (wzdłuż z) odcinek w położeniu x przecina obrys innego obiektu. */
function crossesOther(x: number, z1: number, z2: number, ownId: string, footprints: Footprint[]): boolean {
  const low = Math.min(z1, z2)
  const high = Math.max(z1, z2)
  return footprints.some((f) => f.id !== ownId
    && x > f.minX - 0.5 && x < f.maxX + 0.5
    && high > f.minZ - 0.5 && low < f.maxZ + 0.5)
}

/**
 * Odgałęzienie od obiektu do magistrali. Najpierw prosto od ściany zwróconej do magistrali;
 * gdy po drodze stoi inny obiekt (np. dom w drugim rzędzie), kabel idzie bokiem obiektu.
 */
function spurFor(asset: AssetConfig, trunkZ: number, footprints: Footprint[]): Spur {
  const own = footprint(asset)
  const { x, z } = asset.position
  const towardTrunk = trunkZ >= z ? 1 : -1
  const wallZ = towardTrunk > 0 ? own.maxZ : own.minZ

  const candidates: Point[][] = [
    [{ x, z: wallZ }, { x, z: trunkZ }],
    [{ x: own.maxX, z }, { x: own.maxX + CLEARANCE, z }, { x: own.maxX + CLEARANCE, z: trunkZ }],
    [{ x: own.minX, z }, { x: own.minX - CLEARANCE, z }, { x: own.minX - CLEARANCE, z: trunkZ }],
  ]
  const free = candidates.find((points) => {
    const last = points[points.length - 1]
    const verticalStart = points[points.length - 2]
    return !crossesOther(last.x, verticalStart.z, last.z, asset.id, footprints)
  })
  const points = free ?? candidates[0]
  return { id: `spur-${asset.id}`, assetId: asset.id, type: asset.type, points, joinX: points[points.length - 1].x }
}

export function buildNetwork(assets: AssetConfig[]): CableNetwork {
  const trunkZ = chooseTrunkZ(assets)
  const footprints = assets.map(footprint)
  const spurs = assets.map((asset) => spurFor(asset, trunkZ, footprints))
  const joins = [...new Set(spurs.map((s) => s.joinX))].sort((a, b) => a - b)
  const trunk: TrunkSegment[] = []
  for (let i = 0; i + 1 < joins.length; i++) {
    trunk.push({ id: `trunk-${i}`, fromX: joins[i], toX: joins[i + 1] })
  }
  return { trunkZ, spurs, trunk }
}

/** Długość łamanej [m] – do gęstości płynących punktów. */
export function polylineLength(points: Point[]): number {
  let length = 0
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z)
  }
  return length
}
