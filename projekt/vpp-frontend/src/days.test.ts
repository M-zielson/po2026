import { describe, expect, it } from 'vitest'
import {
  addDays, addMonths, clampDay, dayAfterKey, formatDate, formatDay, formatMonth, isAvailable, monthsIn, monthWeeks,
  NOTABLE_DAYS,
} from './days'

const range = { first: '2024-06-14', last: '2026-12-08' }

describe('zakres dni', () => {
  it('oba końce należą do zakresu', () => {
    expect(['2024-06-13', '2024-06-14', '2026-12-08', '2026-12-09'].map(day => isAvailable(day, range)))
      .toEqual([false, true, true, false])
  })

  it('dzień spoza zakresu wraca na najbliższy koniec', () => {
    expect(clampDay('1942-05-05', range)).toBe('2024-06-14')
    expect(clampDay('2027-01-27', range)).toBe('2026-12-08')
    expect(clampDay('2025-06-21', range)).toBe('2025-06-21')
  })

  it('lista miesięcy zaczyna się i kończy niepełnym miesiącem', () => {
    const months = monthsIn(range)
    expect(months).toHaveLength(31)
    expect([months[0], months.at(-1)]).toEqual(['2024-06', '2026-12'])
    expect(monthsIn({ first: '2024-06-14', last: '2024-06-14' })).toEqual(['2024-06'])
  })
})

describe('dodawanie dni i miesięcy', () => {
  it.each([
    ['2025-03-29', 1, '2025-03-30'], ['2025-03-30', 1, '2025-03-31'], // zmiana czasu na letni
    ['2025-10-26', 1, '2025-10-27'], ['2025-10-27', -1, '2025-10-26'], // zmiana czasu na zimowy
    ['2025-12-31', 1, '2026-01-01'], ['2024-03-01', -1, '2024-02-29'],
  ])('%s i %i dni → %s', (day, count, expected) => expect(addDays(day, count)).toBe(expected))

  it.each([
    ['2025-06-21', 1, '2025-07-21'], ['2025-03-31', -1, '2025-02-28'], ['2024-03-31', -1, '2024-02-29'],
    ['2025-12-31', 2, '2026-02-28'], ['2025-01-15', -1, '2024-12-15'],
  ])('%s i %i mies. → %s', (day, count, expected) => expect(addMonths(day, count)).toBe(expected))
})

describe('siatka miesiąca', () => {
  it('czerwiec 2025 zaczyna się w niedzielę i ma sześć tygodni', () => {
    const weeks = monthWeeks('2025-06')
    expect(weeks).toHaveLength(6)
    expect(weeks[0]).toEqual([null, null, null, null, null, null, '2025-06-01'])
    expect(weeks[5]).toEqual(['2025-06-30', null, null, null, null, null, null])
  })

  it('każdy miesiąc zakresu ma wszystkie dni po kolei i pełne tygodnie', () => {
    for (const month of monthsIn(range)) {
      const weeks = monthWeeks(month)
      expect(weeks.every(week => week.length === 7)).toBe(true)
      const days = weeks.flat().filter(day => day !== null)
      expect(days[0]).toBe(`${month}-01`)
      expect(addDays(days.at(-1)!, 1)).toBe(addMonths(`${month}-01`, 1))
      expect(new Set(days).size).toBe(days.length)
    }
  })
})

describe('klawisze w siatce', () => {
  it.each([
    ['ArrowLeft', '2025-06-20'], ['ArrowRight', '2025-06-22'], ['ArrowUp', '2025-06-14'], ['ArrowDown', '2025-06-28'],
    ['Home', '2025-06-16'], ['End', '2025-06-22'], ['PageUp', '2025-05-21'], ['PageDown', '2025-07-21'],
  ])('%s z soboty 21.06.2025 → %s', (key, expected) => expect(dayAfterKey(key, '2025-06-21', range)).toBe(expected))

  it('klawisz nie wychodzi poza zakres', () => {
    expect(dayAfterKey('ArrowUp', '2024-06-15', range)).toBe('2024-06-14')
    expect(dayAfterKey('PageDown', '2026-12-01', range)).toBe('2026-12-08')
  })

  it('inne klawisze nie zmieniają dnia', () => {
    for (const key of ['Enter', 'Tab', 'a', 'toString']) expect(dayAfterKey(key, '2025-06-21', range)).toBeNull()
  })
})

it('daty po polsku', () => {
  expect(formatDay('2025-06-21')).toBe('sobota, 21 czerwca 2025')
  expect(formatDate('2024-06-14')).toBe('14 czerwca 2024')
  expect(formatMonth('2025-06')).toBe('czerwiec 2025')
})

it('ciekawe dni są w zakresie i mają w repo pogodę i ceny, więc działają bez internetu', () => {
  const saved = Object.keys({
    ...import.meta.glob('../../data/price-cache/*.csv'),
    ...import.meta.glob('../../data/weather-cache/*/*.json'),
  })
  for (const { day } of NOTABLE_DAYS) {
    expect(isAvailable(day, range)).toBe(true)
    expect(saved.filter(path => path.endsWith(`/${day}.csv`))).toHaveLength(1)
    expect(saved.filter(path => path.endsWith(`/${day}.json`))).toHaveLength(1)
  }
})
