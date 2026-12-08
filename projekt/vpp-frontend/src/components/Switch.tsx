import { useId } from 'react'
import './Switch.css'

/**
 * Wybór jednej z kilku opcji, które widać naraz (zamiast rozwijanej listy).
 * W środku są zwykłe pola radio, więc strzałki na klawiaturze i czytniki ekranu działają same.
 */
export function Switch<T extends string>({ label, value, options, onChange, disabled }: {
  label: string
  value: T
  /** Opcje w kolejności wyświetlania: wartość → nazwa. */
  options: Record<T, string>
  onChange: (value: T) => void
  disabled?: boolean
}) {
  const name = useId()
  return (
    <fieldset className="switch" disabled={disabled}>
      <legend>{label}</legend>
      <div>
        {(Object.keys(options) as T[]).map(option => (
          <label key={option}>
            <input type="radio" name={name} checked={option === value} onChange={() => onChange(option)} />
            <span>{options[option]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
