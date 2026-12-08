/** Formatowanie liczb po polsku (przecinek dziesiętny, spacja tysięcy). */

export function formatNumber(value: number, fractionDigits: number): string {
  return value.toLocaleString('pl-PL', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })
}

export function formatKwh(value: number): string {
  return `${formatNumber(value, 1)} kWh`
}

export function formatKw(value: number): string {
  return `${formatNumber(value, 1)} kW`
}

/** Cena energii, np. „0,57 zł/kWh”. */
export function formatPrice(value: number): string {
  return `${formatNumber(value, 2)} zł/kWh`
}

export function formatPln(value: number): string {
  return `${formatNumber(value, 2)} zł`
}

/** Ułamek 0–1 jako procent; brak wartości (null) jako „—”. */
export function formatPercent(fraction: number | null): string {
  return fraction === null ? '—' : `${formatNumber(100 * fraction, 1)}%`
}
