import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import {
  addDays, addMonths, clampDay, dayAfterKey, formatDate, formatDay, formatMonth, isAvailable, monthOf, monthsIn, monthWeeks,
  NOTABLE_DAYS,
} from '../days'
import type { DayRange } from '../types'
import './DayPicker.css'

const WEEKDAYS = [
  ['pn', 'poniedziałek'], ['wt', 'wtorek'], ['śr', 'środa'], ['cz', 'czwartek'], ['pt', 'piątek'], ['so', 'sobota'], ['nd', 'niedziela'],
]

/**
 * Wybór dnia symulacji: strzałki do sąsiedniego dnia, kalendarz i lista ciekawych dni.
 * Zakres pochodzi z serwera (GET /api/days); dni spoza niego nie da się wybrać.
 */
export function DayPicker({ value, range, onChange }: {
  value: string
  range: DayRange
  onChange: (day: string) => void
}) {
  const [open, setOpen] = useState(false)
  /** Dzień, na którym stoi klawiatura; wyznacza też pokazany miesiąc. */
  const [active, setActive] = useState(value)
  const root = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const grid = useRef<HTMLTableElement>(null)
  /** Czy po zmianie dnia przenieść na niego fokus (klawiatura tak, przyciski miesiąca nie). */
  const focusDay = useRef(false)
  const rangeNote = useId()

  useEffect(() => {
    if (!open || !focusDay.current) return
    focusDay.current = false
    grid.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus()
  }, [open, active])

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  const show = () => {
    focusDay.current = true
    setActive(clampDay(value, range))
    setOpen(true)
  }
  const close = () => {
    setOpen(false)
    toggle.current?.focus()
  }
  const choose = (day: string) => {
    onChange(day)
    close()
  }
  const onGridKey = (event: KeyboardEvent) => {
    const next = dayAfterKey(event.key, active, range)
    if (next === null) return
    event.preventDefault()
    focusDay.current = true
    setActive(next)
  }

  const month = monthOf(active)
  const months = monthsIn(range)
  const showMonth = (next: string) => setActive(clampDay(`${next}-01`, range))

  return (
    <div className="day-picker" ref={root}
      onKeyDown={event => {
        if (open && event.key === 'Escape') close()
      }}
      // Tab poza kalendarz zamyka go, żeby nie zasłaniał pola, do którego przeszła klawiatura.
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}>
      <button type="button" className="day-step" aria-label="Poprzedni dzień" disabled={value <= range.first}
        onClick={() => onChange(clampDay(addDays(value, -1), range))}>‹</button>
      <button type="button" className="day-value" ref={toggle} aria-haspopup="dialog" aria-expanded={open}
        aria-label={`Dzień symulacji: ${formatDay(value)}`} onClick={() => (open ? close() : show())}>
        {formatDay(value)}
      </button>
      <button type="button" className="day-step" aria-label="Następny dzień" disabled={value >= range.last}
        onClick={() => onChange(clampDay(addDays(value, 1), range))}>›</button>

      {open && (
        <div className="day-popover" role="dialog" aria-label="Wybór dnia symulacji" aria-describedby={rangeNote}>
          <div className="notable-days">
            <h4>Ciekawe dni</h4>
            <ul>
              {NOTABLE_DAYS.filter(({ day }) => isAvailable(day, range)).map(({ day, description }) => (
                <li key={day}>
                  <button type="button" aria-current={day === value ? 'date' : undefined} onClick={() => choose(day)}>
                    <b>{formatDate(day)}</b>
                    <span>{description}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p>Te dni działają bez internetu.</p>
          </div>

          <div className="day-month">
            <div className="day-month-heading">
              <button type="button" className="day-step" aria-label="Poprzedni miesiąc" disabled={month === months[0]}
                onClick={() => showMonth(monthOf(addMonths(`${month}-01`, -1)))}>‹</button>
              <select aria-label="Miesiąc" value={month} onChange={event => showMonth(event.target.value)}>
                {months.map(item => <option key={item} value={item}>{formatMonth(item)}</option>)}
              </select>
              <button type="button" className="day-step" aria-label="Następny miesiąc" disabled={month === months.at(-1)}
                onClick={() => showMonth(monthOf(addMonths(`${month}-01`, 1)))}>›</button>
            </div>
            <table ref={grid} onKeyDown={onGridKey}>
              <thead>
                <tr>{WEEKDAYS.map(([short, full]) => <th key={short} scope="col" abbr={full}>{short}</th>)}</tr>
              </thead>
              <tbody>
                {monthWeeks(month).map((week, i) => (
                  <tr key={i}>
                    {week.map((day, j) => (
                      <td key={j}>
                        {day && (
                          <button type="button" disabled={!isAvailable(day, range)} tabIndex={day === active ? 0 : -1}
                            aria-label={formatDay(day)} aria-current={day === value ? 'date' : undefined}
                            onClick={() => choose(day)}>
                            {Number(day.slice(8))}
                          </button>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p id={rangeNote}>Prawdziwa pogoda i ceny są od {formatDate(range.first)} do dziś.</p>
          </div>
        </div>
      )}
    </div>
  )
}
