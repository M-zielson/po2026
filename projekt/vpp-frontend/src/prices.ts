import type { PriceInfo } from './types'

const ORIGIN_LABEL: Record<PriceInfo['origin'], string> = {
  PSE_RCE: 'rynkowe RCE (PSE)',
  SYNTHETIC: 'syntetyczne',
  CSV: 'z pliku CSV',
}

/** Podpis pod wykresem ceny, np. „Ceny: rynkowe RCE (PSE) – cena hurtowa, bez dystrybucji i podatków”. */
export function priceCaption(info: PriceInfo): string {
  switch (info.origin) {
    case 'PSE_RCE':
      return `Ceny: ${ORIGIN_LABEL.PSE_RCE} – cena hurtowa, bez opłat dystrybucyjnych i podatków`
    case 'CSV':
      return info.note ? `Ceny: ${ORIGIN_LABEL.CSV} (${info.note})` : `Ceny: ${ORIGIN_LABEL.CSV}`
    case 'SYNTHETIC':
      return `Ceny: ${ORIGIN_LABEL.SYNTHETIC}`
  }
}

/**
 * Komunikat, gdy zamówione ceny RCE okazały się niedostępne i doba liczy się na syntetycznych;
 * null, gdy ceny są takie, jak zamówiono. Serwis dopisuje notatkę tylko przy zapasie.
 */
export function priceFallbackNotice(info: PriceInfo): string | null {
  if (info.origin !== 'SYNTHETIC' || !info.note) return null
  return `Ceny RCE z PSE są niedostępne – doba policzona na cenach syntetycznych. Powód: ${info.note}`
}
