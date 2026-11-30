import { useEffect, useRef, useState } from 'react'
import type { EstateConfig } from '../types'
import { createEstateScene, type SceneControls } from './renderer'

export function EstateScene({ estate, selectedId, onSelect }: {
  estate: EstateConfig; selectedId: string | null; onSelect: (id: string | null) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const controls = useRef<SceneControls | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!host.current) return
    setError(null)
    try {
      controls.current = createEstateScene(host.current, estate, onSelect,
        () => setError('Utracono kontekst grafiki. Odśwież widok, aby ponownie otworzyć makietę.'))
    } catch {
      setError('Nie udało się otworzyć makiety 3D. Sprawdź obsługę WebGL w przeglądarce.')
    }
    return () => {
      controls.current?.dispose()
      controls.current = null
    }
  }, [estate, onSelect])
  useEffect(() => { controls.current?.select(selectedId) }, [estate, selectedId])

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
      <p className="scene-directions">x → wschód · z → południe</p>
    </div>
  )
}
