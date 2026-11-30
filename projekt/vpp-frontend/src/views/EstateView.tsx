import type { EstateConfig } from '../types'

/**
 * Widok osiedla – MIEJSCE NA SCENĘ 3D (Michał Zieliński, M2 etap 1: makieta z prostych brył).
 * Scena dostaje gotowy opis osiedla z GET /api/estate: każdy element ma id, typ i pozycję (x, z) w metrach.
 * Przepływy mocy do animacji są w odpowiedzi POST /api/simulate: result.steps[].flows.
 * Do czasu sceny widok pokazuje te same dane w tabeli.
 */
export function EstateView({ estate }: { estate: EstateConfig }) {
  return (
    <section className="estate">
      <h2>Widok osiedla</h2>
      <div className="scene-placeholder">Tu będzie scena 3D osiedla (Three.js)</div>

      <table className="assets">
        <thead>
          <tr>
            <th>Element</th>
            <th>Typ</th>
            <th>Pozycja x, z [m]</th>
            <th>Panele [kW]</th>
          </tr>
        </thead>
        <tbody>
          {estate.assets.map((a) => (
            <tr key={a.id}>
              <td>{a.name}</td>
              <td>{a.type}</td>
              <td>
                {a.position.x}, {a.position.z}
              </td>
              <td>{a.pvPeakKw > 0 ? a.pvPeakKw : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
