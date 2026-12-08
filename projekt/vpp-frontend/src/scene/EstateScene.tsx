import { useEffect, useMemo, useRef, useState } from 'react'
import { failedAssets } from '../operatorSettings'
import { SCENE } from '../palette'
import type { EstateConfig, SimulationResult } from '../types'
import { consumptionPeaks } from './assetLook'
import { cableFlows, dayMaxKw } from './flows'
import { buildNetwork } from './network'
import { createEstateScene, type SceneControls, type SceneMoment } from './renderer'

/** Wybrana chwila policzonej doby w postaci, którą rysuje makieta; null = brak wyniku symulacji. */
function useMoment(estate: EstateConfig, result: SimulationResult | null, index: number, label: string): SceneMoment | null {
  const network = useMemo(() => buildNetwork(estate.assets), [estate])
  const day = useMemo(() => result && { maxKw: dayMaxKw(network, result.steps), peaks: consumptionPeaks(result.steps) }, [network, result])
  return useMemo(() => {
    const step = result?.steps[index]
    return step && day ? { step, flows: cableFlows(network, step), ...day, failed: failedAssets(result.settings.outages, label) } : null
  }, [network, result, day, index, label])
}

/** Makieta 3D z przepływem prądu, przyciskami kamery i legendą. Jedyny komponent, który wczytuje Three.js. */
export function EstateScene({ estate, selectedId, onSelect, result, index, label }: {
  estate: EstateConfig
  selectedId: string | null
  onSelect: (id: string | null) => void
  result: SimulationResult | null
  /** Wybrany kwadrans i jego godzina czasu lokalnego. */
  index: number
  label: string
}) {
  const moment = useMoment(estate, result, index, label)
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
        () => setError('Makieta przestała działać, bo przeglądarka odebrała jej kartę graficzną. Odśwież stronę.'))
      controls.current.setMoment(latest.current)
    } catch {
      setError('Nie udało się otworzyć makiety 3D. Sprawdź, czy przeglądarka ma włączone WebGL.')
    }
    return () => {
      controls.current?.dispose()
      controls.current = null
    }
  }, [estate, onSelect])
  useEffect(() => { controls.current?.select(selectedId) }, [estate, selectedId])
  useEffect(() => { controls.current?.setMoment(moment) }, [moment])

  return <>
    <div className="estate-canvas" ref={host} />
    {error ? <p className="scene-message" role="alert">{error}</p> : <>
      <div className="scene-tools" role="group" aria-label="Sterowanie kamerą">
        <button type="button" onClick={() => controls.current?.reset()}>Widok początkowy</button>
        <button type="button" aria-label="Przybliż makietę" title="Przybliż (też Ctrl i kółko myszy)" onClick={() => controls.current?.zoom(0.8)}>+</button>
        <button type="button" aria-label="Oddal makietę" title="Oddal (też Ctrl i kółko myszy)" onClick={() => controls.current?.zoom(1.25)}>−</button>
      </div>
      {/* Zwinięta, bo zasłoniłaby osiedle; import, eksport i magazyn mają takie barwy jak na osi doby. */}
      <details className="flow-legend">
        <summary>Legenda</summary>
        <ul aria-label="Kolory na makiecie">
          <li><i style={{ background: SCENE.own }} />prąd z paneli i wiatraka, eksport</li>
          <li><i style={{ background: SCENE.import }} />import z sieci</li>
          <li><i style={{ background: SCENE.battery }} />magazyn, słupek na dachu: naładowanie</li>
          <li><i style={{ background: SCENE.panel }} />panele, świecą przy produkcji</li>
          <li><i style={{ background: SCENE.window }} />okna po zmroku: zużycie budynku</li>
          <li><i style={{ background: SCENE.outage }} />awaria</li>
        </ul>
      </details>
    </>}
  </>
}
