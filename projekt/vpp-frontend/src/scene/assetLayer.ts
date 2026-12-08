import * as THREE from 'three'
import { windowRank, type AssetLook } from './assetLook'
import { FLOW_COLORS } from './energyLayer'

/**
 * Warstwa obiektów makiety: zapala okna i panele, obraca wirnik, napełnia słupek magazynu
 * i podświetla przyłącze, a zepsute części zapala na czerwono – według wyglądu z assetLook.ts. Nie tworzy własnych zasobów GPU:
 * zmienia materiały i położenie części brył z models.ts (zwalnia je disposeObjects).
 */

export const LOOK_COLORS = {
  pv: new THREE.Color('#1d9bf0'),
  window: new THREE.Color('#ffc46b'),
  battery: new THREE.Color(FLOW_COLORS.purple),
  import: new THREE.Color(FLOW_COLORS.amber),
  export: new THREE.Color(FLOW_COLORS.green),
  failure: new THREE.Color('#ff2438'),
}

/** Siła czerwonego świecenia zepsutej części – stała, także nocą. */
const FAILURE_GLOW = 0.9

type Lit = THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>

interface AssetParts {
  windows: { mesh: Lit; rank: number }[]
  panels: Lit[]
  rotor?: THREE.Object3D
  /** Części, które świecą tylko przy awarii: łopaty wiatraka, bryła magazynu. */
  failureOnly: Lit[]
  level?: Lit
  gridBody?: Lit
  look: AssetLook | null
}

export interface AssetLayer {
  /** Wygląd obiektów w bieżącym kwadransie (null = brak wyniku: wszystko zgaszone). */
  apply(looks: Map<string, AssetLook> | null): void
  /** Krok animacji: obrót wirnika, pulsowanie pracującego magazynu. Zwraca true, gdy coś się rusza. */
  animate(dtSeconds: number): boolean
  /** Liczba zapalonych okien obiektu (do testów i podpowiedzi). */
  litWindows(assetId: string): number
}

const lit = (object: THREE.Object3D) => object as Lit

export function createAssetLayer(models: THREE.Object3D[]): AssetLayer {
  const assets = new Map<string, AssetParts>()
  for (const model of models) {
    const id: string = model.userData.assetId
    const parts: AssetParts = { windows: [], panels: [], failureOnly: [], look: null }
    model.traverse((object) => {
      switch (object.userData.part) {
        case 'window': parts.windows.push({ mesh: lit(object), rank: windowRank(id, object.userData.index) }); break
        case 'pv': parts.panels.push(lit(object)); break
        case 'rotor': parts.rotor = object; break
        case 'blade':
        case 'battery-body': parts.failureOnly.push(lit(object)); break
        case 'battery-level': parts.level = lit(object); break
        case 'grid-body': parts.gridBody = lit(object); break
      }
    })
    assets.set(id, parts)
  }
  let clock = 0

  function glow(mesh: Lit, color: THREE.Color, intensity: number) {
    mesh.material.emissive.copy(color)
    mesh.material.emissiveIntensity = intensity
  }

  function batteryGlow(parts: AssetParts) {
    const battery = parts.look?.battery
    if (!parts.level) return
    const working = battery && battery.mode !== 'idle'
    // pracujący magazyn „oddycha”, stojący świeci równo
    glow(parts.level, LOOK_COLORS.battery, working ? 1.1 + 0.9 * (0.5 + 0.5 * Math.sin(clock * 5)) : 0.9)
  }

  return {
    apply(looks) {
      for (const [id, parts] of assets) {
        const look = looks?.get(id) ?? null
        parts.look = look
        for (const { mesh, rank } of parts.windows) {
          glow(mesh, LOOK_COLORS.window, look && rank < look.windowsLit ? 1.5 : 0)
        }
        for (const panel of parts.panels) {
          if (look?.failed) glow(panel, LOOK_COLORS.failure, FAILURE_GLOW)
          else glow(panel, LOOK_COLORS.pv, look ? 0.5 * look.pvGlow : 0)
        }
        for (const part of parts.failureOnly) {
          glow(part, LOOK_COLORS.failure, look?.failed ? FAILURE_GLOW : 0)
        }
        if (parts.level) {
          parts.level.scale.y = Math.max(0.03, look?.battery?.soc ?? 0.5)
          batteryGlow(parts)
        }
        if (parts.gridBody) {
          const grid = look?.grid
          const color = grid?.mode === 'export' ? LOOK_COLORS.export : LOOK_COLORS.import
          glow(parts.gridBody, color, grid && grid.mode !== 'idle' ? 0.1 + 0.3 * grid.level : 0)
        }
      }
    },

    animate(dtSeconds) {
      clock += dtSeconds
      let moving = false
      for (const parts of assets.values()) {
        const rps = parts.look?.rotorRps ?? 0
        if (parts.rotor && rps > 0) {
          parts.rotor.rotation.z = (parts.rotor.rotation.z - 2 * Math.PI * rps * dtSeconds) % (2 * Math.PI)
          moving = true
        }
        if (parts.look?.battery && parts.look.battery.mode !== 'idle') {
          batteryGlow(parts)
          moving = true
        }
      }
      return moving
    },

    litWindows(assetId) {
      return assets.get(assetId)?.windows.filter(({ mesh }) => mesh.material.emissiveIntensity > 0).length ?? 0
    },
  }
}
