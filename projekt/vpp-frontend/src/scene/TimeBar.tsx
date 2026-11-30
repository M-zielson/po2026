import { useEffect, useState } from 'react'
import { formatKw } from '../format'
import type { StepResult } from '../types'
import { clampStep, intervalMs, nextStep, SPEEDS, type Speed } from './timeline'

/**
 * Pasek czasu pod makietą: suwak przez kroki doby, odtwarzanie i prędkość,
 * a obok stan osiedla w wybranej chwili.
 */
export function TimeBar({ steps, labels, step, onStep }: {
  steps: StepResult[]
  /** Etykiety czasu lokalnego „HH:mm” dla kolejnych kroków. */
  labels: string[]
  step: number
  onStep: (step: number) => void
}) {
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<Speed>(4)
  const count = steps.length

  useEffect(() => {
    if (!playing || count === 0) return
    const timer = window.setInterval(() => onStep(nextStep(clampStep(step, count), count)), intervalMs(speed))
    return () => window.clearInterval(timer)
  }, [playing, speed, step, count, onStep])

  const current = steps[clampStep(step, count)]
  if (!current) return null
  const grid = current.gridKw

  return (
    <div className="time-bar">
      <button className="play" onClick={() => setPlaying((p) => !p)} aria-label={playing ? 'Pauza' : 'Odtwarzaj dobę'}>
        {playing ? '❚❚' : '▶'}
      </button>
      <input
        type="range" min={0} max={count - 1} value={clampStep(step, count)}
        aria-label="Chwila doby" aria-valuetext={labels[step]}
        onChange={(e) => onStep(Number(e.target.value))}
      />
      <span className="time-now">{labels[clampStep(step, count)]}</span>
      <label className="speed">
        prędkość{' '}
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value) as Speed)}>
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
