import { formatKw } from '../format'
import type { StepResult } from '../types'
import { PlayButton, SpeedSelect } from './PlayControls'
import { clampStep, type Speed } from './timeline'
import './TimeBar.css'

/**
 * Pasek czasu pod makietą (w panelu jego rolę ma oś doby): suwak przez kroki doby, odtwarzanie i prędkość,
 * a obok stan osiedla w wybranej chwili.
 */
export function TimeBar({ steps, labels, step, onStep, playing, speed, onPlay, onSpeed, loading }: {
  steps: StepResult[]
  /** Etykiety czasu lokalnego „HH:mm” dla kolejnych kroków. */
  labels: string[]
  step: number
  onStep: (step: number) => void
  playing: boolean
  speed: Speed
  onPlay: () => void
  onSpeed: (speed: Speed) => void
  loading: boolean
}) {
  const count = steps.length

  const current = steps[clampStep(step, count)]
  if (!current) return null
  const grid = current.gridKw

  return (
    <div className="time-bar">
      <PlayButton playing={playing} disabled={loading || count < 2} onPlay={onPlay} />
      <input
        type="range" min={0} max={count - 1} value={clampStep(step, count)}
        aria-label="Chwila doby" aria-valuetext={labels[clampStep(step, count)]}
        onChange={(e) => onStep(Number(e.target.value))}
      />
      <span className="time-now">{labels[clampStep(step, count)]}</span>
      <SpeedSelect speed={speed} onSpeed={onSpeed} />
      <p className="time-summary">
        produkcja <b>{formatKw(current.productionKw)}</b> · zużycie <b>{formatKw(current.consumptionKw)}</b> ·
        magazyn <b>{current.batteryKw > 0 ? 'ładowanie ' : current.batteryKw < 0 ? 'rozładowanie ' : ''}
          {formatKw(Math.abs(current.batteryKw))}</b> · sieć <b>{grid > 0 ? 'import' : grid < 0 ? 'eksport' : '—'}{' '}
          {formatKw(Math.abs(grid))}</b>
      </p>
    </div>
  )
}
