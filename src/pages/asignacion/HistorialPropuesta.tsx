// Historial de la propuesta: cada vez que se generó, se aprobó o se reabrió (tabla assignment_run_events,
// que escribe la base de datos; la app solo la lee). Fechas en hora de Colombia.

import type { TipoEventoPropuesta } from '../../types';
import { fechaHora, type Datos } from './comun';

const EVENTOS: Record<TipoEventoPropuesta, string> = {
  generada: 'Generada',
  aprobada: 'Aprobada',
  reabierta: 'Reabierta',
};

export function HistorialPropuesta({ datos }: { datos: Datos }) {
  const eventos = datos.eventos;
  return (
    <div className="tarjeta">
      <h2>Historial de la propuesta ({eventos.length})</h2>
      {eventos.length === 0 ? (
        <p className="vacio">Todavía no se ha generado ninguna propuesta.</p>
      ) : (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead>
              <tr><th>Fecha y hora</th><th>Qué pasó</th><th>Quién</th><th>Motivo / detalle</th></tr>
            </thead>
            <tbody>
              {eventos.map((e) => (
                <tr key={e.id}>
                  <td data-label="Fecha">{fechaHora(e.fecha)}</td>
                  <td data-label="Qué pasó"><span className={`chip chip--evento-${e.evento}`}>{EVENTOS[e.evento]}</span></td>
                  <td data-label="Quién"><span className="correo">{e.usuario}</span></td>
                  <td data-label="Motivo">
                    {e.motivo ?? (e.detalle ? <span className="sutil">{e.detalle}</span> : '—')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
