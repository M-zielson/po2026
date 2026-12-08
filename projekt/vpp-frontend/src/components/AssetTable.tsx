import { assetLabels } from '../scene/layout'
import type { AssetConfig } from '../types'

/** Dane techniczne wszystkich obiektów, domyślnie zwinięte. Kliknięcie nazwy wybiera obiekt na makiecie. */
export function AssetTable({ assets, onSelect }: { assets: AssetConfig[]; onSelect: (id: string) => void }) {
  const amount = (value: number, unit = '') => (value > 0 ? `${value.toLocaleString('pl-PL')}${unit}` : '–')
  return (
    <details className="fold asset-table">
      <summary>Obiekty osiedla <span className="muted">dane techniczne: {assets.length}</span></summary>
      <div className="table-scroll">
        <table>
          <thead>
            <tr><th>Obiekt</th><th>Rodzaj</th><th>Lokale</th><th>Panele</th><th>Moc</th><th>Pojemność</th><th>Położenie x / z</th></tr>
          </thead>
          <tbody>
            {assets.map(asset => (
              <tr key={asset.id}>
                <td><button type="button" onClick={() => onSelect(asset.id)}>{asset.name}</button></td>
                <td>{assetLabels[asset.type]}</td>
                <td>{amount(asset.dwellings)}</td>
                <td>{amount(asset.pvPeakKw, ' kW')}</td>
                <td>{amount(asset.ratedPowerKw, ' kW')}</td>
                <td>{amount(asset.capacityKwh, ' kWh')}</td>
                <td>{asset.position.x} / {asset.position.z} m</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted note">Na makiecie x rośnie na wschód, a z na południe. Wymiary brył są umowne.</p>
    </details>
  )
}
