import { describe, expect, it } from 'vitest'
import { dayChange, defaultDay, isDefaultDay, sameConditions } from './dayChange'
import { testDay } from './testDays'

const changed = { settings: { strategy: 'PRICE_BASED' } } as const
/** Godziny jak na osi doby: kwadranse od – do (bez końca). */
const between = (i: number, from: number, to: number) => i >= 4 * from && i < 4 * to

describe('doba domyślna', () => {
  it('ma ten sam dzień, pogodę i ceny, a strategię regułową i brak ustawień operatora', () => {
    expect(defaultDay({
      date: '2025-06-21', weather: 'synthetic', prices: 'pse', strategy: 'PRICE_BASED', batteryMode: 'CHARGE_NOW',
      outages: [{ assetId: 'wind-1', from: '10:00', to: '14:00' }], exportLimitKw: 0,
    })).toEqual({
      date: '2025-06-21', weather: 'synthetic', prices: 'pse', strategy: 'RULE_BASED', batteryMode: 'AUTO',
      outages: [], exportLimitKw: null,
    })
  })

  it.each([
    { strategy: 'PRICE_BASED' as const }, { batteryMode: 'CHARGE_NOW' as const }, { exportLimitKw: 0 },
    { outages: [{ assetId: 'wind-1', from: '10:00', to: '14:00' }] },
  ])('każde ustawienie sprawia, że doba nie jest domyślna: %o', settings => {
    expect(isDefaultDay(testDay())).toBe(true)
    expect(isDefaultDay(testDay({ settings }))).toBe(false)
  })

  it('warunki są te same tylko przy tym samym dniu i tych samych cenach', () => {
    expect(sameConditions(testDay(), testDay(changed))).toBe(true)
    expect(sameConditions(testDay(), testDay({ price: () => 0.6 }))).toBe(false)
    expect(sameConditions(testDay(), testDay({ date: '2025-03-30', count: 92 }))).toBe(false)
  })
})

describe('różnica do doby domyślnej', () => {
  it('nie ma jej bez doby domyślnej, dla niej samej i przy innych warunkach', () => {
    expect(dayChange(null, testDay(changed))).toBeNull()
    expect(dayChange(testDay(), testDay())).toBeNull()
    expect(dayChange(testDay({ price: () => 0.6 }), testDay(changed))).toBeNull()
  })

  it('ten sam wynik: bez zmian i bez przyczyny', () => {
    expect(dayChange(testDay(), testDay(changed))).toEqual({
      cost: 'tyle samo co przy ustawieniach domyślnych', importKwh: 'bez zmian', exportKwh: 'bez zmian',
      selfSufficiency: 'bez zmian', reason: null,
    })
  })

  it('samowystarczalność w punktach procentowych, a bez wartości pusto', () => {
    const base = testDay()
    const shown = testDay(changed)
    shown.metrics.selfSufficiency = 0.468
    expect(dayChange(base, shown)?.selfSufficiency).toBe('o 3,2 pp mniej')
    shown.metrics.selfSufficiency = null
    expect(dayChange(base, shown)?.selfSufficiency).toBe('')
  })

  it('mniejszy eksport przy ujemnej cenie: taniej, bo za oddany prąd się dopłaca', () => {
    const price = (i: number) => between(i, 10, 14) ? -0.05 : 0.5
    const base = testDay({ price, grid: i => between(i, 10, 14) ? -60 : 10 })
    const change = dayChange(base, testDay({ ...changed, price, grid: i => between(i, 10, 14) ? -35 : 10 }))
    expect(change).toMatchObject({
      cost: '5,00 zł taniej niż przy ustawieniach domyślnych', importKwh: 'bez zmian', exportKwh: 'o 100,0 kWh mniej',
      reason: 'Taniej, bo gdy cena jest ujemna i za oddany prąd się dopłaca, osiedle oddaje go o 100,0 kWh mniej.',
    })
  })

  it('mniejszy eksport przy dodatniej cenie: drożej, bo osiedle mniej zarabia', () => {
    const change = dayChange(testDay({ grid: () => -10 }), testDay({ ...changed, grid: () => -5 }))
    expect(change).toMatchObject({
      cost: '60,00 zł drożej niż przy ustawieniach domyślnych',
      reason: 'Drożej, bo osiedle oddaje do sieci o 120,0 kWh mniej, więc mniej na tym zarabia.',
    })
  })

  it('ten sam import w innych godzinach', () => {
    const price = (i: number) => between(i, 18, 20) ? 1 : 0.5
    const evening = testDay({ price, grid: i => between(i, 18, 20) ? 50 : 0 })
    const night = testDay({ ...changed, price, grid: i => between(i, 21, 23) ? 50 : 0 })
    expect(dayChange(evening, night)).toMatchObject({
      importKwh: 'bez zmian', reason: 'Taniej, bo osiedle kupuje tyle samo prądu, ale w tańszych godzinach.',
    })
  })

  it('większy import, a w magazynie zostaje energia na następną dobę', () => {
    const change = dayChange(testDay({ grid: () => 10 }), testDay({ ...changed, grid: () => 20, finalSocKwh: 200 }))
    expect(change).toMatchObject({
      cost: '120,00 zł drożej niż przy ustawieniach domyślnych', importKwh: 'o 240,0 kWh więcej',
      reason: 'Drożej, bo osiedle kupuje z sieci o 240,0 kWh więcej. Na koniec doby w magazynie zostaje o 200,0 kWh więcej.',
    })
  })

  it('więcej kupionego prądu za mniej pieniędzy', () => {
    const price = (i: number) => between(i, 0, 6) ? 0.1 : 1
    const base = testDay({ price, grid: i => between(i, 18, 20) ? 50 : 0 })
    const change = dayChange(base, testDay({ ...changed, price, grid: i => between(i, 0, 6) ? 20 : 0 }))
    expect(change?.reason).toBe('Taniej, bo osiedle kupuje z sieci o 20,0 kWh więcej, ale w tańszych godzinach.')
  })

  it('bez zdania, gdy import i eksport zmieniły koszt podobnie', () => {
    const base = testDay({ grid: i => between(i, 10, 14) ? -20 : 10 })
    expect(dayChange(base, testDay({ ...changed, grid: i => between(i, 10, 14) ? 0 : 14 }))?.reason).toBeNull()
  })

  it('bez zdania, gdy ilość prądu nie tłumaczy zmiany kosztu', () => {
    const price = (i: number) => between(i, 18, 20) ? 1 : 0.1
    const base = testDay({ price, grid: i => between(i, 0, 5) ? 20 : 0 })
    const shown = testDay({ ...changed, price, grid: i => between(i, 18, 20) ? 51 : 0 })
    expect(dayChange(base, shown)?.importKwh).toBe('o 2,0 kWh więcej')
    expect(dayChange(base, shown)?.reason).toBeNull()
  })
})
