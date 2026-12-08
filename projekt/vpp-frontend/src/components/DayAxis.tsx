import { memo, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import type { ChartSeries } from '../chartData'
import {
  areaPath, hourTicks, latestEvents, linePath, nextGesture, placeEvents, powerRange, powerTicks, priceRange, runsWhere, stepAfterKey,
  stepAreaPath, stepAt, stepPath, type Gesture, type HourTick, type Run,
} from '../dayAxis'
import type { EventRow } from '../eventLog'
import { formatKw, formatKwh, formatPrice } from '../format'
import { exportLimitLabel, outageLanes, runHours } from '../operatorSettings'
import { SPEEDS, type Speed } from '../scene/timeline'
import type { SimulationSession } from '../simulationSession'
import type { AssetConfig, OperatorSettings } from '../types'
import { useMediaQuery } from '../useMediaQuery'
import { EventDot } from './EventDot'
import './DayAxis.css'

/** Łączna wysokość wierszy „moc” i „sieć” [px]; dzielą ją proporcjonalnie do kW, więc 100 kW ma w obu tę samą wysokość. */
const POWER_HEIGHT = { tall: 200, low: 150 }
const BATTERY_HEIGHT = 52
const PRICE_HEIGHT = 56
/** Odstęp piętra kropek [px]. */
const EVENT_LANE = 18
/** Najkrótszy odcinek, w którym mieści się podpis („10:00–14:00”, „cena ujemna”) [część doby]. */
const CAPTION_FITS = { wide: 0.1, narrow: 0.3 }

interface Tick {
  y: number
  label: string
}

/** Nieruchoma część wiersza. memo: podczas odtwarzania zmieniają się tylko kreska i liczby, a nie kształty. */
const Shapes = memo(function Shapes({ count, height, children }: { count: number; height: number; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${count} ${height}`} height={height} preserveAspectRatio="none" aria-hidden="true">{children}</svg>
  )
})

/** Wartość po lewej: nazwa z próbką koloru zastępuje legendę. */
function Value({ color, line, name, value }: { color: string; line?: boolean; name: string; value: string }) {
  return (
    <div className="axis-value">
      <i className={line ? 'swatch line' : 'swatch'} style={{ background: `var(--${color})` }} />
      <span>{name}</span>
      <b>{value}</b>
    </div>
  )
}

/**
 * Oś doby: moc, sieć, magazyn, cena, awarie i zdarzenia na wspólnej osi czasu. Wartości po lewej dotyczą wybranego
 * kwadransa, a po najechaniu myszą – kwadransa pod kursorem. Kliknięcie, przeciągnięcie i klawisze wybierają
 * kwadrans we wspólnej sesji, więc makieta przechodzi do tej samej chwili.
 */
export function DayAxis({ series, base, settings, events, assets, session, actions }: {
  series: ChartSeries
  /** Ta sama doba z ustawieniami domyślnymi: wyznacza skalę, żeby nie skakała po zmianie ustawień. */
  base: ChartSeries | null
  settings: OperatorSettings
  events: EventRow[]
  assets: AssetConfig[]
  session: SimulationSession
  /** Przyciski pod osią. */
  actions?: ReactNode
}) {
  const { index, selectStep } = session
  const { labels } = series
  const count = labels.length
  const narrow = useMediaQuery('(max-width: 700px)')
  // Niskie okno (laptop): niższe wykresy, żeby makieta i cała oś były widoczne naraz.
  const powerHeight = useMediaQuery('(max-height: 920px)') ? POWER_HEIGHT.low : POWER_HEIGHT.tall
  const captionFits = narrow ? CAPTION_FITS.narrow : CAPTION_FITS.wide
  const slider = useRef<HTMLDivElement>(null)
  const press = useRef<{ x: number; y: number; gesture: Gesture } | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  // Po zmianie dnia kursor może wskazywać kwadrans, którego nowa doba nie ma.
  const shown = hovered !== null && hovered < count ? hovered : index

  const ticks = useMemo(() => hourTicks(labels, narrow ? 6 : 2), [labels, narrow])
  const power = useMemo(() => powerShapes(series, base, powerHeight), [series, base, powerHeight])
  const capacityKwh = assets.reduce((sum, asset) => sum + (asset.type === 'BATTERY' ? asset.capacityKwh : 0), 0)
  const battery = useMemo(() => {
    const y = (kwh: number) => BATTERY_HEIGHT - 2 - kwh / (capacityKwh || 1) * (BATTERY_HEIGHT - 13)
    return {
      y,
      shapes: <><path className="battery area" d={areaPath(series.socKwh, y)} /><path className="battery line" d={linePath(series.socKwh, y)} /></>,
    }
  }, [series, capacityKwh])
  const price = useMemo(() => priceShapes(series.pricePlnPerKwh), [series])
  const lanes = useMemo(() => outageLanes(settings.outages, labels, assets), [settings, labels, assets])
  const isBattery = (id: string) => assets.some(asset => asset.id === id && asset.type === 'BATTERY')
  const failedRuns = (battery: boolean) => {
    const runs = lanes.filter(lane => isBattery(lane.assetId) === battery).flatMap(lane => lane.runs)
    // Awarie kilku źródeł naraz to jedno tło, a nie kilka coraz ciemniejszych.
    return runsWhere(count, i => runs.some(run => i >= run.first && i <= run.last))
  }
  const placed = useMemo(() => placeEvents(events, narrow ? 7 : 3), [events, narrow])
  const eventLanes = Math.max(1, ...placed.map(({ lane }) => lane + 1))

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

  const batteryKw = series.batteryKw[shown]
  const currentPrice = series.pricePlnPerKwh[shown]
  const limitKw = settings.exportLimitKw
  const latest = latestEvents(events, shown)

  return (
    <section className="day-axis" aria-label="Przebieg doby">
      <div className="axis-rows">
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
              aria-valuetext={`${labels[index]}, produkcja ${formatKw(series.productionKw[index])}, zużycie ${formatKw(series.consumptionKw[index])}`}>
              <HourLabels ticks={ticks} count={count} />
              <span className="axis-handle" style={{ left: at(index + 0.5) }} />
            </div>
          </div>
        </div>

        <div className="axis-row">
          <div className="axis-values">
            <Value color="production" name="Produkcja" value={formatKw(series.productionKw[shown])} />
            <Value color="text" line name="Zużycie" value={formatKw(series.consumptionKw[shown])} />
          </div>
          {plot(power.powerHeight, <Shapes count={count} height={power.powerHeight}>{power.power}</Shapes>,
            { scale: power.powerScale, failed: failedRuns(false) })}
        </div>

        <div className="axis-row">
          <div className="axis-values">
            <Value color="import" name="Import z sieci" value={formatKw(series.importKw[shown])} />
            <Value color="export" name="Eksport do sieci" value={formatKw(series.exportKw[shown])} />
          </div>
          {plot(power.gridHeight, <>
            <Shapes count={count} height={power.gridHeight}>{power.grid}</Shapes>
            {limitKw !== null && limitKw <= power.range.exportKw && (
              <span className="axis-limit" style={{ top: power.gridY(-limitKw) }}>
                <span>{limitKw === 0 ? 'zakaz eksportu' : `limit eksportu ${exportLimitLabel(limitKw)}`}</span>
              </span>
            )}
          </>, { scale: power.gridScale })}
        </div>

        {capacityKwh > 0 && <div className="axis-row">
          <div className="axis-values">
            <Value color="battery" name="Magazyn" value={formatKwh(series.socKwh[shown])} />
            <p>{batteryKw === 0 ? 'bez pracy' : `${batteryKw > 0 ? 'ładowanie' : 'rozładowanie'} ${formatKw(Math.abs(batteryKw))}`}</p>
          </div>
          {plot(BATTERY_HEIGHT, <Shapes count={count} height={BATTERY_HEIGHT}>{battery.shapes}</Shapes>,
            { scale: [{ y: battery.y(capacityKwh), label: `${capacityKwh}` }], failed: failedRuns(true) })}
        </div>}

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

        {lanes.map(lane => (
          <div key={lane.assetId} className="axis-row">
            <div className="axis-values">
              <div className="axis-value"><i className="swatch" style={{ background: 'var(--outage)' }} /><span>Awaria: {lane.name}</span></div>
            </div>
            {plot(26, lane.runs.map(run => (
              <span key={run.first} className="axis-outage" title={`${lane.name} ${runHours(run, labels)}`}
                style={{ left: at(run.first), width: at(run.last + 1 - run.first) }}>
                {(run.last + 1 - run.first) / count >= captionFits && runHours(run, labels)}
              </span>
            )))}
          </div>
        ))}

        {placed.length > 0 && <div className="axis-row">
          <div className="axis-values"><div className="axis-value"><span>Zdarzenia</span></div></div>
          {/* Dla klawiatury i czytników ekranu te same zdarzenia są w dzienniku pod osią. */}
          {plot(eventLanes * EVENT_LANE + 8, placed.map(({ row, lane }, i) => (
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
        </div>}
      </div>

      <div className="axis-footer">
        <p className="axis-latest">
          {latest.map((row, i) => (
            <span key={i}><EventDot type={row.event.type} /><time dateTime={row.event.time}>{row.label}</time>{row.event.description}</span>
          ))}
          {latest.length === 0 && <span className="muted">
            {events.length === 0 ? 'Tej doby nie było żadnych zdarzeń.' : 'Do tej chwili nie było zdarzeń.'}
          </span>}
        </p>
        {actions}
      </div>
    </section>
  )
}

function HourLabels({ ticks, count }: { ticks: HourTick[]; count: number }) {
  return ticks.map(({ position, label }) => (
    <span key={position} className="axis-hour" style={{ left: `${100 * position / count}%` }}>{label.slice(0, 2)}</span>
  ))
}

/** height to łączna wysokość obu wierszy [px] (POWER_HEIGHT). */
function powerShapes(series: ChartSeries, base: ChartSeries | null, height: number) {
  const range = powerRange(base ? [series, base] : [series])
  const pxPerKw = height / (range.powerKw + range.importKw + range.exportKw)
  const powerHeight = Math.round(range.powerKw * pxPerKw) + 6
  const gridHeight = Math.round((range.importKw + range.exportKw) * pxPerKw) + 8
  const powerY = (kw: number) => powerHeight - 1 - kw * pxPerKw
  /** Import dodatni w górę, eksport ujemny w dół. */
  const gridY = (kw: number) => 4 + (range.importKw - kw) * pxPerKw
  return {
    range, powerHeight, gridHeight, gridY,
    powerScale: powerTicks(range.powerKw).map(kw => ({ y: powerY(kw), label: `${kw}` })),
    gridScale: [
      ...powerTicks(range.importKw).map(kw => ({ y: gridY(kw), label: `${kw}` })),
      { y: gridY(0), label: '0' },
      ...powerTicks(range.exportKw).map(kw => ({ y: gridY(-kw), label: `${kw}` })),
    ],
    power: <>
      <path className="production area" d={areaPath(series.productionKw, powerY)} />
      <path className="production line" d={linePath(series.productionKw, powerY)} />
      <path className="consumption line" d={linePath(series.consumptionKw, powerY)} />
    </>,
    grid: <>
      <path className="import" d={areaPath(series.importKw, gridY)} />
      <path className="export" d={areaPath(series.exportKw, kw => gridY(-kw))} />
    </>,
  }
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
