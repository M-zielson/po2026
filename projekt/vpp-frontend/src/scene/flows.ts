import type { AssetFlow, StepResult } from '../types'
import type { CableNetwork } from './network'

/**
 * Przepływ mocy na kablach makiety w jednym kroku doby, liczony z AssetFlow silnika.
 *
 * Każdy obiekt wprowadza do sieci osiedla moc netto = produkcja − zużycie (dla magazynu:
 * rozładowanie − ładowanie, dla przyłącza: import − eksport). Z kontraktu suma tych mocy w każdym
 * kroku wynosi zero. Moc w odcinku magistrali to suma wszystkiego, co jest po jego lewej stronie:
 * dodatnia płynie w stronę +x, ujemna w stronę −x.
 */

/** Rodzaj energii na kablu = kolor: zielony (OZE, eksport), bursztynowy (import), fioletowy (magazyn). */
export type FlowKind = 'green' | 'amber' | 'purple' | 'idle'

export interface CableFlow {
  kind: FlowKind
  /** Moc przepływu [kW], ≥ 0. */
  powerKw: number
  /** +1: zgodnie z kolejnością punktów kabla (odgałęzienie: od obiektu do magistrali; magistrala: w stronę +x), −1: przeciwnie, 0: brak przepływu. */
  direction: 1 | -1 | 0
}

/** Poniżej tej mocy kabel uznajemy za bezczynny [kW]. */
export const IDLE_KW = 0.05

/** Moc wprowadzana przez obiekt do sieci osiedla [kW]: + oddaje, − pobiera. */
export function injection(flow: AssetFlow): number {
  return flow.productionKw - flow.consumptionKw
}

function direction(powerKw: number): 1 | -1 | 0 {
  if (Math.abs(powerKw) < IDLE_KW) return 0
  return powerKw > 0 ? 1 : -1
}

/** Kolor odgałęzienia: magazyn fioletowy, przyłącze wg importu/eksportu, reszta zielona, a pobór przy imporcie – bursztynowy. */
function spurKind(flow: AssetFlow, estateImports: boolean): FlowKind {
  const net = injection(flow)
  if (Math.abs(net) < IDLE_KW) return 'idle'
  if (flow.type === 'BATTERY') return 'purple'
  if (flow.type === 'GRID') return net > 0 ? 'amber' : 'green'
  if (net > 0) return 'green'
  return estateImports ? 'amber' : 'green'
}

/** Przepływy na wszystkich kablach w kroku: klucz = id kabla (odgałęzienie albo odcinek magistrali). */
export function cableFlows(network: CableNetwork, step: StepResult): Map<string, CableFlow> {
  const byAsset = new Map(step.flows.map((f) => [f.assetId, f]))
  const estateImports = step.gridKw > IDLE_KW
  const result = new Map<string, CableFlow>()

  const atJoin = new Map<number, number>()
  for (const spur of network.spurs) {
    const flow = byAsset.get(spur.assetId)
    const net = flow ? injection(flow) : 0
    atJoin.set(spur.joinX, (atJoin.get(spur.joinX) ?? 0) + net)
    result.set(spur.id, {
      kind: flow ? spurKind(flow, estateImports) : 'idle',
      powerKw: Math.abs(net),
      direction: direction(net),
    })
  }

  let carried = 0
  for (const segment of network.trunk) {
    carried += atJoin.get(segment.fromX) ?? 0
    const kind: FlowKind = Math.abs(carried) < IDLE_KW ? 'idle' : estateImports ? 'amber' : 'green'
    result.set(segment.id, { kind, powerKw: Math.abs(carried), direction: direction(carried) })
  }
  return result
}

/** Największa moc na jakimkolwiek kablu w ciągu doby – stała skala świecenia dla całej doby. */
export function dayMaxKw(network: CableNetwork, steps: StepResult[]): number {
  let max = 0
  for (const step of steps) {
    for (const flow of cableFlows(network, step).values()) {
      max = Math.max(max, flow.powerKw)
    }
  }
  return max
}

export interface FlowLook {
  /** Jasność świecenia kabla 0–1. */
  intensity: number
  /** Liczba płynących punktów na kablu. */
  particles: number
  /** Prędkość punktów [m/s na makiecie]. */
  speed: number
}

export const MAX_PARTICLES = 40

/** Wygląd kabla: jaśniej, gęściej i szybciej przy większej mocy (pierwiastek – żeby małe moce też było widać). */
export function flowLook(flow: CableFlow, maxKw: number, lengthM: number): FlowLook {
  if (flow.direction === 0 || maxKw <= 0) {
    return { intensity: 0, particles: 0, speed: 0 }
  }
  const intensity = Math.min(1, Math.sqrt(flow.powerKw / maxKw))
  const perTenMetres = 0.6 + 1.6 * intensity
  const particles = Math.max(1, Math.min(MAX_PARTICLES, Math.round(lengthM / 10 * perTenMetres)))
  return { intensity, particles, speed: 6 + 22 * intensity }
}
