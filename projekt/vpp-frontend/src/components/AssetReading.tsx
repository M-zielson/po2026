import { formatKw } from '../format'
import type { AssetConfig, StepResult } from '../types'

interface Props {
  assets: AssetConfig[]
  id: string | null
  onSelect: (id: string | null) => void
  step?: StepResult
}

export function AssetReading({ assets, id, onSelect, step }: Props) {
  const flow = step?.flows.find(item => item.assetId === id)
  return <>
    <label htmlFor="estate-asset">Wybierz obiekt</label>{' '}
    <select id="estate-asset" value={id ?? ''} onChange={event => onSelect(event.target.value || null)}>
      <option value="">Wszystkie obiekty</option>
      {assets.map(asset => <option key={asset.id} value={asset.id}>{asset.name}</option>)}
    </select>
    {flow && <p>Produkcja {formatKw(flow.productionKw)} · Pobór {formatKw(flow.consumptionKw)}</p>}
  </>
}
