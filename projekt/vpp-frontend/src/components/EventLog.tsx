import type { EventRow } from '../eventLog'
import { EventDot } from './EventDot'

/**
 * Pełny dziennik doby pod osią (zdarzenia z EventLogListener po stronie serwera), domyślnie zwinięty:
 * te same zdarzenia są kropkami na osi. Kliknięcie wybiera kwadrans we wspólnej sesji.
 */
export function EventLog({ rows, index, onSelect }: {
  rows: EventRow[]
  index: number
  onSelect: (index: number) => void
}) {
  if (rows.length === 0) return null
  return (
    <details className="fold">
      <summary>Dziennik doby <span className="muted">wszystkie zdarzenia: {rows.length}</span></summary>
      <EventList rows={rows} index={index} onSelect={onSelect} />
    </details>
  )
}

/** Lista zdarzeń; podświetlone są te z wybranego kwadransa. */
export function EventList({ rows, index, onSelect }: {
  rows: EventRow[]
  index: number
  onSelect: (index: number) => void
}) {
  return (
    <ol className="event-list">
      {rows.map(({ event, index: stepIndex, label }, i) => (
        <li key={`${event.time}-${event.type}-${i}`}>
          <button type="button" disabled={stepIndex < 0} aria-current={stepIndex === index ? 'true' : undefined}
            onClick={() => onSelect(stepIndex)} title="Pokaż ten kwadrans">
            <EventDot type={event.type} />
            <time dateTime={event.time}>{label}</time>
            <span>{event.description}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}
