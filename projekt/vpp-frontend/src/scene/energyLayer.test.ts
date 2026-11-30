import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createEnergyLayer } from './energyLayer'
import type { CableFlow } from './flows'
import type { CableNetwork } from './network'
import { clampStep, nextStep } from './timeline'

const NETWORK: CableNetwork = {
  trunkZ: 0,
  spurs: [{ id: 'spur-a', assetId: 'a', type: 'HOUSE', points: [{ x: 0, z: 20 }, { x: 0, z: 0 }], joinX: 0 }],
  trunk: [{ id: 'trunk-0', fromX: 0, toX: 40 }],
}

const flowing = (direction: 1 | -1): CableFlow => ({ kind: 'green', powerKw: 50, direction })

/** Położenie pierwszego punktu na kablu (punkty są instancjami jednej siatki). */
function firstDot(layer: ReturnType<typeof createEnergyLayer>, cableId: string): THREE.Vector3 {
  const cableIndex = layer.group.children.findIndex((child) => child.name === cableId)
  const dots = layer.group.children[cableIndex + 1] as THREE.InstancedMesh
  const matrix = new THREE.Matrix4()
  dots.getMatrixAt(0, matrix)
  return new THREE.Vector3().setFromMatrixPosition(matrix)
}

describe('warstwa energii makiety', () => {
  it('rura dla każdego kabla, bez punktów przed symulacją', () => {
    const layer = createEnergyLayer(NETWORK)

    expect(layer.group.children.filter((c) => c instanceof THREE.Mesh && !(c instanceof THREE.InstancedMesh)))
      .toHaveLength(2)
    expect(layer.particlesOn('spur-a')).toBe(0)
    layer.dispose()
  })

  it('przepływ: punkty pojawiają się, a kabel bez przepływu zostaje pusty', () => {
    const layer = createEnergyLayer(NETWORK)

    layer.setFlows(new Map([['spur-a', flowing(1)]]), 50)

    expect(layer.particlesOn('spur-a')).toBeGreaterThan(0)
    expect(layer.particlesOn('trunk-0')).toBe(0)
    layer.dispose()
  })

  it('punkty płyną w kierunku przepływu', () => {
    // stała faza 0,5: punkt jest w połowie kabla, więc w 0,05 s nie dobiegnie do końca
    // i nie przeskoczy na początek (z losową fazą test czasem widział ruch „wstecz”)
    const middle = () => 0.5
    const toTrunk = createEnergyLayer(NETWORK, middle)
    const fromTrunk = createEnergyLayer(NETWORK, middle)
    toTrunk.setFlows(new Map([['spur-a', flowing(1)]]), 50)
    fromTrunk.setFlows(new Map([['spur-a', flowing(-1)]]), 50)
    const startA = firstDot(toTrunk, 'spur-a').z
    const startB = firstDot(fromTrunk, 'spur-a').z

    expect(toTrunk.animate(0.05)).toBe(true)
    fromTrunk.animate(0.05)

    // kabel biegnie od z = 20 (obiekt) do z = 0 (magistrala)
    const movedA = firstDot(toTrunk, 'spur-a').z - startA
    const movedB = firstDot(fromTrunk, 'spur-a').z - startB
    expect(Math.sign(movedA)).toBe(-1)
    expect(Math.sign(movedB)).toBe(1)
    toTrunk.dispose()
    fromTrunk.dispose()
  })

  it('bez przepływu nic się nie rusza', () => {
    const layer = createEnergyLayer(NETWORK)
    layer.setFlows(null, 0)

    expect(layer.animate(0.1)).toBe(false)
    layer.dispose()
  })
})

describe('pasek czasu', () => {
  it('kolejny krok i powrót na początek doby', () => {
    expect(nextStep(10, 96)).toBe(11)
    expect(nextStep(95, 96)).toBe(0)
    expect(nextStep(0, 0)).toBe(0)
  })

  it('krok zawsze w zakresie doby (np. po zmianie na dobę z 92 krokami)', () => {
    expect(clampStep(95, 92)).toBe(91)
    expect(clampStep(-3, 96)).toBe(0)
    expect(clampStep(5, 0)).toBe(0)
  })
})
