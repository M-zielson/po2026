import { runsWhere, type Run } from './dayAxis'
import { formatKw } from './format'
import type { AssetConfig, AssetOutage, AssetType, BatteryMode, SimulationRequest } from './types'

/**
 * Ustawienia operatora w formularzu panelu: tryb magazynu, awarie i limit eksportu.
 * Czyste funkcje na zapytaniu – formularz nie ma osobnego stanu. Zasady zależne od osiedla
 * (np. nakładanie się awarii) sprawdza serwer (SettingsValidator), tu ich nie powtarzamy.
 */

type Settings = Pick<SimulationRequest, 'batteryMode' | 'outages' | 'exportLimitKw'>

export const BATTERY_MODE_LABEL: Record<BatteryMode, string> = {
  AUTO: 'automat',
  CHARGE_NOW: 'ładuj teraz',
  HOLD_FOR_EVENING: 'trzymaj do 17:00',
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
 * Dodaje awarię 10:00–14:00 pierwszego elementu bez awarii, żeby nowy wiersz nie nachodził od razu na poprzedni.
 * Zaczynamy od paneli w południe: wiatrak w bezwietrzny dzień i tak stoi, więc jego awarii nie byłoby widać.
 */
export function addOutage(outages: AssetOutage[], assets: AssetConfig[]): AssetOutage[] {
  const available = outageAssets(assets)
  const asset = available.find(a => !outages.some(outage => outage.assetId === a.id)) ?? available[0]
  return asset ? [...outages, { assetId: asset.id, from: '10:00', to: '14:00' }] : outages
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

/** Krok suwaka limitu eksportu [kW]. */
export const LIMIT_STEP_KW = 10

/**
 * Prawy koniec suwaka limitu, czyli „bez limitu”: łączna moc paneli i wiatraka w górę do pełnego kroku.
 * Wyższy limit niczego by nie ograniczał. 0 = osiedle nie ma źródeł prądu.
 */
export function unlimitedExportKw(assets: AssetConfig[]): number {
  const sources = assets.reduce((sum, asset) =>
    sum + (asset.pvPeakKw || 0) + (asset.type === 'WIND_TURBINE' ? asset.ratedPowerKw : 0), 0)
  return Math.ceil(sources / LIMIT_STEP_KW) * LIMIT_STEP_KW
}

/** Limit z położenia suwaka: 0 = zakaz eksportu, prawy koniec = bez limitu (null). */
export function limitFromSlider(value: number, unlimitedKw: number): number | null {
  return value >= unlimitedKw ? null : value
}

/** Podpis suwaka: „bez limitu”, „zakaz eksportu”, „50 kW”. */
export function exportLimitLabel(limitKw: number | null | undefined): string {
  if (limitKw == null) return 'bez limitu'
  return limitKw === 0 ? 'zakaz eksportu' : `${limitKw.toLocaleString('pl-PL')} kW`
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

/** Nazwa zepsutego elementu; nieznany element pod swoim id. */
function targetName(assetId: string, assets: AssetConfig[]): string {
  const asset = assets.find(a => a.id === assetId)
  return asset ? outageTarget(asset) : assetId
}

/** Np. „14:00–18:00”; serwer odsyła godziny z sekundami (14:00:00), a koniec doby to 24:00. */
function outageHours({ from, to }: AssetOutage): string {
  const end = to.slice(0, 5)
  return `${from.slice(0, 5)}–${end === END_OF_DAY ? '24:00' : end}`
}

/**
 * Czy awaria trwa w kwadransie o danej etykiecie („HH:mm”, powtórzona godzina „02:15 (2)”).
 * Zasada jak w AssetOutage.isActiveAt: początek się wlicza, koniec nie, koniec 00:00 = koniec doby.
 */
function isActive({ from, to }: AssetOutage, label: string): boolean {
  const time = label.slice(0, 5)
  const end = to.slice(0, 5)
  return time >= from.slice(0, 5) && (end === END_OF_DAY || time < end)
}

/** Id elementów zepsutych w kwadransie o danej etykiecie. */
export function failedAssets(outages: AssetOutage[], label: string): Set<string> {
  return new Set(outages.filter(outage => isActive(outage, label)).map(outage => outage.assetId))
}

/** Stan elementu do inspektora, np. „awaria paneli 10:00–14:00”; null = element działa. */
export function outageStatus(asset: AssetConfig, outages: AssetOutage[], label: string): string | null {
  const outage = outages.find(o => o.assetId === asset.id && isActive(o, label))
  return outage ? `${BUILDINGS.includes(asset.type) ? 'awaria paneli' : 'awaria'} ${outageHours(outage)}` : null
}

/** Awarie jednego elementu na osi doby. */
export interface OutageLane {
  assetId: string
  name: string
  /** Kwadranse, w których element nie działa. */
  runs: Run[]
}

/**
 * Wiersze awarii na osi: po jednym na zepsuty element, w kolejności z ustawień. W dni zmiany czasu liczą się
 * kwadranse, które naprawdę były: pominięta godzina nie ma paska (ani wiersza), powtórzona ma go dwa razy.
 */
export function outageLanes(outages: AssetOutage[], labels: string[], assets: AssetConfig[]): OutageLane[] {
  return [...new Set(outages.map(outage => outage.assetId))]
    .map(assetId => {
      const own = outages.filter(outage => outage.assetId === assetId)
      return {
        assetId,
        name: targetName(assetId, assets),
        runs: runsWhere(labels.length, i => own.some(outage => isActive(outage, labels[i]))),
      }
    })
    .filter(lane => lane.runs.length > 0)
}

/** Godziny paska awarii, np. „10:00–14:00”. */
export function runHours({ first, last }: Run, labels: string[]): string {
  return `${labels[first]}–${labels[last + 1] ?? '24:00'}`
}

/**
 * Opis ustawień innych niż domyślne, np. „magazyn: ładuj teraz · awaria: Wiatrak 14:00–18:00 · limit eksportu 50,0 kW”;
 * null = same ustawienia domyślne.
 */
export function settingsCaption({ batteryMode, outages, exportLimitKw }: Settings, assets: AssetConfig[]): string | null {
  const parts: string[] = []
  if (batteryMode && batteryMode !== 'AUTO') parts.push(`magazyn: ${BATTERY_MODE_LABEL[batteryMode]}`)
  if (outages?.length) {
    parts.push(`${outages.length === 1 ? 'awaria' : 'awarie'}: ${outages.map(o => `${targetName(o.assetId, assets)} ${outageHours(o)}`).join(', ')}`)
  }
  if (exportLimitKw != null) parts.push(exportLimitKw === 0 ? 'bez eksportu do sieci' : `limit eksportu ${formatKw(exportLimitKw)}`)
  return parts.length ? parts.join(' · ') : null
}
