import { describe, expect, it } from 'vitest'
import { stepLabels, toChartSeries } from './chartData'
import {
  areaPath, costTicks, hourTicks, latestEvents, linePath, nextGesture, placeEvents, powerRange, powerTicks, priceRange, runsWhere, stepAfterKey,
  stepAreaPath, stepAt, stepPath,
} from './dayAxis'
import type { EventRow } from './eventLog'
import { testDay } from './testDays'

const event = (index: number): EventRow =>
  ({ index, label: `${index}`, event: { time: '', type: 'PEAK_IMPORT', description: `zdarzenie ${index}` } })

describe('ciągi kwadransów', () => {
  it('łączy sąsiednie i rozdziela oddalone', () => {
    expect(runsWhere(6, i => i !== 2)).toEqual([{ first: 0, last: 1 }, { first: 3, last: 5 }])
    expect(runsWhere(6, () => false)).toEqual([])
    expect(runsWhere(0, () => true)).toEqual([])
  })
})

describe('skale', () => {
  const series = (gridKw: number) => ({ ...toChartSeries(testDay({ grid: () => gridKw }).result), productionKw: [0], consumptionKw: [30] })

  it('moc w górę do 50 kW, także gdy osiedle nic nie importuje', () => {
    expect(powerRange([series(-152)])).toEqual({ powerKw: 50, importKw: 50, exportKw: 200 })
    expect(powerRange([series(150)])).toEqual({ powerKw: 50, importKw: 150, exportKw: 50 })
  })

  it('zakres obejmuje dobę domyślną, więc mniejszy eksport nie zmienia skali', () => {
    expect(powerRange([series(-40), series(-152)])).toEqual(powerRange([series(-152)]))
  })

  it('cena ma w zakresie zero, a poniżej zera schodzi tylko przy ujemnych cenach', () => {
    expect(priceRange([0.3, 0.75])).toEqual({ min: 0, max: 0.75 })
    expect(priceRange([0.3, 0.76])).toEqual({ min: 0, max: 1 })
    expect(priceRange([-0.09, 0.6])).toEqual({ min: -0.25, max: 0.75 })
    expect(priceRange([-0.3, -0.1])).toEqual({ min: -0.5, max: 0.25 })
  })

  it('podpisy mocy co 100 kW, a w niskim wierszu na jego końcu', () => {
    expect(powerTicks(50)).toEqual([50])
    expect(powerTicks(150)).toEqual([100])
    expect(powerTicks(200)).toEqual([100, 200])
  })
})

describe('kształty', () => {
  const y = (value: number) => 10 - value

  it('linia idzie przez środki kwadransów od początku do końca doby', () => {
    expect(linePath([1, 3], y)).toBe('M0 9L0.5 9L1.5 7L2 7')
    expect(areaPath([1, 3], y)).toBe('M0 9L0.5 9L1.5 7L2 7V10H0Z')
  })

  it('cena jest schodkiem przez cały kwadrans', () => {
    expect(stepPath([1, 3], y)).toBe('M0 9V9H1V7H2')
    expect(stepAreaPath([1, 3], y)).toBe('M0 9V9H1V7H2V10H0Z')
  })

  it('pusta doba nie ma kształtów', () => {
    for (const path of [linePath, areaPath, stepPath, stepAreaPath]) expect(path([], y)).toBe('')
  })
})

describe('czas na osi', () => {
  const positions = (date: string, count: number) =>
    Object.fromEntries(hourTicks(stepLabels(testDay({ date, count }).result), 4).map(tick => [tick.label, tick.position]))

  it('godziny stoją tam, gdzie naprawdę wypadły, także w dni zmiany czasu', () => {
    expect(positions('2025-06-21', 96)).toEqual({ '00:00': 0, '04:00': 16, '08:00': 32, '12:00': 48, '16:00': 64, '20:00': 80, '24:00': 96 })
    expect(positions('2025-03-30', 92)).toMatchObject({ '00:00': 0, '04:00': 12, '24:00': 92 })
    expect(positions('2025-10-26', 100)).toMatchObject({ '00:00': 0, '04:00': 20, '24:00': 100 })
  })

  it('powtórzona godzina ma jeden podpis', () => {
    const labels = stepLabels(testDay({ date: '2025-10-26', count: 100 }).result)
    expect(hourTicks(labels, 2).filter(tick => tick.label.startsWith('02'))).toEqual([{ label: '02:00', position: 8 }])
  })

  it.each([[0, 0], [0.4999, 47], [0.5, 48], [0.9999, 95], [1, 95], [-0.2, 0], [1.7, 95]])(
    'wskaźnik w %d osi → kwadrans %i', (fraction, step) => expect(stepAt(fraction, 96)).toBe(step))

  it('palec: drgnięcie to dotknięcie, w poziomie przesuwa czas, w pionie przewija stronę', () => {
    expect(nextGesture('tap', 5, -6)).toBe('tap')
    expect(nextGesture('tap', -12, 4)).toBe('drag')
    expect(nextGesture('tap', 4, 12)).toBe('scroll')
    // rozpoczęty gest już się nie zmienia
    expect(nextGesture('drag', 20, 90)).toBe('drag')
    expect(nextGesture('scroll', 90, 20)).toBe('scroll')
  })

  it('klawisze: kwadrans, godzina, początek i koniec doby; inne klawisze zostawia stronie', () => {
    const after = (index: number) => ['ArrowRight', 'ArrowLeft', 'PageUp', 'PageDown', 'Home', 'End'].map(key => stepAfterKey(key, index, 92))
    expect(after(48)).toEqual([49, 47, 52, 44, 0, 91])
    expect(after(0)).toEqual([1, 0, 4, 0, 0, 91])
    expect(after(91)).toEqual([91, 90, 91, 87, 0, 91])
    expect(stepAfterKey('Tab', 48, 92)).toBeNull()
  })
})

describe('skala kosztu', () => {
  it('ma okrągłe wartości od zera i obejmuje cały koszt', () => {
    expect(costTicks([0, 120, 432.25])).toEqual([0, 200, 400, 600])
    expect(costTicks([3, 7.9])).toEqual([0, 2, 4, 6, 8])
  })

  it('schodzi poniżej zera, gdy osiedle zarabia', () => {
    expect(costTicks([-130, 40])).toEqual([-150, -100, -50, 0, 50])
    expect(costTicks([-30, -80])).toEqual([-80, -60, -40, -20, 0])
  })

  it('działa też dla samych zer', () => {
    const ticks = costTicks([0, 0])
    expect(ticks[0]).toBe(0)
    expect(ticks.at(-1)).toBeGreaterThan(0)
  })
})

describe('zdarzenia na osi', () => {
  it('bliskie kropki stoją na osobnych piętrach, a dalsze wracają na pierwsze', () => {
    const placed = placeEvents([event(12), event(12), event(14), event(15), event(40)], 3)
    expect(placed.map(({ row, lane }) => [row.index, lane])).toEqual([[12, 0], [12, 1], [14, 2], [15, 0], [40, 0]])
  })

  it('zdarzenie bez kwadransa nie ma kropki', () => {
    expect(placeEvents([event(-1), event(3)], 3)).toHaveLength(1)
  })

  it('opis bierze ostatnie zdarzenia do wybranej chwili', () => {
    const rows = [event(-1), event(12), event(12), event(40)]
    expect(latestEvents(rows, 11)).toEqual([])
    expect(latestEvents(rows, 12)).toHaveLength(2)
    expect(latestEvents(rows, 39)).toHaveLength(2)
    expect(latestEvents(rows, 95).map(row => row.index)).toEqual([40])
  })
})
