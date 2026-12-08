import { assetReading } from '../assetReading'
import { outageAssets, outageStatus } from '../operatorSettings'
import type { AssetConfig, AssetOutage, StepResult } from '../types'

/** Pasek pod makietą: wybrany obiekt, jego moc w wybranym kwadransie i stan. Ten sam wybór daje kliknięcie bryły. */
export function AssetBar({ assets, id, onSelect, step, outages, label }: {
  assets: AssetConfig[]
  id: string | null
  onSelect: (id: string | null) => void
  step: StepResult | undefined
  /** Awarie z wyniku, nie z formularza: pasek opisuje policzoną dobę. */
  outages: AssetOutage[]
  /** Godzina wybranego kwadransa. */
  label: string
}) {
  const asset = assets.find(item => item.id === id)
  const failure = asset && outageStatus(asset, outages, label)
  return (
    <div className="asset-bar">
      <label>
        Obiekt{' '}
        <select value={id ?? ''} onChange={event => onSelect(event.target.value || null)}>
          <option value="">nie wybrano</option>
          {assets.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {!asset && <span className="muted">Kliknij obiekt na makiecie albo wybierz go z listy.</span>}
      {asset && step && assetReading(asset, step).map(({ name, value }) => <span key={name}>{name} <b>{value}</b></span>)}
      {asset && step && outageAssets([asset]).length > 0 && (
        <span className={failure ? 'asset-failure' : 'muted'}>{failure ?? 'sprawny'}</span>
      )}
    </div>
  )
}
