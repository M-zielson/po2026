import { useMemo, type ReactNode } from 'react'
import type { ChartSeries } from '../chartData'
import { areaPath, latestEvents, linePath, powerRange, powerTicks, runsWhere } from '../dayAxis'
import type { EventRow } from '../eventLog'
import { formatKw, formatKwh } from '../format'
import { exportLimitLabel, outageLanes, runHours } from '../operatorSettings'
import type { SimulationSession } from '../simulationSession'
import type { AssetConfig, OperatorSettings } from '../types'
import { useMediaQuery } from '../useMediaQuery'
import { EventDot } from './EventDot'
import { PriceRow, Shapes, useTimeAxis, Value } from './TimeAxis'

/** Łączna wysokość wierszy „moc” i „sieć” [px]; dzielą ją proporcjonalnie do kW, więc 100 kW ma w obu tę samą wysokość. */
const POWER_HEIGHT = { tall: 200, low: 150 }
const BATTERY_HEIGHT = 52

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
  const { labels } = series
  const axis = useTimeAxis(labels, session)
  const { count, index, shown, captionFits, at, plot } = axis
  // Niskie okno (laptop): niższe wykresy, żeby makieta i cała oś były widoczne naraz.
  const powerHeight = useMediaQuery('(max-height: 920px)') ? POWER_HEIGHT.low : POWER_HEIGHT.tall
  const power = useMemo(() => powerShapes(series, base, powerHeight), [series, base, powerHeight])
  const capacityKwh = assets.reduce((sum, asset) => sum + (asset.type === 'BATTERY' ? asset.capacityKwh : 0), 0)
  const battery = useMemo(() => {
    const y = (kwh: number) => BATTERY_HEIGHT - 2 - kwh / (capacityKwh || 1) * (BATTERY_HEIGHT - 13)
    return {
      y,
      shapes: <><path className="battery area" d={areaPath(series.socKwh, y)} /><path className="battery line" d={linePath(series.socKwh, y)} /></>,
    }
  }, [series, capacityKwh])
  const lanes = useMemo(() => outageLanes(settings.outages, labels, assets), [settings, labels, assets])
  const isBattery = (id: string) => assets.some(asset => asset.id === id && asset.type === 'BATTERY')
  const failedRuns = (battery: boolean) => {
    const runs = lanes.filter(lane => isBattery(lane.assetId) === battery).flatMap(lane => lane.runs)
    // Awarie kilku źródeł naraz to jedno tło, a nie kilka coraz ciemniejszych.
    return runsWhere(count, i => runs.some(run => i >= run.first && i <= run.last))
  }

  const batteryKw = series.batteryKw[shown]
  const limitKw = settings.exportLimitKw
  const latest = latestEvents(events, shown)

  return (
    <section className="day-axis" aria-label="Przebieg doby">
      <div className="axis-rows">
        {axis.clock(`produkcja ${formatKw(series.productionKw[index])}, zużycie ${formatKw(series.consumptionKw[index])}`)}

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

        <PriceRow prices={series.pricePlnPerKwh} axis={axis} />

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

        {axis.eventRow('Zdarzenia', events)}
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
