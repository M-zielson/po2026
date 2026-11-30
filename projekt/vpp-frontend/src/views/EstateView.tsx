import type { EstateConfig, StepResult } from '../types'
import { AssetReading } from '../components/AssetReading'
import { EstateScene } from '../scene/EstateScene'
import { assetLabels } from '../scene/layout'
import './estate.css'

/** Makieta i parametry korzystają z tej samej konfiguracji pobranej przez App. */
export function EstateView({ estate, selectedId, onSelect, step }: {
  estate: EstateConfig
  selectedId: string | null
  onSelect: (id: string | null) => void
  step?: StepResult
}) {
  const selected = estate.assets.find(asset => asset.id === selectedId)

  return (
    <section className="estate">
      <div className="estate-heading">
        <div>
          <h2>Osiedle z perspektywy energii</h2>
          <p className="muted">Obróć makietę przeciągnięciem. Kółkiem myszy przybliżysz widok.</p>
        </div>
        <span className="estate-count">{estate.assets.length} obiektów</span>
      </div>
      <div className="estate-workspace">
        <EstateScene estate={estate} selectedId={selectedId} onSelect={onSelect} />
        <aside className="estate-inspector" aria-label="Informacje o obiekcie">
          <AssetReading assets={estate.assets} id={selectedId} onSelect={onSelect} step={step} />
          <div className="asset-details" aria-live="polite">
            {selected ? <>
              <p className="asset-kind">{assetLabels[selected.type]}</p>
              <h3>{selected.name}</h3>
              <p className="asset-id">{selected.id}</p>
              <dl>
                <dt>Pozycja x / z</dt><dd>{selected.position.x} / {selected.position.z} m</dd>
                {selected.pvPeakKw > 0 && <><dt>Panele na dachu</dt><dd>{selected.pvPeakKw} kW</dd></>}
                {selected.dwellings > 0 && <><dt>Liczba lokali</dt><dd>{selected.dwellings}</dd></>}
                {selected.ratedPowerKw > 0 && <><dt>Moc znamionowa</dt><dd>{selected.ratedPowerKw} kW</dd></>}
                {selected.capacityKwh > 0 && <><dt>Pojemność</dt><dd>{selected.capacityKwh} kWh</dd></>}
              </dl>
            </> : <p className="muted">Kliknij obiekt na makiecie lub wybierz go z listy.</p>}
          </div>
          <p className="scene-note">Bryły przedstawiają położenie zasobów. Ich wymiary są umowne.</p>
        </aside>
      </div>
      <details className="estate-directory">
        <summary>Lista obiektów osiedla</summary>
        <div className="estate-table-scroll">
          <table>
            <thead><tr><th>Obiekt</th><th>Rodzaj</th><th>x / z [m]</th></tr></thead>
            <tbody>{estate.assets.map(asset => <tr key={asset.id}>
              <td><button onClick={() => onSelect(asset.id)}>{asset.name}</button></td>
              <td>{assetLabels[asset.type]}</td><td>{asset.position.x} / {asset.position.z}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  )
}
