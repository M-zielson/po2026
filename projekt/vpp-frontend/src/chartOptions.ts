import type { EChartsCoreOption } from 'echarts/core'
import type { ChartSeries } from './chartData'
import type { ComparisonSeries } from './comparison'
import { formatKw } from './format'
import type { OutageBand } from './operatorSettings'

/** Kolory wykresów zależne od jasnego / ciemnego motywu strony. */
export interface ChartColors {
  text: string
  muted: string
  grid: string
}

export const LIGHT: ChartColors = { text: '#1d2330', muted: '#5f6b7a', grid: '#dde2e8' }
export const DARK: ChartColors = { text: '#e6e9ee', muted: '#9aa4b2', grid: '#2c3340' }

/** Stałe kolory serii – te same znaczenia na wszystkich wykresach. */
const COLOR = {
  production: '#e0a100',
  consumption: '#3b82f6',
  import: '#ef4444',
  export: '#22c55e',
  battery: '#8b5cf6',
  soc: '#14b8a6',
  price: '#f97316',
  sun: '#facc15',
  rule: '#3b82f6',
  priceStrategy: '#e0a100',
  outage: '#e11d48',
}

function number(value: number, digits: number): string {
  return value.toLocaleString('pl-PL', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Wspólna część wszystkich wykresów: oś czasu, siatka, legenda, dymek po najechaniu. */
function base(series: { labels: string[] }, colors: ChartColors, unit: string, digits: number) {
  return {
    backgroundColor: 'transparent',
    textStyle: { color: colors.text },
    grid: { left: 56, right: 56, top: 40, bottom: 32 },
    legend: { top: 0, textStyle: { color: colors.text } },
    tooltip: {
      trigger: 'axis',
      valueFormatter: (value: unknown) => (typeof value === 'number' ? `${number(value, digits)} ${unit}` : '—'),
    },
    xAxis: {
      type: 'category',
      data: series.labels,
      boundaryGap: false,
      axisLabel: { color: colors.muted, interval: 7 },
      axisLine: { lineStyle: { color: colors.grid } },
    },
  }
}

function valueAxis(name: string, colors: ChartColors) {
  return {
    type: 'value',
    name,
    nameTextStyle: { color: colors.muted },
    axisLabel: { color: colors.muted, formatter: (value: number) => value.toLocaleString('pl-PL') },
    splitLine: { lineStyle: { color: colors.grid } },
  }
}

function line(name: string, data: number[], color: string, extra: object = {}) {
  return { name, type: 'line', data, showSymbol: false, smooth: false, lineStyle: { width: 2 }, color, ...extra }
}

/** Najwięcej nazw w podpisie pasa; reszta jako „i 3 więcej”, żeby podpis nie zasłonił wykresu. */
const MAX_BAND_NAMES = 2

/** Ile kwadransów osi zajmuje podpis pasa na szerokim i wąskim ekranie. */
export const BAND_LABEL_STEPS = { wide: 8, narrow: 32 }

/**
 * Usuwa nazwy z pasów, których podpis wszedłby na następny pas albo za koniec wykresu.
 * Pas zostaje, a pełna lista awarii z godzinami jest w opisie ustawień nad wynikami.
 */
export function fitBandLabels(bands: OutageBand[], stepCount: number, labelSteps: number): OutageBand[] {
  return bands.map((band, i) => {
    const room = (bands[i + 1]?.first ?? stepCount) - band.first
    return room >= labelSteps ? band : { ...band, names: [] }
  })
}

function bandLabel(names: string[]): string {
  if (names.length === 0) return ''
  const hidden = names.length - MAX_BAND_NAMES
  const shown = hidden > 0 ? [...names.slice(0, MAX_BAND_NAMES), `i ${hidden} więcej`] : names
  return ['Awaria:', ...shown].join('\n')
}

/**
 * Pasy awarii jako osobna seria bez danych i nazwy: nie ma jej w legendzie, więc ukrycie
 * np. produkcji nie chowa pasów. Pas kończy się tam, gdzie zaczyna się pierwszy sprawny kwadrans.
 */
function outageAreas(bands: OutageBand[], labels: string[], colors: ChartColors): object[] {
  if (bands.length === 0) return []
  return [{
    type: 'line',
    data: [],
    silent: true,
    tooltip: { show: false },
    markArea: {
      silent: true,
      // Obrys: awaria tylko w ostatnim kwadransie ma na osi zerową szerokość, zostaje z niej kreska.
      itemStyle: { color: COLOR.outage, opacity: 0.14, borderColor: COLOR.outage, borderWidth: 1 },
      label: { position: 'insideTopLeft', color: colors.text, fontSize: 11 },
      data: bands.map(({ first, last, names }) => [
        { name: bandLabel(names), xAxis: first },
        { xAxis: Math.min(last + 1, labels.length - 1) },
      ]),
    },
  }]
}

/** Przerywana linia limitu przy serii eksportu; limit 0 (zakaz eksportu) też ma linię. */
function exportLimitLine(limitKw: number | null, colors: ChartColors): object {
  if (limitKw === null) return {}
  return {
    markLine: {
      silent: true,
      symbol: 'none',
      lineStyle: { type: 'dashed', width: 1.5, color: COLOR.export },
      label: { formatter: `limit eksportu ${formatKw(limitKw)}`, position: 'insideStartTop', color: colors.text },
      data: [{ yAxis: limitKw }],
    },
  }
}

/**
 * Pionowa linia wybranego kwadransa. Osobna seria ze stałym id: przy odtwarzaniu doby Chart podmienia
 * tylko ją, bez przebudowy wykresu. Bez nazwy, więc nie ma jej w legendzie.
 */
export function currentStepLine(index: number, colors: ChartColors): EChartsCoreOption {
  return {
    series: [{
      id: 'current-step',
      type: 'line',
      data: [],
      silent: true,
      tooltip: { show: false },
      markLine: {
        silent: true,
        symbol: 'none',
        animation: false,
        label: { show: false },
        lineStyle: { type: 'solid', width: 1.5, color: colors.text },
        data: [{ xAxis: index }],
      },
    }],
  }
}

/** Wykres 1: moc osiedla – produkcja, zużycie, import i eksport [kW], pasy awarii i limit eksportu. */
export function powerChart(series: ChartSeries, colors: ChartColors, outages: OutageBand[] = [],
  exportLimitKw: number | null = null): EChartsCoreOption {
  return {
    ...base(series, colors, 'kW', 1),
    yAxis: valueAxis('kW', colors),
    series: [
      line('Produkcja', series.productionKw, COLOR.production, { areaStyle: { opacity: 0.15 } }),
      line('Zużycie', series.consumptionKw, COLOR.consumption),
      line('Import z sieci', series.importKw, COLOR.import),
      line('Eksport do sieci', series.exportKw, COLOR.export, exportLimitLine(exportLimitKw, colors)),
      ...outageAreas(outages, series.labels, colors),
    ],
  }
}

/** Wykres 2: magazyn – stan naładowania [kWh] i moc ładowania / rozładowania [kW] na drugiej osi, pasy awarii magazynu. */
export function batteryChart(series: ChartSeries, colors: ChartColors, outages: OutageBand[] = []): EChartsCoreOption {
  return {
    ...base(series, colors, '', 1),
    yAxis: [valueAxis('kWh', colors), { ...valueAxis('kW', colors), splitLine: { show: false } }],
    tooltip: {
      trigger: 'axis',
      valueFormatter: (value: unknown) => (typeof value === 'number' ? number(value, 1) : '—'),
    },
    series: [
      line('Stan naładowania [kWh]', series.socKwh, COLOR.soc, { areaStyle: { opacity: 0.15 } }),
      line('Moc magazynu [kW] (+ ładowanie)', series.batteryKw, COLOR.battery, { yAxisIndex: 1 }),
      ...outageAreas(outages, series.labels, colors),
    ],
  }
}

/** Wykres 3: warunki – cena energii [zł/kWh] i promieniowanie na panel [W/m²] na drugiej osi. */
export function conditionsChart(series: ChartSeries, colors: ChartColors): EChartsCoreOption {
  return {
    ...base(series, colors, '', 2),
    yAxis: [valueAxis('zł/kWh', colors), { ...valueAxis('W/m²', colors), splitLine: { show: false } }],
    tooltip: {
      trigger: 'axis',
      valueFormatter: (value: unknown) => (typeof value === 'number' ? number(value, 2) : '—'),
    },
    series: [
      line('Cena energii [zł/kWh]', series.pricePlnPerKwh, COLOR.price, { step: 'end' }),
      line('Promieniowanie [W/m²]', series.irradianceWm2, COLOR.sun, { yAxisIndex: 1, areaStyle: { opacity: 0.1 } }),
    ],
  }
}

/** Porównanie 1: koszt doby narastająco dla obu strategii [zł] – widać, kiedy linie się rozchodzą. */
export function comparisonCostChart(series: ComparisonSeries, colors: ChartColors): EChartsCoreOption {
  return {
    ...base(series, colors, 'zł', 2),
    yAxis: valueAxis('zł', colors),
    series: [
      line('Strategia regułowa', series.ruleCostPln, COLOR.rule),
      line('Strategia cenowa', series.priceCostPln, COLOR.priceStrategy),
    ],
  }
}

/** Porównanie 2: stan magazynu obu strategii [kWh] na tle ceny energii [zł/kWh] na drugiej osi. */
export function comparisonBatteryChart(series: ComparisonSeries, colors: ChartColors): EChartsCoreOption {
  return {
    ...base(series, colors, '', 2),
    yAxis: [valueAxis('kWh', colors), { ...valueAxis('zł/kWh', colors), splitLine: { show: false } }],
    tooltip: {
      trigger: 'axis',
      valueFormatter: (value: unknown) => (typeof value === 'number' ? number(value, 2) : '—'),
    },
    series: [
      line('Magazyn – regułowa [kWh]', series.ruleSocKwh, COLOR.rule),
      line('Magazyn – cenowa [kWh]', series.priceSocKwh, COLOR.priceStrategy),
      line('Cena energii [zł/kWh]', series.pricePlnPerKwh, COLOR.price,
        { step: 'end', yAxisIndex: 1, lineStyle: { width: 1, type: 'dashed' } }),
    ],
  }
}
