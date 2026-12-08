import type { EChartsCoreOption } from 'echarts/core'
import type { ComparisonSeries } from './comparison'
import type { Theme } from './palette'

/** Wykres to płótno, więc czcionkę trzeba podać osobno (ta sama co w styles.css). */
const FONT = 'Barlow, system-ui, sans-serif'

function number(value: number, digits: number): string {
  return value.toLocaleString('pl-PL', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Wspólna część wszystkich wykresów: oś czasu, siatka, legenda, dymek po najechaniu. */
function base(series: { labels: string[] }, colors: Theme, unit: string, digits: number) {
  return {
    backgroundColor: 'transparent',
    textStyle: { color: colors.text, fontFamily: FONT },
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
      axisLine: { lineStyle: { color: colors.border } },
    },
  }
}

function valueAxis(name: string, colors: Theme) {
  return {
    type: 'value',
    name,
    nameTextStyle: { color: colors.muted },
    axisLabel: { color: colors.muted, formatter: (value: number) => value.toLocaleString('pl-PL') },
    splitLine: { lineStyle: { color: colors.border } },
  }
}

function line(name: string, data: number[], color: string, extra: object = {}) {
  return { name, type: 'line', data, showSymbol: false, smooth: false, lineStyle: { width: 2 }, color, ...extra }
}

/** Porównanie 1: koszt doby narastająco dla obu strategii [zł] – widać, kiedy linie się rozchodzą. */
export function comparisonCostChart(series: ComparisonSeries, colors: Theme): EChartsCoreOption {
  return {
    ...base(series, colors, 'zł', 2),
    yAxis: valueAxis('zł', colors),
    series: [
      line('Strategia regułowa', series.ruleCostPln, colors.ruleStrategy),
      line('Strategia cenowa', series.priceCostPln, colors.priceStrategy),
    ],
  }
}

/** Porównanie 2: stan magazynu obu strategii [kWh] na tle ceny energii [zł/kWh] na drugiej osi. */
export function comparisonBatteryChart(series: ComparisonSeries, colors: Theme): EChartsCoreOption {
  return {
    ...base(series, colors, '', 2),
    yAxis: [valueAxis('kWh', colors), { ...valueAxis('zł/kWh', colors), splitLine: { show: false } }],
    tooltip: {
      trigger: 'axis',
      valueFormatter: (value: unknown) => (typeof value === 'number' ? number(value, 2) : '—'),
    },
    series: [
      line('Magazyn – regułowa [kWh]', series.ruleSocKwh, colors.ruleStrategy),
      line('Magazyn – cenowa [kWh]', series.priceSocKwh, colors.priceStrategy),
      line('Cena energii [zł/kWh]', series.pricePlnPerKwh, colors.muted,
        { step: 'end', yAxisIndex: 1, lineStyle: { width: 1, type: 'dashed' } }),
    ],
  }
}
