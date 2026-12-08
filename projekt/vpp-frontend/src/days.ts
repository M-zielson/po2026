import type { DayRange } from './types'

/**
 * Daty kalendarza jako napisy „RRRR-MM-DD” (miesiące „RRRR-MM”) – takie same jak w API i dobrze się porównują.
 * Liczymy w UTC: w czasie lokalnym dodanie doby w dniu zmiany czasu mogłoby trafić w zły dzień.
 */

/** Dzień z ciekawą pogodą albo cenami. Pogoda i ceny tych dni są w repo, więc działają bez internetu. */
export interface NotableDay {
  day: string
  description: string
}

export const NOTABLE_DAYS: NotableDay[] = [
  { day: '2025-06-21', description: 'słońce, w południe ujemne ceny' },
  { day: '2025-10-18', description: 'silny wiatr' },
  { day: '2026-02-01', description: 'mróz i chmury, mało produkcji' },
  { day: '2025-10-26', description: 'zmiana czasu, doba ma 25 godzin' },
  { day: '2025-03-30', description: 'zmiana czasu, doba ma 23 godziny' },
]

function toDate(day: string): Date {
  return new Date(`${day}T00:00:00Z`)
}

function toDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function format(day: string, options: Intl.DateTimeFormatOptions): string {
  return toDate(day).toLocaleDateString('pl-PL', { ...options, timeZone: 'UTC' })
}

/** Np. „sobota, 21 czerwca 2025”. */
export function formatDay(day: string): string {
  return format(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

/** Np. „21 czerwca 2025”. */
export function formatDate(day: string): string {
  return format(day, { day: 'numeric', month: 'long', year: 'numeric' })
}

/** Np. „czerwiec 2025”. */
export function formatMonth(month: string): string {
  return format(`${month}-01`, { month: 'long', year: 'numeric' })
}

export function monthOf(day: string): string {
  return day.slice(0, 7)
}

export function isAvailable(day: string, range: DayRange): boolean {
  return day >= range.first && day <= range.last
}

/** Najbliższy dzień z zakresu. */
export function clampDay(day: string, range: DayRange): string {
  return day < range.first ? range.first : day > range.last ? range.last : day
}

export function addDays(day: string, count: number): string {
  const date = toDate(day)
  date.setUTCDate(date.getUTCDate() + count)
  return toDay(date)
}

/** Ten sam dzień innego miesiąca, a gdy go tam nie ma – ostatni dzień miesiąca (31 marca − 1 = 28 lutego). */
export function addMonths(day: string, count: number): string {
  const date = toDate(day)
  const dayOfMonth = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + count)
  return addDays(toDay(date), Math.min(dayOfMonth, daysInMonth(date)) - 1)
}

function daysInMonth(date: Date): number {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
}

/** Dzień tygodnia od poniedziałku: 0–6. */
function weekday(day: string): number {
  return (toDate(day).getUTCDay() + 6) % 7
}

/** Miesiące, w których jest choć jeden dzień do wyboru. */
export function monthsIn(range: DayRange): string[] {
  const months: string[] = []
  for (let first = `${monthOf(range.first)}-01`; first <= range.last; first = addMonths(first, 1)) months.push(monthOf(first))
  return months
}

/** Tygodnie miesiąca od poniedziałku; null = pole poza miesiącem. */
export function monthWeeks(month: string): (string | null)[][] {
  const first = `${month}-01`
  const cells: (string | null)[] = Array.from({ length: weekday(first) }, () => null)
  for (let day = first; monthOf(day) === month; day = addDays(day, 1)) cells.push(day)
  while (cells.length % 7 !== 0) cells.push(null)
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7))
}

/**
 * Dzień po naciśnięciu klawisza w siatce kalendarza, zawsze z zakresu; null = klawisz nie zmienia dnia.
 * Strzałki: dzień i tydzień, Home i End: początek i koniec tygodnia, Page Up i Page Down: miesiąc.
 */
export function dayAfterKey(key: string, day: string, range: DayRange): string | null {
  const moves: Record<string, () => string> = {
    ArrowLeft: () => addDays(day, -1),
    ArrowRight: () => addDays(day, 1),
    ArrowUp: () => addDays(day, -7),
    ArrowDown: () => addDays(day, 7),
    Home: () => addDays(day, -weekday(day)),
    End: () => addDays(day, 6 - weekday(day)),
    PageUp: () => addMonths(day, -1),
    PageDown: () => addMonths(day, 1),
  }
  return Object.hasOwn(moves, key) ? clampDay(moves[key](), range) : null
}
