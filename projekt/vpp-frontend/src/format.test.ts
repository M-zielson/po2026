import { describe, expect, it } from 'vitest'
import { formatKw, formatKwh, formatPercent, formatPln, formatPrice } from './format'

// toLocaleString('pl-PL') oddziela tysiące twardą spacją (U+00A0) – porównujemy po jej zamianie.
const plain = (text: string) => text.replace(/ /g, ' ')

describe('formatowanie liczb po polsku', () => {
  it('energia z jednym miejscem po przecinku', () => {
    expect(formatKwh(148.65)).toBe('148,7 kWh')
  })

  it('odstęp tysięcy dopiero od pięciu cyfr (polska typografia)', () => {
    expect(formatKwh(1460.44)).toBe('1460,4 kWh')
    expect(plain(formatKwh(12345.6))).toBe('12 345,6 kWh')
  })

  it('moc z jednym miejscem po przecinku', () => {
    expect(formatKw(35)).toBe('35,0 kW')
  })

  it('kwota z dwoma miejscami po przecinku', () => {
    expect(formatPln(148.654)).toBe('148,65 zł')
    expect(formatPln(-12.5)).toBe('-12,50 zł')
  })

  it('cena za kilowatogodzinę', () => {
    expect(formatPrice(0.5712)).toBe('0,57 zł/kWh')
    expect(formatPrice(-0.09)).toBe('-0,09 zł/kWh')
  })

  it('ułamek jako procent', () => {
    expect(formatPercent(0.4183)).toBe('41,8%')
    expect(formatPercent(1)).toBe('100,0%')
  })

  it('brak wskaźnika to kreska', () => {
    expect(formatPercent(null)).toBe('—')
  })
})
