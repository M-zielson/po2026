import { useMemo } from 'react'
import { AssetReading } from '../components/AssetReading'
import { formatKw, formatKwh } from '../format'
import { failedAssets, outageAssets, outageStatus } from '../operatorSettings'
import { consumptionPeaks } from '../scene/assetLook'
import { EstateScene } from '../scene/EstateScene'
import { cableFlows, dayMaxKw, injection } from '../scene/flows'
import { assetLabels } from '../scene/layout'
import { buildNetwork } from '../scene/network'
import type { SimulationSession } from '../simulationSession'
import type { AssetConfig, EstateConfig, StepResult } from '../types'
import './estate.css'

/**
 * Moc wybranego obiektu w wybranym kwadransie – uzupełnia produkcję i pobór z AssetReading
 * o to, co zależy od rodzaju obiektu (kierunek pracy magazynu i sieci, wiatr, bilans budynku).
 */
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
      return <><dt>Wiatr na 80 m</dt>
        <dd>{step.conditions.weather.windSpeed80mMs.toLocaleString('pl-PL', { maximumFractionDigits: 1 })} m/s</dd></>
    default:
      return <><dt>Bilans teraz</dt><dd>{net >= 0 ? 'oddaje' : 'pobiera'} {formatKw(Math.abs(net))}</dd></>
  }
}

/**
 * Makieta z przepływem prądu. Wynik, kwadrans i wybrany obiekt należą do wspólnej sesji
 * (simulationSession.ts), więc panel i makieta pokazują tę samą chwilę doby.
 */
export function EstateView({ estate, selectedId, onSelect, session, labels }: {
  estate: EstateConfig
  selectedId: string | null
  onSelect: (id: string | null) => void
  session: SimulationSession
  /** Etykiety kwadransów z wykresów panelu (czas lokalny, także dni zmiany czasu). */
  labels: string[]
}) {
  const { response, index, loading, error } = session
  const selected = estate.assets.find(asset => asset.id === selectedId)

  const network = useMemo(() => buildNetwork(estate.assets), [estate])
  const steps = useMemo(() => response?.result.steps ?? [], [response])
  const maxKw = useMemo(() => dayMaxKw(network, steps), [network, steps])
  const step = steps[index]
  const peaks = useMemo(() => consumptionPeaks(steps), [steps])
  // Awarie z wyniku, nie z formularza – makieta pokazuje policzoną dobę.
  const outages = response?.result.settings.outages
  const label = labels[index] ?? ''
  const moment = useMemo(() => (step
    ? { step, flows: cableFlows(network, step), maxKw, peaks, failed: failedAssets(outages ?? [], label) } : null),
    [network, step, maxKw, peaks, outages, label])
  const status = selected && outageStatus(selected, outages ?? [], label)
  const canFail = selected !== undefined && outageAssets([selected]).length > 0

  return (
    <section className="estate">
      <div className="estate-heading">
        <div>
          <h2>Osiedle z perspektywy energii</h2>
          <p className="muted">
            {response
              ? `Doba ${response.result.timeline.date} – odtwórz ją paskiem czasu. Obróć makietę przeciągnięciem, kółkiem przybliżysz.`
              : 'Policz dobę, a na kablach popłynie prąd. Obróć makietę przeciągnięciem, kółkiem przybliżysz.'}
          </p>
          {error && <p className="error">Nie udało się policzyć doby: {error}</p>}
        </div>
        {response ? <span className="estate-count">{estate.assets.length} obiektów</span> : (
          <button className="primary" disabled={loading} onClick={() => void session.run(session.request)}>
            {loading ? 'Liczę dobę…' : `Policz dobę ${session.request.date}`}
          </button>
        )}
      </div>
      <div className="estate-workspace">
        <EstateScene estate={estate} selectedId={selectedId} onSelect={onSelect} moment={moment} />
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
                {/* Wiersz jest przez całą dobę: gdyby pojawiał się tylko w czasie awarii, makieta zmieniałaby wysokość. */}
                {step && canFail && <><dt>Stan</dt><dd className={status ? 'asset-failure' : undefined}>{status ?? 'sprawny'}</dd></>}
                {step && <CurrentPower asset={selected} step={step} />}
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
