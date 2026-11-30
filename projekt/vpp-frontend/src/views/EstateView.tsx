import { useState } from 'react'
import type { EstateConfig } from '../types'
import { EstateScene } from '../scene/EstateScene'
import { assetLabels } from '../scene/layout'
import './estate.css'

/** Makieta i parametry korzystają z tej samej konfiguracji pobranej przez App. */
export function EstateView({ estate }: { estate: EstateConfig }) {
  const [selectedId, setSelectedId] = useState<string | null>(estate.assets[0]?.id ?? null)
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
        <EstateScene estate={estate} selectedId={selected?.id ?? null} onSelect={setSelectedId} />
        <aside className="estate-inspector" aria-label="Informacje o obiekcie">
          <label htmlFor="estate-asset">Wybierz obiekt</label>
          <select id="estate-asset" value={selected?.id ?? ''}
            onChange={event => setSelectedId(event.target.value || null)}>
            <option value="">Wszystkie obiekty</option>
            {estate.assets.map(asset => <option key={asset.id} value={asset.id}>{asset.name}</option>)}
          </select>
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
              <td><button onClick={() => setSelectedId(asset.id)}>{asset.name}</button></td>
              <td>{assetLabels[asset.type]}</td><td>{asset.position.x} / {asset.position.z}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  )
}
