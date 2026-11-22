// Historial de ajustes: solo los ajustes manuales (assignment_history).
// Lo de la propuesta (generada, aprobada, reabierta) está en HistorialPropuesta.

import type { TipoCambio } from '../../types';
import { fechaHora, nombreCentro, type Datos } from './comun';

const TIPOS: Record<TipoCambio, string> = {
  generacion: 'Generación',
  ajuste: 'Ajuste manual',
  aprobacion: 'Aprobación',
  reapertura: 'Reapertura',
};

export function Historial({ datos }: { datos: Datos }) {
  const estudiantePor = new Map(datos.estudiantes.map((e) => [e.codigo, e]));
  const ajustes = datos.historial.filter((c) => c.tipo === 'ajuste');

  return (
    <div className="tarjeta">
      <h2>Historial de ajustes ({ajustes.length})</h2>
      {ajustes.length === 0 ? (
        <p className="vacio">Todavía no hay ajustes manuales.</p>
      ) : (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead>
              <tr><th>Fecha y hora</th><th>Quién</th><th>Tipo</th><th>Estudiante</th><th>Cambio</th><th>Motivo / detalle</th></tr>
            </thead>
            <tbody>
              {ajustes.map((c) => {
                const e = c.codigo ? estudiantePor.get(c.codigo) : undefined;
                return (
                  <tr key={c.id}>
                    <td data-label="Fecha">{fechaHora(c.fecha)}</td>
                    <td data-label="Quién"><span className="correo">{c.usuario}</span></td>
                    <td data-label="Tipo"><span className={`chip chip--cambio-${c.tipo}`}>{TIPOS[c.tipo]}</span></td>
                    <td data-label="Estudiante">
                      {c.codigo ? <>{e ? `${e.apellidos} ${e.nombres}` : ''} <span className="sutil">{c.codigo}</span></> : '—'}
                    </td>
                    <td data-label="Cambio">
                      {c.tipo === 'ajuste'
                        ? <>{nombreCentro(datos.oferta, c.ofertaAnteriorId)} → <strong>{nombreCentro(datos.oferta, c.ofertaNuevaId)}</strong></>
                        : '—'}
                    </td>
                    <td data-label="Motivo">{c.motivo ?? <span className="sutil">{c.detalle}</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
