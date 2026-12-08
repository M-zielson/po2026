import { useState } from 'react'
import {
  addOutage, BATTERY_MODE_LABEL, changeOutage, clearSettings, END_OF_DAY, exportLimitLabel, LIMIT_STEP_KW,
  limitFromSlider, OUTAGE_STARTS, outageAssets, outageEnds, outageTarget, removeOutage, settingsCaption, unlimitedExportKw,
} from '../operatorSettings'
import type { AssetConfig, SimulationRequest } from '../types'
import { Switch } from './Switch'

/**
 * Sekcja „Sterowanie i zdarzenia” formularza panelu: tryb magazynu, limit eksportu i awarie elementów.
 * Ustawienia trafiają do wspólnego zapytania sesji, więc zostają po przełączeniu zakładek.
 */
export function OperatorControls({ assets, request, onChange }: {
  assets: AssetConfig[]
  request: SimulationRequest
  onChange: (request: SimulationRequest) => void
}) {
  const outages = request.outages ?? []
  const caption = settingsCaption(request, assets)
  // Po powrocie do panelu sekcja jest otwarta, jeśli coś w niej ustawiono; potem otwiera ją i zamyka operator.
  const [openAtStart] = useState(caption !== null)
  const hasBattery = assets.some(asset => asset.type === 'BATTERY')
  const available = outageAssets(assets)
  const unlimited = unlimitedExportKw(assets)

  return (
    <details className="operator-controls" open={openAtStart}>
      <summary>
        Sterowanie i zdarzenia <span className="muted">{caption ?? 'automat, bez awarii i limitu eksportu'}</span>
      </summary>

      <div className="controls">
        <Switch label="Sterowanie magazynem" value={request.batteryMode ?? 'AUTO'} options={BATTERY_MODE_LABEL}
          disabled={!hasBattery} onChange={batteryMode => onChange({ ...request, batteryMode })} />
        <label className="field export-limit">
          <span>Limit eksportu: <b>{exportLimitLabel(request.exportLimitKw)}</b></span>
          <input type="range" min={0} max={unlimited} step={LIMIT_STEP_KW} disabled={unlimited === 0}
            value={request.exportLimitKw ?? unlimited} aria-valuetext={exportLimitLabel(request.exportLimitKw)}
            onChange={e => onChange({ ...request, exportLimitKw: limitFromSlider(Number(e.target.value), unlimited) })} />
        </label>
        <button type="button" disabled={available.length === 0}
          onClick={() => onChange({ ...request, outages: addOutage(outages, assets) })}>
          Dodaj awarię
        </button>
        <button type="button" disabled={caption === null} onClick={() => onChange(clearSettings(request))}>
          Wyczyść
        </button>
      </div>

      {outages.length > 0 && (
        <ul className="outage-list">
          {outages.map((outage, i) => {
            const change = (part: Partial<typeof outage>) => onChange({ ...request, outages: changeOutage(outages, i, part) })
            return (
              <li key={i} className="controls">
                <label>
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
    </details>
  )
}
