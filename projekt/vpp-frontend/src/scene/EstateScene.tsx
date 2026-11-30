import { useEffect, useRef, useState } from 'react'
import type { EstateConfig } from '../types'
import { FLOW_COLORS } from './energyLayer'
import type { CableFlow } from './flows'
import { createEstateScene, type SceneControls } from './renderer'

export function EstateScene({ estate, selectedId, onSelect, flows, maxKw }: {
  estate: EstateConfig; selectedId: string | null; onSelect: (id: string | null) => void
  /** Przepływy prądu w bieżącym kroku doby (null = brak wyniku symulacji). */
  flows: Map<string, CableFlow> | null
  maxKw: number
}) {
  const host = useRef<HTMLDivElement>(null)
  const controls = useRef<SceneControls | null>(null)
  const latest = useRef({ flows, maxKw })
  latest.current = { flows, maxKw }
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!host.current) return
    setError(null)
    try {
      controls.current = createEstateScene(host.current, estate, onSelect,
        () => setError('Utracono kontekst grafiki. Odśwież widok, aby ponownie otworzyć makietę.'))
      controls.current.setFlows(latest.current.flows, latest.current.maxKw)
    } catch {
      setError('Nie udało się otworzyć makiety 3D. Sprawdź obsługę WebGL w przeglądarce.')
    }
    return () => {
      controls.current?.dispose()
      controls.current = null
    }
  }, [estate, onSelect])
  useEffect(() => { controls.current?.select(selectedId) }, [estate, selectedId])
  useEffect(() => { controls.current?.setFlows(flows, maxKw) }, [flows, maxKw])

  return (
    <div className="estate-stage">
      <div className="estate-canvas" ref={host} />
      {error ? <p className="scene-error" role="alert">{error}</p> : (
        <div className="scene-tools" aria-label="Sterowanie kamerą">
          <button onClick={() => controls.current?.reset()}>Widok początkowy</button>
          <button aria-label="Przybliż makietę" onClick={() => controls.current?.zoom(0.8)}>+</button>
          <button aria-label="Oddal makietę" onClick={() => controls.current?.zoom(1.25)}>−</button>
        </div>
      )}
      <ul className="flow-legend" aria-label="Kolory przepływu prądu">
        <li><i style={{ background: FLOW_COLORS.green }} />energia z paneli i wiatraka, eksport</li>
        <li><i style={{ background: FLOW_COLORS.amber }} />import z sieci (kupowana)</li>
        <li><i style={{ background: FLOW_COLORS.purple }} />magazyn</li>
      </ul>
      <p className="scene-directions">x → wschód · z → południe · punkty płyną w kierunku przepływu</p>
    </div>
  )
}
