import type { DayChange } from '../dayChange'
import { formatKw, formatKwh, formatPercent, formatPln } from '../format'
import type { DayMetrics } from '../types'

/**
 * Wynik doby: koszt dnia, import, eksport i samowystarczalność (cztery KPI z planu projektu), a po rozwinięciu
 * pozostałe metryki. Przy zmienionych ustawieniach mówi też, co się zmieniło wobec ustawień domyślnych i dlaczego.
 */
export function DaySummary({ metrics: m, change, isDefault }: {
  metrics: DayMetrics
  change: DayChange | null
  /** Pokazana doba ma ustawienia domyślne, więc nie ma czego porównywać. */
  isDefault: boolean
}) {
  const rows = [
    { name: 'Import z sieci', value: formatKwh(m.importKwh), change: change?.importKwh },
    { name: 'Eksport do sieci', value: formatKwh(m.exportKwh), change: change?.exportKwh },
    { name: 'Samowystarczalność', value: formatPercent(m.selfSufficiency), change: change?.selfSufficiency },
  ]
  const more = [
    ['Koszt importu', formatPln(m.importCostPln)],
    ['Przychód z eksportu', formatPln(m.exportRevenuePln)],
    ['Produkcja', formatKwh(m.productionKwh)],
    ['Zużycie', formatKwh(m.consumptionKwh)],
    ['Autokonsumpcja', formatPercent(m.selfConsumption)],
    ['Szczyt importu', formatKw(m.peakImportKw)],
    ['Szczyt eksportu', formatKw(m.peakExportKw)],
  ]

  return (
    <section className="day-summary" aria-label="Wynik doby">
      <p className="summary-label">{m.netCostPln < 0 ? 'Koszt dnia (osiedle zarobiło)' : 'Koszt dnia'}</p>
      <p className="summary-cost">{formatPln(m.netCostPln)}</p>
      <p className="summary-change">{change ? change.cost : isDefault && <span className="muted">przy ustawieniach domyślnych</span>}</p>
      <dl>
        {rows.map(row => (
          <div key={row.name}><dt>{row.name}</dt><dd className="muted">{row.change}</dd><dd><b>{row.value}</b></dd></div>
        ))}
      </dl>
      <details>
        <summary>Więcej o tej dobie</summary>
        <dl>{more.map(([name, value]) => <div key={name}><dt>{name}</dt><dd><b>{value}</b></dd></div>)}</dl>
      </details>
      <p className="summary-reason">
        {isDefault ? <span className="muted">Zmień strategię, limit eksportu albo dodaj awarię, a zobaczysz tu, co to zmienia.</span>
          : change?.reason}
      </p>
    </section>
  )
}
