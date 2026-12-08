import {
  addOutage, BATTERY_MODE_LABEL, changeOutage, clearSettings, comparisonRequest, END_OF_DAY, exportLimitLabel, LIMIT_STEP_KW,
  limitFromSlider, OUTAGE_STARTS, outageAssets, outageEnds, outageTarget, removeOutage, settingsCaption, unlimitedExportKw,
} from '../operatorSettings'
import type { AssetConfig, SimulationRequest } from '../types'
import { Switch } from './Switch'

/**
 * Sterowanie i zdarzenia: tryb magazynu, limit eksportu i awarie elementów.
 * Ustawienia trafiają do wspólnego zapytania sesji, więc zostają po przełączeniu zakładek.
 */
export function OperatorControls({ assets, request, onChange, batteryMode = true }: {
  assets: AssetConfig[]
  request: SimulationRequest
  onChange: (request: SimulationRequest) => void
  /** false w porównaniu: ręczny tryb magazynu zastąpiłby decyzje obu strategii. */
  batteryMode?: boolean
}) {
  const outages = request.outages ?? []
  const hasBattery = assets.some(asset => asset.type === 'BATTERY')
  const available = outageAssets(assets)
  const unlimited = unlimitedExportKw(assets)
  const visible = batteryMode ? request : comparisonRequest(request)

  return <>
    {batteryMode && <Switch label="Sterowanie magazynem" value={request.batteryMode ?? 'AUTO'} options={BATTERY_MODE_LABEL}
      disabled={!hasBattery} onChange={mode => onChange({ ...request, batteryMode: mode })} />}
    <label className="field export-limit">
      <span>Limit eksportu: <b>{exportLimitLabel(request.exportLimitKw)}</b></span>
      <input type="range" min={0} max={unlimited} step={LIMIT_STEP_KW} disabled={unlimited === 0}
        value={request.exportLimitKw ?? unlimited} aria-valuetext={exportLimitLabel(request.exportLimitKw)}
        onChange={e => onChange({ ...request, exportLimitKw: limitFromSlider(Number(e.target.value), unlimited) })} />
    </label>

    {outages.length > 0 && (
      <ul className="outage-list">
        {outages.map((outage, i) => {
          const change = (part: Partial<typeof outage>) => onChange({ ...request, outages: changeOutage(outages, i, part) })
          return (
            <li key={i}>
              <label className="outage-asset">
                Awaria{' '}
                <select value={outage.assetId} onChange={e => change({ assetId: e.target.value })}>
                  {available.map(asset => <option key={asset.id} value={asset.id}>{outageTarget(asset)}</option>)}
                </select>
              </label>
              <label>
                od{' '}
                <select value={outage.from} onChange={e => change({ from: e.target.value })}>
                  {OUTAGE_STARTS.map(time => <option key={time} value={time}>{time}</option>)}
                </select>
              </label>
              <label>
                do{' '}
                <select value={outage.to} onChange={e => change({ to: e.target.value })}>
                  {outageEnds(outage.from).map(time => (
                    <option key={time} value={time}>{time === END_OF_DAY ? 'końca doby' : time}</option>
                  ))}
                </select>
              </label>
              <button type="button" aria-label={`Usuń awarię ${i + 1}`}
                onClick={() => onChange({ ...request, outages: removeOutage(outages, i) })}>
                Usuń
              </button>
            </li>
          )
        })}
      </ul>
    )}

    <div className="operator-actions">
      <button type="button" disabled={available.length === 0}
        onClick={() => onChange({ ...request, outages: addOutage(outages, assets) })}>
        Dodaj awarię
      </button>
      <button type="button" disabled={settingsCaption(visible, assets) === null}
        onClick={() => onChange({ ...clearSettings(request), batteryMode: batteryMode ? 'AUTO' : request.batteryMode })}
        title={batteryMode ? 'Magazyn na automat, bez limitu eksportu i awarii' : 'Bez limitu eksportu i awarii'}>
        Wyczyść
      </button>
    </div>
  </>
}
