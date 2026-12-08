import { STRATEGY_LABEL } from '../comparison'
import { settingsCaption } from '../operatorSettings'
import type { SimulationSession } from '../simulationSession'
import type { AssetConfig } from '../types'

/** Błąd obliczeń: co się stało, jakiej doby dotyczy wynik, który został na ekranie, i ponowna próba. */
export function CalculationError({ session, assets }: { session: SimulationSession; assets: AssetConfig[] }) {
  const { error, response, retry } = session
  if (!error) return null
  const shown = response?.result
  const caption = shown && settingsCaption(shown.settings, assets)
  return (
    <div className="calculation-error" role="alert">
      <p className="error">{error.message}</p>
      {shown && <p>
        Widzisz poprzedni wynik: doba {shown.timeline.date}, strategia {STRATEGY_LABEL[shown.settings.strategy]}
        {caption && `, ${caption}`}.
      </p>}
      {error.canRetry && <button type="button" onClick={retry}>Spróbuj ponownie</button>}
    </div>
  )
}
