import { useMemo } from 'react'
import type { ComparisonSeries } from '../comparison'
import { costTicks, linePath } from '../dayAxis'
import type { EventRow } from '../eventLog'
import { formatKwh, formatPln } from '../format'
import type { SimulationSession } from '../simulationSession'
import { PriceRow, Shapes, useTimeAxis, Value } from './TimeAxis'

const COST_HEIGHT = 170
const BATTERY_HEIGHT = 84

/** Obie strategie na jednej osi czasu: koszt od początku doby, magazyn, cena i zdarzenia. Kwadrans jest wspólny z dobą. */
export function ComparisonAxis({ series, ruleEvents, priceEvents, capacityKwh, session }: {
  series: ComparisonSeries
  ruleEvents: EventRow[]
  priceEvents: EventRow[]
  /** Pojemność magazynów osiedla; 0 = bez magazynu. */
  capacityKwh: number
  session: SimulationSession
}) {
  const axis = useTimeAxis(series.labels, session)
  const { count, index, shown, plot } = axis
  const cost = useMemo(() => {
    const ticks = costTicks([...series.ruleCostPln, ...series.priceCostPln])
    const [min, max] = [ticks[0], ticks[ticks.length - 1]]
    const y = (pln: number) => 8 + (max - pln) / (max - min) * (COST_HEIGHT - 16)
    return {
      scale: ticks.map(pln => ({ y: y(pln), label: pln.toLocaleString('pl-PL') })),
      shapes: strategyLines(series.ruleCostPln, series.priceCostPln, y),
    }
  }, [series])
  const battery = useMemo(() => {
    const y = (kwh: number) => BATTERY_HEIGHT - 9 - kwh / (capacityKwh || 1) * (BATTERY_HEIGHT - 18)
    return {
      scale: [{ y: y(capacityKwh), label: `${capacityKwh}` }, { y: y(0), label: '0' }],
      shapes: strategyLines(series.ruleSocKwh, series.priceSocKwh, y),
    }
  }, [series, capacityKwh])

  return (
    <section className="day-axis" aria-label="Przebieg doby w obu strategiach">
      <div className="axis-rows">
        {axis.clock(`koszt: regułowa ${formatPln(series.ruleCostPln[index])}, cenowa ${formatPln(series.priceCostPln[index])}`)}

        <div className="axis-row">
          <div className="axis-values">
            <div className="axis-title">Koszt od początku doby</div>
            <Value color="rule-strategy" line name="regułowa" value={formatPln(series.ruleCostPln[shown])} />
            <Value color="price-strategy" line name="cenowa" value={formatPln(series.priceCostPln[shown])} />
          </div>
          {plot(COST_HEIGHT, <Shapes count={count} height={COST_HEIGHT}>{cost.shapes}</Shapes>, { scale: cost.scale })}
        </div>

        {capacityKwh > 0 && <div className="axis-row">
          <div className="axis-values">
            <div className="axis-title">Energia w magazynie</div>
            <Value color="rule-strategy" line name="regułowa" value={formatKwh(series.ruleSocKwh[shown])} />
            <Value color="price-strategy" line name="cenowa" value={formatKwh(series.priceSocKwh[shown])} />
          </div>
          {plot(BATTERY_HEIGHT, <Shapes count={count} height={BATTERY_HEIGHT}>{battery.shapes}</Shapes>, { scale: battery.scale })}
        </div>}

        <PriceRow prices={series.pricePlnPerKwh} axis={axis} />
        {axis.eventRow('Zdarzenia: regułowa', ruleEvents)}
        {axis.eventRow('Zdarzenia: cenowa', priceEvents)}
      </div>
    </section>
  )
}

/** Regułowa jest grubsza i pod spodem, więc widać obie linie także tam, gdzie się pokrywają. */
function strategyLines(rule: number[], price: number[], y: (value: number) => number) {
  return <>
    <path className="rule-strategy line" d={linePath(rule, y)} />
    <path className="price-strategy line" d={linePath(price, y)} />
  </>
}
