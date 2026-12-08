import { settingsCaption } from '../operatorSettings'
import type { CalculationError as Problem } from '../simulationSession'
import type { AssetConfig, SimulationResponse } from '../types'

/** Błąd obliczeń: co się stało, jakiej doby dotyczy wynik, który został na ekranie, i ponowna próba. */
export function CalculationError({ error, shown, strategy, assets, onRetry }: {
  error: Problem | null
  /** Poprzedni wynik, który nadal widać; null = nie ma żadnego. */
  shown: SimulationResponse | null
  /** Np. „strategia cenowa” albo „obie strategie”. */
  strategy: string
  assets: AssetConfig[]
  onRetry: () => void
}) {
  if (!error) return null
  const caption = shown && settingsCaption(shown.result.settings, assets)
  return (
    <div className="calculation-error" role="alert">
      <p className="error">{error.message}</p>
      {shown && <p>
        Widzisz poprzedni wynik: doba {shown.result.timeline.date}, {strategy}{caption && `, ${caption}`}.
      </p>}
      {error.canRetry && <button type="button" onClick={onRetry}>Spróbuj ponownie</button>}
    </div>
  )
}
