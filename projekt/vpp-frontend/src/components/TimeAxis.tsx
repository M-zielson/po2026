import { memo, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import {
  hourTicks, nextGesture, placeEvents, priceRange, runsWhere, stepAfterKey, stepAreaPath, stepAt, stepPath,
  type Gesture, type HourTick, type Run,
} from '../dayAxis'
import type { EventRow } from '../eventLog'
import { formatPrice } from '../format'
import { SPEEDS, type Speed } from '../scene/timeline'
import type { SimulationSession } from '../simulationSession'
import { useMediaQuery } from '../useMediaQuery'
import { EventDot } from './EventDot'
import './TimeAxis.css'

/** Wspólna część osi doby (DayAxis) i osi porównania (ComparisonAxis): zegar, wybór kwadransa, wiersz ceny i zdarzeń. */

const PRICE_HEIGHT = 56
/** Odstęp piętra kropek [px]. */
const EVENT_LANE = 18
/** Najkrótszy odcinek, w którym mieści się podpis („10:00–14:00”, „cena ujemna”) [część doby]. */
const CAPTION_FITS = { wide: 0.1, narrow: 0.3 }

export interface Tick {
  y: number
  label: string
}

/** Nieruchoma część wiersza. memo: podczas odtwarzania zmieniają się tylko kreska i liczby, a nie kształty. */
export const Shapes = memo(function Shapes({ count, height, children }: { count: number; height: number; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${count} ${height}`} height={height} preserveAspectRatio="none" aria-hidden="true">{children}</svg>
  )
})

/** Wartość po lewej: nazwa z próbką koloru zastępuje legendę. */
export function Value({ color, line, name, value }: { color: string; line?: boolean; name: string; value: string }) {
  return (
    <div className="axis-value">
      <i className={line ? 'swatch line' : 'swatch'} style={{ background: `var(--${color})` }} />
      <span>{name}</span>
      <b>{value}</b>
    </div>
  )
}

/**
 * Oś czasu z kwadransem wspólnej sesji. Kliknięcie, przeciągnięcie i klawisze wybierają kwadrans, więc oś doby,
 * makieta i oś porównania pokazują tę samą chwilę. Zwraca stan i funkcje rysujące wiersze.
 */
export function useTimeAxis(labels: string[], session: SimulationSession) {
  const { selectStep } = session
  const count = labels.length
  // Oś porównania może przez chwilę mieć jeszcze dobę o innej długości niż sesja (dni zmiany czasu).
  const index = Math.min(session.index, count - 1)
  const narrow = useMediaQuery('(max-width: 700px)')
  const captionFits = narrow ? CAPTION_FITS.narrow : CAPTION_FITS.wide
  const slider = useRef<HTMLDivElement>(null)
  const press = useRef<{ x: number; y: number; gesture: Gesture } | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  // Po zmianie dnia kursor może wskazywać kwadrans, którego nowa doba nie ma.
  const shown = hovered !== null && hovered < count ? hovered : index
  const ticks = useMemo(() => hourTicks(labels, narrow ? 6 : 2), [labels, narrow])

  const stepUnder = (event: PointerEvent) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    return stepAt((event.clientX - left) / width, count)
  }
  const pointer = {
    onPointerDown: (event: PointerEvent) => {
      if (event.button !== 0) return
      event.currentTarget.setPointerCapture(event.pointerId)
      const mouse = event.pointerType === 'mouse'
      press.current = { x: event.clientX, y: event.clientY, gesture: mouse ? 'drag' : 'tap' }
      if (mouse) selectStep(stepUnder(event))
    },
    onPointerMove: (event: PointerEvent) => {
      if (press.current) {
        press.current.gesture = nextGesture(press.current.gesture, event.clientX - press.current.x, event.clientY - press.current.y)
        if (press.current.gesture === 'drag') selectStep(stepUnder(event))
        setHovered(null)
      } else if (event.pointerType === 'mouse') setHovered(stepUnder(event))
    },
    onPointerUp: (event: PointerEvent) => {
      if (!press.current) return
      if (press.current.gesture !== 'scroll') selectStep(stepUnder(event))
      press.current = null
      // Po kliknięciu osi strzałki na klawiaturze od razu przesuwają czas.
      slider.current?.focus({ preventScroll: true })
    },
    // Przeglądarka przejęła palec do przewijania strony.
    onPointerCancel: () => { press.current = null },
    onPointerLeave: () => setHovered(null),
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const next = stepAfterKey(event.key, index, count)
    if (next === null || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    setHovered(null)
    selectStep(next)
  }

  const at = (position: number) => `${100 * position / count}%`
  const plot = (height: number, content: ReactNode, options: { scale?: Tick[]; failed?: Run[]; className?: string } = {}) => (
    <div className="axis-plot-cell">
      <div className={`axis-plot ${options.className ?? ''}`} style={{ height }} {...pointer}>
        {ticks.map(tick => <span key={tick.position} className="axis-hour-line" style={{ left: at(tick.position) }} />)}
        {options.scale?.map(tick => <span key={tick.y} className="axis-scale-line" style={{ top: tick.y }} />)}
        {options.failed?.map(run => (
          <span key={run.first} className="axis-failed" style={{ left: at(run.first), width: at(run.last + 1 - run.first) }} />
        ))}
        {content}
        {shown !== index && <span className="axis-cursor preview" style={{ left: at(shown + 0.5) }} />}
        <span className="axis-cursor" style={{ left: at(index + 0.5) }} />
      </div>
      {options.scale?.map(tick => <span key={tick.y} className="axis-scale-label" style={{ top: tick.y }}>{tick.label}</span>)}
    </div>
  )

  /** Pierwszy wiersz: odtwarzanie, godzina i suwak; valueText opisuje wybrany kwadrans czytnikom ekranu. */
  const clock = (valueText: string) => (
    <div className="axis-row">
      <div className="axis-clock">
        <button type="button" className="play" disabled={session.loading || count < 2} onClick={session.togglePlayback}
          aria-label={session.playing ? 'Pauza' : 'Odtwarzaj dobę'}>
          {session.playing ? '❚❚' : '▶'}
        </button>
        <span className={shown === index ? 'time-now' : 'time-now preview'}>{labels[shown]}</span>
        <select aria-label="Prędkość odtwarzania" title="Prędkość odtwarzania" value={session.speed}
          onChange={event => session.setSpeed(Number(event.target.value) as Speed)}>
          {SPEEDS.map(speed => <option key={speed} value={speed}>{speed}×</option>)}
        </select>
      </div>
      <div className="axis-plot-cell">
        <div className="axis-plot axis-hours" ref={slider} {...pointer} onKeyDown={onKeyDown}
          role="slider" tabIndex={0} aria-label="Chwila doby" aria-valuemin={0} aria-valuemax={count - 1} aria-valuenow={index}
          aria-valuetext={`${labels[index]}, ${valueText}`}>
          <HourLabels ticks={ticks} count={count} />
          <span className="axis-handle" style={{ left: at(index + 0.5) }} />
        </div>
      </div>
    </div>
  )

  const eventRow = (name: string, rows: EventRow[]) => {
    const placed = placeEvents(rows, narrow ? 7 : 3)
    const lanes = Math.max(1, ...placed.map(({ lane }) => lane + 1))
    return placed.length > 0 && (
      <div className="axis-row">
        <div className="axis-values"><div className="axis-value"><span>{name}</span></div></div>
        {/* Dla klawiatury i czytników ekranu te same zdarzenia są w dzienniku pod osią. */}
        {plot(lanes * EVENT_LANE + 8, placed.map(({ row, lane }, i) => (
          <button key={i} type="button" className="axis-event" tabIndex={-1} aria-hidden="true"
            title={`${row.label} ${row.event.description}`}
            style={{ left: at(row.index + 0.5), top: 4 + lane * EVENT_LANE }}
            // Kropka jest szersza niż kwadrans, więc wybiera swój kwadrans, a nie ten pod kursorem.
            onPointerDown={event => event.stopPropagation()}
            onPointerUp={event => event.stopPropagation()}
            onPointerMove={event => {
              event.stopPropagation()
              if (event.pointerType === 'mouse') setHovered(row.index)
            }}
            onClick={() => selectStep(row.index)}>
            <EventDot type={row.event.type} />
          </button>
        )))}
      </div>
    )
  }

  return { count, index, shown, captionFits, at, plot, clock, eventRow }
}

export type TimeAxis = ReturnType<typeof useTimeAxis>

/** Wiersz ceny z wyróżnionymi godzinami, w których za oddany prąd się dopłaca. */
export function PriceRow({ prices, axis }: { prices: number[]; axis: TimeAxis }) {
  const { count, shown, captionFits, at, plot } = axis
  const price = useMemo(() => priceShapes(prices), [prices])
  const currentPrice = prices[shown]
  return (
    <div className="axis-row">
      <div className="axis-values">
        <Value color="text" line name="Cena prądu" value={formatPrice(currentPrice)} />
        <p>{currentPrice < 0 && 'za oddany prąd się dopłaca'}</p>
      </div>
      {plot(PRICE_HEIGHT, <>
        {price.negative.map(run => (
          <span key={run.first} className="axis-negative-hours" style={{ left: at(run.first), width: at(run.last + 1 - run.first) }} />
        ))}
        <Shapes count={count} height={PRICE_HEIGHT}>{price.shapes}</Shapes>
        {price.negative.filter(run => (run.last + 1 - run.first) / count >= captionFits).map(run => (
          <span key={run.first} className="axis-negative" style={{ left: at(run.first), top: 4 }}>
            cena ujemna
          </span>
        ))}
      </>, { scale: price.scale })}
    </div>
  )
}

function HourLabels({ ticks, count }: { ticks: HourTick[]; count: number }) {
  return ticks.map(({ position, label }) => (
    <span key={position} className="axis-hour" style={{ left: `${100 * position / count}%` }}>{label.slice(0, 2)}</span>
  ))
}

function priceShapes(prices: number[]) {
  const { min, max } = priceRange(prices)
  const y = (price: number) => 4 + (max - price) / (max - min) * (PRICE_HEIGHT - 8)
  const label = (price: number) => price.toLocaleString('pl-PL')
  return {
    negative: runsWhere(prices.length, i => prices[i] < 0),
    scale: [{ y: y(max), label: label(max) }, { y: y(0), label: '0' }],
    shapes: <>
      <path className="price negative" d={stepAreaPath(prices.map(price => Math.min(price, 0)), y)} />
      <path className="price line" d={stepPath(prices, y)} />
    </>,
  }
}
