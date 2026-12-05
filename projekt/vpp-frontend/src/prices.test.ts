import { describe, expect, it } from 'vitest'
import { priceCaption, priceFallbackNotice } from './prices'

describe('źródło cen', () => {
  it('ceny RCE mają podpis z zastrzeżeniem o cenie hurtowej i nie mają komunikatu', () => {
    const info = { origin: 'PSE_RCE', note: null } as const
    expect(priceCaption(info)).toBe('Ceny: rynkowe RCE (PSE) – cena hurtowa, bez opłat dystrybucyjnych i podatków')
    expect(priceFallbackNotice(info)).toBeNull()
  })

  it('zapas syntetyczny pokazuje powód', () => {
    const info = { origin: 'SYNTHETIC', note: 'Brak notowań RCE dla 2099-01-01' } as const
    expect(priceCaption(info)).toBe('Ceny: syntetyczne')
    expect(priceFallbackNotice(info)).toBe(
      'Ceny RCE z PSE są niedostępne – doba policzona na cenach syntetycznych. Powód: Brak notowań RCE dla 2099-01-01')
  })

  it('zamówione ceny syntetyczne to nie zapas', () => {
    expect(priceFallbackNotice({ origin: 'SYNTHETIC', note: null })).toBeNull()
  })

  it('ceny z pliku z nazwą pliku', () => {
    expect(priceCaption({ origin: 'CSV', note: 'ceny.csv' })).toBe('Ceny: z pliku CSV (ceny.csv)')
    expect(priceFallbackNotice({ origin: 'CSV', note: 'ceny.csv' })).toBeNull()
  })
})
