import type { AssetConfig, AssetType } from '../types'

/** Wymiary brył makiety w metrach, przyjęte do wizualizacji. */
export const dimensions: Record<AssetType, { width: number; height: number; depth: number }> = {
  APARTMENT_BLOCK: { width: 24, height: 20, depth: 16 },
  HOUSE: { width: 12, height: 7, depth: 10 },
  SCHOOL: { width: 30, height: 10, depth: 22 },
  WIND_TURBINE: { width: 24, height: 46, depth: 14 },
  BATTERY: { width: 14, height: 6, depth: 8 },
  GRID: { width: 16, height: 9, depth: 12 },
}

export const assetLabels: Record<AssetType, string> = {
  APARTMENT_BLOCK: 'Blok mieszkalny',
  HOUSE: 'Dom',
  SCHOOL: 'Szkoła',
  WIND_TURBINE: 'Turbina wiatrowa',
  BATTERY: 'Magazyn energii',
  GRID: 'Przyłącze sieciowe',
}

/** Granice obejmują bryły, także gdy osiedle leży daleko od początku układu. */
export function estateBounds(assets: AssetConfig[]) {
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  let height = 0
  for (const asset of assets) {
    const { x, z } = asset.position
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      throw new Error(`Niepoprawna pozycja obiektu ${asset.id}`)
    }
    const size = dimensions[asset.type]
    minX = Math.min(minX, x - size.width / 2)
    maxX = Math.max(maxX, x + size.width / 2)
    minZ = Math.min(minZ, z - size.depth / 2)
    maxZ = Math.max(maxZ, z + size.depth / 2)
    height = Math.max(height, size.height)
  }
  if (assets.length === 0) return { x: 0, z: 0, width: 80, depth: 80, height: 0 }
  return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, width: maxX - minX, depth: maxZ - minZ, height }
}
