import type { EChartsCoreOption } from 'echarts/core'
import type { ChartSeries } from './chartData'
import type { ComparisonSeries } from './comparison'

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

/** Wykres 1: moc osiedla – produkcja, zużycie, import i eksport [kW]. */
export function powerChart(series: ChartSeries, colors: ChartColors): EChartsCoreOption {
  return {
    ...base(series, colors, 'kW', 1),
    yAxis: valueAxis('kW', colors),
    series: [
      line('Produkcja', series.productionKw, COLOR.production, { areaStyle: { opacity: 0.15 } }),
      line('Zużycie', series.consumptionKw, COLOR.consumption),
      line('Import z sieci', series.importKw, COLOR.import),
      line('Eksport do sieci', series.exportKw, COLOR.export),
    ],
  }
}

/** Wykres 2: magazyn – stan naładowania [kWh] i moc ładowania / rozładowania [kW] na drugiej osi. */
export function batteryChart(series: ChartSeries, colors: ChartColors): EChartsCoreOption {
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
