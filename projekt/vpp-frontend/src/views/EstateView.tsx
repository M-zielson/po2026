import { useMemo, useState } from 'react'
import { localTimeLabel } from '../chartData'
import { formatKw, formatKwh } from '../format'
import type { AssetConfig, EstateConfig, SimulationResponse, StepResult } from '../types'
import { EstateScene } from '../scene/EstateScene'
import { cableFlows, dayMaxKw, injection } from '../scene/flows'
import { assetLabels } from '../scene/layout'
import { buildNetwork } from '../scene/network'
import { TimeBar } from '../scene/TimeBar'
import { clampStep } from '../scene/timeline'
import './estate.css'

/** Moc wybranego obiektu w bieżącej chwili – te same liczby co na wykresach panelu. */
function CurrentPower({ asset, step }: { asset: AssetConfig; step: StepResult }) {
  const flow = step.flows.find((f) => f.assetId === asset.id)
  if (!flow) return null
  const net = injection(flow)
  switch (asset.type) {
    case 'BATTERY':
      return <>
        <dt>Teraz</dt><dd>{net < 0 ? 'ładowanie' : net > 0 ? 'rozładowanie' : 'bez pracy'} {formatKw(Math.abs(net))}</dd>
        <dt>Stan naładowania</dt><dd>{formatKwh(step.batterySocKwh)}</dd>
      </>
    case 'GRID':
      return <><dt>Teraz</dt><dd>{net > 0 ? 'import' : net < 0 ? 'eksport' : 'bez wymiany'} {formatKw(Math.abs(net))}</dd></>
    case 'WIND_TURBINE':
      return <>
        <dt>Produkcja teraz</dt><dd>{formatKw(flow.productionKw)}</dd>
        <dt>Wiatr na 80 m</dt><dd>{step.conditions.weather.windSpeed80mMs.toLocaleString('pl-PL', { maximumFractionDigits: 1 })} m/s</dd>
      </>
    default:
      return <>
        <dt>Panele teraz</dt><dd>{formatKw(flow.productionKw)}</dd>
        <dt>Zużycie teraz</dt><dd>{formatKw(flow.consumptionKw)}</dd>
        <dt>Bilans</dt><dd>{net >= 0 ? 'oddaje' : 'pobiera'} {formatKw(Math.abs(net))}</dd>
      </>
  }
}

/** Makieta z przepływem prądu: ta sama doba co w panelu, odtwarzana paskiem czasu. */
export function EstateView({ estate, response, step, onStep }: {
  estate: EstateConfig
  response: SimulationResponse | null
  step: number
  onStep: (step: number) => void
}) {
  const [selectedId, setSelectedId] = useState<string | null>(estate.assets[0]?.id ?? null)
  const selected = estate.assets.find(asset => asset.id === selectedId)

  const network = useMemo(() => buildNetwork(estate.assets), [estate])
  const steps = response?.result.steps ?? []
  const zone = response?.result.timeline.zone ?? estate.location.zone
  const labels = useMemo(() => steps.map((s) => localTimeLabel(s.time, zone)), [steps, zone])
  const maxKw = useMemo(() => dayMaxKw(network, steps), [network, steps])
  const current = steps.length > 0 ? steps[clampStep(step, steps.length)] : null
  const flows = useMemo(() => (current ? cableFlows(network, current) : null), [network, current])

  return (
    <section className="estate">
      <div className="estate-heading">
        <div>
          <h2>Osiedle z perspektywy energii</h2>
          <p className="muted">
            {response
              ? `Doba ${response.result.timeline.date} – odtwórz ją paskiem czasu. Obróć makietę przeciągnięciem, kółkiem przybliżysz.`
              : 'Policz dobę w panelu operatora, a na kablach popłynie prąd. Obróć makietę przeciągnięciem.'}
          </p>
        </div>
        <span className="estate-count">{estate.assets.length} obiektów</span>
      </div>
      <div className="estate-workspace">
        <EstateScene estate={estate} selectedId={selected?.id ?? null} onSelect={setSelectedId}
          flows={flows} maxKw={maxKw} />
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
                {current && <CurrentPower asset={selected} step={current} />}
              </dl>
            </> : <p className="muted">Kliknij obiekt na makiecie lub wybierz go z listy.</p>}
          </div>
          <p className="scene-note">Bryły przedstawiają położenie zasobów. Ich wymiary są umowne.</p>
        </aside>
      </div>
      {steps.length > 0 && <TimeBar steps={steps} labels={labels} step={step} onStep={onStep} />}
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
