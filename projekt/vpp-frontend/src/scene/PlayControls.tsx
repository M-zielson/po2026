import { SPEEDS, type Speed } from './timeline'
import './PlayControls.css'

/** Odtwarzanie doby: te same przyciski na osi doby w panelu i na pasku czasu makiety. */
export function PlayButton({ playing, disabled, onPlay }: { playing: boolean; disabled: boolean; onPlay: () => void }) {
  return (
    <button type="button" className="play" onClick={onPlay} disabled={disabled} aria-label={playing ? 'Pauza' : 'Odtwarzaj dobę'}>
      {playing ? '❚❚' : '▶'}
    </button>
  )
}

export function SpeedSelect({ speed, onSpeed }: { speed: Speed; onSpeed: (speed: Speed) => void }) {
  return (
    <label className="speed">
      prędkość{' '}
      <select value={speed} onChange={(e) => onSpeed(Number(e.target.value) as Speed)}>
        {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
      </select>
    </label>
  )
}
