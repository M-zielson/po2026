/** Odtwarzanie doby na makiecie: czyste funkcje paska czasu. */

/** Dostępne prędkości odtwarzania: kroków doby na sekundę (1× = cała doba w ok. 1,5 min). */
export const SPEEDS = [1, 4, 16] as const
export type Speed = (typeof SPEEDS)[number]

/** Kolejny krok przy odtwarzaniu – po ostatnim wraca na początek doby. */
export function nextStep(step: number, count: number): number {
  if (count <= 0) return 0
  return (step + 1) % count
}

/** Krok w zakresie doby (np. po zmianie dnia na dzień z 92 krokami). */
export function clampStep(step: number, count: number): number {
  if (count <= 0) return 0
  return Math.min(Math.max(0, Math.round(step)), count - 1)
}

/** Odstęp między krokami przy danej prędkości [ms]. */
export function intervalMs(speed: Speed): number {
  return 1000 / speed
}
