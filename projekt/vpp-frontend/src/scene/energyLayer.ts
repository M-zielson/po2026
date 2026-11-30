import * as THREE from 'three'
import { flowLook, MAX_PARTICLES, type CableFlow, type FlowKind, type FlowLook } from './flows'
import { polylineLength, type CableNetwork, type Point } from './network'

/**
 * Warstwa energii makiety: kable jako rury tuż nad ziemią i płynące po nich świetlne punkty.
 * Kabel, przez który płynie prąd, świeci w kolorze rodzaju energii; punkty płyną w kierunku przepływu,
 * gęściej i szybciej przy większej mocy. Jasność ponad 1 (HDR) łapie efekt poświaty (bloom).
 */

const CABLE_Y = 0.45
const CABLE_RADIUS = 0.32
const DOT_RADIUS = 0.55

/** Słaba poświata kabla bez przepływu – sieć ma być widoczna także wtedy, gdy nic nie płynie. */
const IDLE_GLOW = 0.35

export const FLOW_COLORS: Record<FlowKind, string> = {
  green: '#22c55e',
  amber: '#f59e0b',
  purple: '#a78bfa',
  idle: '#64748b',
}

interface Cable {
  id: string
  path: THREE.CurvePath<THREE.Vector3>
  length: number
  tube: THREE.Mesh<THREE.TubeGeometry, THREE.MeshStandardMaterial>
  dots: THREE.InstancedMesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>
  look: FlowLook
  direction: number
  /** Przesunięcie punktów wzdłuż kabla, 0–1. */
  phase: number
}

export interface EnergyLayer {
  group: THREE.Group
  /** Przepływy w bieżącym kroku (null = brak wyniku symulacji – kable ciemne). */
  setFlows(flows: Map<string, CableFlow> | null, maxKw: number): void
  /** Przesuwa punkty o czas dt [s]; zwraca, czy cokolwiek płynie. */
  animate(dtSeconds: number): boolean
  /** Liczba widocznych punktów na kablu – do testów i podglądu. */
  particlesOn(cableId: string): number
  dispose(): void
}

function toPath(points: Point[]): THREE.CurvePath<THREE.Vector3> {
  const path = new THREE.CurvePath<THREE.Vector3>()
  for (let i = 1; i < points.length; i++) {
    path.add(new THREE.LineCurve3(
      new THREE.Vector3(points[i - 1].x, CABLE_Y, points[i - 1].z),
      new THREE.Vector3(points[i].x, CABLE_Y, points[i].z)))
  }
  return path
}

/**
 * @param random źródło losowej fazy startowej punktów (żeby kable nie migały równo);
 *               testy podają stałą wartość, bo punkt blisko końca kabla przeskakuje na początek
 */
export function createEnergyLayer(network: CableNetwork, random: () => number = Math.random): EnergyLayer {
  const group = new THREE.Group()
  group.name = 'energia'
  const dotGeometry = new THREE.SphereGeometry(DOT_RADIUS, 10, 8)
  const idle: FlowLook = { intensity: 0, particles: 0, speed: 0 }

  const routes: { id: string; points: Point[] }[] = [
    ...network.spurs.map((s) => ({ id: s.id, points: s.points })),
    ...network.trunk.map((t) => ({
      id: t.id,
      points: [{ x: t.fromX, z: network.trunkZ }, { x: t.toX, z: network.trunkZ }],
    })),
  ]

  const cables: Cable[] = routes.filter((r) => polylineLength(r.points) > 0).map(({ id, points }) => {
    const path = toPath(points)
    const length = polylineLength(points)
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(path, Math.max(4, Math.ceil(length / 2)), CABLE_RADIUS, 6, false),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b, roughness: 0.45, metalness: 0.3,
        emissive: new THREE.Color(FLOW_COLORS.idle), emissiveIntensity: IDLE_GLOW,
      }))
    tube.name = id
    const dots = new THREE.InstancedMesh(dotGeometry,
      new THREE.MeshBasicMaterial({ color: FLOW_COLORS.green, toneMapped: false }), MAX_PARTICLES)
    dots.count = 0
    dots.frustumCulled = false
    group.add(tube, dots)
    return { id, path, length, tube, dots, look: idle, direction: 0, phase: random() }
  })
  const byId = new Map(cables.map((c) => [c.id, c]))

  const matrix = new THREE.Matrix4()
  const position = new THREE.Vector3()

  function placeDots(cable: Cable) {
    const count = cable.look.particles
    for (let i = 0; i < count; i++) {
      const u = (((cable.phase + i / count) % 1) + 1) % 1
      cable.path.getPointAt(u, position)
      matrix.makeTranslation(position.x, position.y, position.z)
      cable.dots.setMatrixAt(i, matrix)
    }
    cable.dots.count = count
    cable.dots.instanceMatrix.needsUpdate = true
  }

  return {
    group,

    setFlows(flows, maxKw) {
      for (const cable of cables) {
        const flow = flows?.get(cable.id) ?? { kind: 'idle' as const, powerKw: 0, direction: 0 as const }
        const look = flowLook(flow, maxKw, cable.length)
        const color = new THREE.Color(FLOW_COLORS[flow.kind])
        cable.look = look
        cable.direction = flow.direction
        cable.tube.material.emissive.copy(color)
        cable.tube.material.emissiveIntensity = flow.direction === 0 ? IDLE_GLOW : 0.8 + 3.2 * look.intensity
        // kolor punktów ponad 1 (HDR) – świecą najmocniej i łapią poświatę
        cable.dots.material.color.copy(color).multiplyScalar(2 + 4 * look.intensity)
        placeDots(cable)
      }
    },

    animate(dtSeconds) {
      let moving = false
      for (const cable of cables) {
        if (cable.look.particles === 0 || cable.direction === 0) continue
        moving = true
        cable.phase = (cable.phase + cable.direction * cable.look.speed * dtSeconds / cable.length) % 1
        placeDots(cable)
      }
      return moving
    },

    particlesOn(cableId) {
      return byId.get(cableId)?.dots.count ?? 0
    },

    dispose() {
      for (const cable of cables) {
        cable.tube.geometry.dispose()
        cable.tube.material.dispose()
        cable.dots.material.dispose()
        cable.dots.dispose()
      }
      dotGeometry.dispose()
      group.clear()
    },
  }
}
