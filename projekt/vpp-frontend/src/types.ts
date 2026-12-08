/**
 * Typy JSON z API – odpowiedniki rekordów Javy z kontraktu vpp-domain i modułu vpp-app.
 * Przy zmianie kontraktu (PR z etykietą „kontrakt”) trzeba je zaktualizować.
 * Konwencje jak w Javie: moc w kW, energia w kWh, czas jako ISO-8601 UTC, krok jako np. "PT15M".
 */

export type AssetType =
  | 'APARTMENT_BLOCK'
  | 'HOUSE'
  | 'SCHOOL'
  | 'WIND_TURBINE'
  | 'BATTERY'
  | 'GRID'

export interface Location {
  latitude: number
  longitude: number
  zone: string
}

/** Położenie na makiecie 3D [m]: x na wschód, z na południe. */
export interface Position {
  x: number
  z: number
}

export interface AssetConfig {
  id: string
  type: AssetType
  name: string
  pvPeakKw: number
  ratedPowerKw: number
  capacityKwh: number
  dwellings: number
  position: Position
}

/** GET /api/days – dni do wyboru w kalendarzu („RRRR-MM-DD”), razem z oboma końcami. */
export interface DayRange {
  first: string
  last: string
}

/** GET /api/estate */
export interface EstateConfig {
  name: string
  location: Location
  assets: AssetConfig[]
}

export interface Weather {
  time: string
  tiltedIrradianceWm2: number
  windSpeed80mMs: number
  temperatureC: number
  cloudCoverPct: number
}

export interface Conditions {
  time: string
  weather: Weather
  pricePlnPerKwh: number
}

/** Moc elementu w kroku: obie wartości ≥ 0, z punktu widzenia sieci osiedla. */
export interface AssetFlow {
  assetId: string
  type: AssetType
  productionKw: number
  consumptionKw: number
}

/** Znaki: batteryKw + ładowanie / − rozładowanie; gridKw + import / − eksport. */
export interface StepResult {
  time: string
  step: string
  conditions: Conditions
  flows: AssetFlow[]
  productionKw: number
  consumptionKw: number
  batteryKw: number
  gridKw: number
  batterySocKwh: number
}

export interface Timeline {
  date: string
  step: string
  zone: string
}

export type StrategyType = 'RULE_BASED' | 'PRICE_BASED'
export type BatteryMode = 'AUTO' | 'CHARGE_NOW' | 'HOLD_FOR_EVENING'
export type WeatherSource = 'openmeteo' | 'synthetic'
/** Zamówione źródło cen: RCE z PSE (domyślnie) albo syntetyczne. */
export type PriceSource = 'pse' | 'synthetic'

export interface AssetOutage {
  assetId: string
  from: string
  to: string
}

export interface OperatorSettings {
  strategy: StrategyType
  batteryMode: BatteryMode
  outages: AssetOutage[]
  exportLimitKw: number | null
  seed: number
}

export interface SimulationResult {
  timeline: Timeline
  settings: OperatorSettings
  steps: StepResult[]
}

/** Metryki doby; wskaźniki jako ułamek 0–1 albo null, gdy nie da się ich policzyć. */
export interface DayMetrics {
  productionKwh: number
  consumptionKwh: number
  importKwh: number
  exportKwh: number
  batteryChargeKwh: number
  batteryDischargeKwh: number
  selfSufficiency: number | null
  selfConsumption: number | null
  importCostPln: number
  exportRevenuePln: number
  netCostPln: number
  peakImportKw: number
  peakExportKw: number
}

/** Jeden problem z zapytaniem (RequestProblem w vpp-app); field to ścieżka pola, np. "outages[0].assetId". */
export interface ApiProblem {
  field: string
  message: string
}

/** Treść odpowiedzi z błędem; problems tylko przy 400 ze złym zapytaniem. */
export interface ApiErrorBody {
  error: string
  problems?: ApiProblem[]
}

/** Treść POST /api/simulate – wymagana tylko data. */
export interface SimulationRequest {
  date: string
  weather?: WeatherSource
  seed?: number
  strategy?: StrategyType
  batteryMode?: BatteryMode
  outages?: AssetOutage[]
  exportLimitKw?: number | null
  prices?: PriceSource
}

/** Rzeczywiste źródło cen doby (PriceInfo w vpp-app); może się różnić od zamówionego. */
export type PriceOrigin = 'PSE_RCE' | 'SYNTHETIC' | 'CSV'

export interface PriceInfo {
  origin: PriceOrigin
  /** Powód cen zapasowych (np. brak notowań RCE) albo nazwa pliku cen; null = brak uwag. */
  note: string | null
}

/** Rodzaje zdarzeń w dzienniku doby (EventType w vpp-data). */
export type EventType =
  | 'BATTERY_FULL'
  | 'BATTERY_EMPTY'
  | 'EXPORT_LIMIT'
  | 'GRID_IMPORT_START'
  | 'GRID_EXPORT_START'
  | 'PEAK_IMPORT'

/** Zdarzenie z dziennika doby; time to początek kwadransu (ten sam co StepResult.time). */
export interface SimulationEvent {
  time: string
  type: EventType
  /** Opis po polsku, bez godziny. */
  description: string
}

/**
 * Porównanie strategii (StrategyComparison w vpp-data); różnice to cenowa − regułowa.
 * Koszt z korektą = koszt dnia − energia w magazynie na koniec doby × średnia cena doby.
 */
export interface StrategyComparison {
  averagePricePlnPerKwh: number
  ruleFinalSocKwh: number
  priceFinalSocKwh: number
  ruleAdjustedCostPln: number
  priceAdjustedCostPln: number
  netCostDifferencePln: number
  adjustedCostDifferencePln: number
  importDifferenceKwh: number
  exportDifferenceKwh: number
  selfSufficiencyDifference: number | null
  peakImportDifferenceKw: number
  finalSocDifferenceKwh: number
  /** Tańsza po korekcie o magazyn; null = remis. */
  cheaper: StrategyType | null
}

/** Odpowiedź POST /api/compare – ta sama doba policzona obiema strategiami. */
export interface ComparisonResponse {
  ruleBased: SimulationResponse
  priceBased: SimulationResponse
  comparison: StrategyComparison
}

/** Odpowiedź POST /api/simulate */
export interface SimulationResponse {
  result: SimulationResult
  metrics: DayMetrics
  /** Dziennik zdarzeń doby w kolejności czasu. */
  events: SimulationEvent[]
  /** Skąd naprawdę pochodzą ceny tej doby. */
  priceSource: PriceInfo
}
