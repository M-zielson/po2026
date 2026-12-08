import { formatKw } from './format'
import type { AssetConfig, AssetOutage, AssetType, BatteryMode, SimulationRequest } from './types'

/**
 * Ustawienia operatora w formularzu panelu: tryb magazynu, awarie i limit eksportu.
 * Czyste funkcje na zapytaniu – formularz nie ma osobnego stanu. Zasady zależne od osiedla
 * (np. nakładanie się awarii) sprawdza serwer (SettingsValidator), tu ich nie powtarzamy.
 */

type Settings = Pick<SimulationRequest, 'batteryMode' | 'outages' | 'exportLimitKw'>

export const BATTERY_MODE_LABEL: Record<BatteryMode, string> = {
  AUTO: 'automat (decyduje strategia)',
  CHARGE_NOW: 'ładuj teraz',
  HOLD_FOR_EVENING: 'trzymaj na wieczór (do 17:00)',
}

const STEP_MINUTES = 15
const DAY_MINUTES = 24 * 60
/** W kontrakcie (AssetOutage) koniec 00:00 oznacza koniec doby. */
export const END_OF_DAY = '00:00'

function toTime(minutes: number): string {
  const inDay = minutes % DAY_MINUTES
  return `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`
}

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function endMinutes(to: string): number {
  return toMinutes(to) || DAY_MINUTES
}

/** Początki awarii do wyboru: wszystkie kwadranse doby, 00:00–23:45. */
export const OUTAGE_STARTS: string[] = Array.from({ length: DAY_MINUTES / STEP_MINUTES }, (_, i) => toTime(i * STEP_MINUTES))

/** Końce do wyboru: kwadranse po początku; ostatni to koniec doby (00:00). */
export function outageEnds(from: string): string[] {
  const ends: string[] = []
  for (let end = toMinutes(from) + STEP_MINUTES; end <= DAY_MINUTES; end += STEP_MINUTES) ends.push(toTime(end))
  return ends
}

const BUILDINGS: AssetType[] = ['APARTMENT_BLOCK', 'HOUSE', 'SCHOOL']

/**
 * Elementy, które mogą ulec awarii: wiatrak, magazyn i budynki z panelami. Bez przyłącza (bez sieci osiedle
 * nie zbilansuje doby) i bez budynków bez paneli – awaria budynku wyłącza tylko panele, nie zużycie.
 */
export function outageAssets(assets: AssetConfig[]): AssetConfig[] {
  return assets.filter(asset => asset.type !== 'GRID' && (!BUILDINGS.includes(asset.type) || asset.pvPeakKw > 0))
}

/** Co się psuje: „Wiatrak”, a w budynku same panele – „Blok 1 (panele)”. */
export function outageTarget(asset: AssetConfig): string {
  return BUILDINGS.includes(asset.type) ? `${asset.name} (panele)` : asset.name
}

/**
 * Dodaje awarię 14:00–18:00: najpierw wiatraka, potem kolejnych elementów bez awarii,
 * żeby nowy wiersz nie nachodził od razu na poprzedni.
 */
export function addOutage(outages: AssetOutage[], assets: AssetConfig[]): AssetOutage[] {
  const available = outageAssets(assets)
  const free = available.filter(asset => !outages.some(outage => outage.assetId === asset.id))
  const asset = free.find(a => a.type === 'WIND_TURBINE') ?? free[0] ?? available[0]
  return asset ? [...outages, { assetId: asset.id, from: '14:00', to: '18:00' }] : outages
}

/** Zmienia jedną awarię; gdy nowy początek wypada po końcu, koniec przesuwa się na godzinę po początku. */
export function changeOutage(outages: AssetOutage[], index: number, change: Partial<AssetOutage>): AssetOutage[] {
  return outages.map((outage, i) => {
    if (i !== index) return outage
    const next = { ...outage, ...change }
    const start = toMinutes(next.from)
    return start < endMinutes(next.to) ? next : { ...next, to: toTime(Math.min(start + 60, DAY_MINUTES)) }
  })
}

export function removeOutage(outages: AssetOutage[], index: number): AssetOutage[] {
  return outages.filter((_, i) => i !== index)
}

/** Limit eksportu z pola liczbowego: puste = bez limitu (null), 0 = zakaz eksportu. */
export function parseExportLimit(text: string): number | null {
  const value = Number(text)
  return text.trim() === '' || !Number.isFinite(value) ? null : value
}

export function clearSettings(request: SimulationRequest): SimulationRequest {
  return { ...request, batteryMode: 'AUTO', outages: [], exportLimitKw: null }
}

/**
 * Zapytanie porównania strategii na podstawie formularza panelu: dzień, pogoda, ceny, awarie i limit eksportu.
 * Ręczny tryb magazynu pomijamy – zastępuje decyzje strategii, więc zacierałby różnicę między nimi.
 */
export function comparisonRequest({ date, weather, prices, outages, exportLimitKw }: SimulationRequest): SimulationRequest {
  return { date, weather, prices, outages, exportLimitKw }
}

/** Np. „Wiatrak 14:00–18:00”; serwer odsyła godziny z sekundami (14:00:00), a koniec doby to 24:00. */
function outageLabel({ assetId, from, to }: AssetOutage, assets: AssetConfig[]): string {
  const asset = assets.find(a => a.id === assetId)
  const name = asset ? outageTarget(asset) : assetId
  const end = to.slice(0, 5)
  return `${name} ${from.slice(0, 5)}–${end === END_OF_DAY ? '24:00' : end}`
}

/**
 * Opis ustawień innych niż domyślne, np. „magazyn: ładuj teraz · awaria: Wiatrak 14:00–18:00 · limit eksportu 50,0 kW”;
 * null = same ustawienia domyślne.
 */
export function settingsCaption({ batteryMode, outages, exportLimitKw }: Settings, assets: AssetConfig[]): string | null {
  const parts: string[] = []
  if (batteryMode && batteryMode !== 'AUTO') parts.push(`magazyn: ${BATTERY_MODE_LABEL[batteryMode]}`)
  if (outages?.length) {
    parts.push(`${outages.length === 1 ? 'awaria' : 'awarie'}: ${outages.map(o => outageLabel(o, assets)).join(', ')}`)
  }
  if (exportLimitKw != null) parts.push(exportLimitKw === 0 ? 'bez eksportu do sieci' : `limit eksportu ${formatKw(exportLimitKw)}`)
  return parts.length ? parts.join(' · ') : null
}
