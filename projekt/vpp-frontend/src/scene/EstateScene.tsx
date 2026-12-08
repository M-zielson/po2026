import { useEffect, useRef, useState } from 'react'
import type { EstateConfig } from '../types'
import { LOOK_COLORS } from './assetLayer'
import { FLOW_COLORS } from './energyLayer'
import { createEstateScene, type SceneControls, type SceneMoment } from './renderer'

export function EstateScene({ estate, selectedId, onSelect, moment }: {
  estate: EstateConfig; selectedId: string | null; onSelect: (id: string | null) => void
  /** Wybrana chwila doby: kable, obiekty, słońce (null = brak wyniku symulacji). */
  moment: SceneMoment | null
}) {
  const host = useRef<HTMLDivElement>(null)
  const controls = useRef<SceneControls | null>(null)
  const latest = useRef(moment)
  latest.current = moment
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!host.current) return
    setError(null)
    try {
      controls.current = createEstateScene(host.current, estate, onSelect,
        () => setError('Utracono kontekst grafiki. Odśwież widok, aby ponownie otworzyć makietę.'))
      controls.current.setMoment(latest.current)
    } catch {
      setError('Nie udało się otworzyć makiety 3D. Sprawdź obsługę WebGL w przeglądarce.')
    }
    return () => {
      controls.current?.dispose()
      controls.current = null
    }
  }, [estate, onSelect])
  useEffect(() => { controls.current?.select(selectedId) }, [estate, selectedId])
  useEffect(() => { controls.current?.setMoment(moment) }, [moment])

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
        <li><i style={{ background: FLOW_COLORS.purple }} />magazyn (słupek na dachu: naładowanie)</li>
        <li><i style={{ background: LOOK_COLORS.pv.getStyle() }} />panele: świecą przy produkcji</li>
        <li><i style={{ background: LOOK_COLORS.window.getStyle() }} />okna po zmroku: zużycie budynku</li>
        <li><i style={{ background: LOOK_COLORS.failure.getStyle() }} />awaria: panele, wiatrak albo magazyn</li>
      </ul>
      <p className="scene-directions">x → wschód · z → południe · punkty płyną w kierunku przepływu</p>
    </div>
  )
}
