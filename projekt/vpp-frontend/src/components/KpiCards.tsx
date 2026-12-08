import type { DayChange } from '../dayChange'
import { formatKw, formatKwh, formatPercent, formatPln } from '../format'
import type { DayMetrics } from '../types'

/**
 * Cztery karty KPI z planu projektu (import, eksport, samowystarczalność, koszt dnia) i pozostałe metryki.
 * Przy zmienionych ustawieniach karty mówią też, co się zmieniło wobec doby z ustawieniami domyślnymi.
 */
export function KpiCards({ metrics: m, change }: { metrics: DayMetrics; change: DayChange | null }) {
  const cards = [
    { label: 'Import z sieci', value: formatKwh(m.importKwh), hint: `koszt ${formatPln(m.importCostPln)}`, change: change?.importKwh },
    { label: 'Eksport do sieci', value: formatKwh(m.exportKwh), hint: `przychód ${formatPln(m.exportRevenuePln)}`, change: change?.exportKwh },
    {
      label: 'Samowystarczalność', value: formatPercent(m.selfSufficiency), hint: 'zużycie pokryte bez importu',
      change: change?.selfSufficiency,
    },
    {
      label: 'Koszt dnia',
      value: formatPln(m.netCostPln),
      hint: m.netCostPln < 0 ? 'osiedle zarobiło' : 'import − eksport',
      change: change?.cost,
    },
  ]

  return (
    <>
      <div className="kpi-cards">
        {cards.map((card) => (
          <div key={card.label} className="kpi-card">
            <div className="kpi-label">{card.label}</div>
            <div className="kpi-value">{card.value}</div>
            <div className="kpi-hint">{card.hint}</div>
            <div className="kpi-change">{card.change}</div>
          </div>
        ))}
      </div>
      <p className="muted kpi-more">
        produkcja {formatKwh(m.productionKwh)} · zużycie {formatKwh(m.consumptionKwh)} · autokonsumpcja{' '}
        {formatPercent(m.selfConsumption)} · szczyt importu {formatKw(m.peakImportKw)} · szczyt eksportu{' '}
        {formatKw(m.peakExportKw)}
      </p>
      <p className="kpi-reason">{change?.reason}</p>
    </>
  )
}
