import { EVENT_MARK } from '../eventLog'
import type { EventType } from '../types'

/** Kropka zdarzenia w kolorze energii, której dotyczy: pełna albo sam obrys (EVENT_MARK). */
export function EventDot({ type }: { type: EventType }) {
  const { energy, ring } = EVENT_MARK[type]
  return <span className={ring ? 'event-dot ring' : 'event-dot'} style={{ color: `var(--${energy})` }} aria-hidden="true" />
}
