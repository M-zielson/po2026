import { formatKw } from '../format'
import type { StepResult } from '../types'
import { clampStep, SPEEDS, type Speed } from './timeline'
import './TimeBar.css'

/**
 * Wspólny pasek panelu i makiety: suwak przez kroki doby, odtwarzanie i prędkość,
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
      <button className="play" onClick={onPlay} disabled={loading || count < 2}
        aria-label={playing ? 'Pauza' : 'Odtwarzaj dobę'}>
        {playing ? '❚❚' : '▶'}
      </button>
      <input
        type="range" min={0} max={count - 1} value={clampStep(step, count)}
        aria-label="Chwila doby" aria-valuetext={labels[clampStep(step, count)]}
        onChange={(e) => onStep(Number(e.target.value))}
      />
      <span className="time-now">{labels[clampStep(step, count)]}</span>
      <label className="speed">
        prędkość{' '}
        <select value={speed} onChange={(e) => onSpeed(Number(e.target.value) as Speed)}>
          {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
        </select>
      </label>
      <p className="time-summary">
        produkcja <b>{formatKw(current.productionKw)}</b> · zużycie <b>{formatKw(current.consumptionKw)}</b> ·
        magazyn <b>{current.batteryKw > 0 ? 'ładowanie ' : current.batteryKw < 0 ? 'rozładowanie ' : ''}
          {formatKw(Math.abs(current.batteryKw))}</b> · sieć <b>{grid > 0 ? 'import' : grid < 0 ? 'eksport' : '—'}{' '}
          {formatKw(Math.abs(grid))}</b>
      </p>
    </div>
  )
}
