// Historial de cambios: generaciones, ajustes, aprobaciones y reaperturas.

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

  return (
    <div className="tarjeta">
      <h2>Historial de cambios ({datos.historial.length})</h2>
      {datos.historial.length === 0 ? (
        <p className="vacio">Todavía no hay cambios registrados.</p>
      ) : (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead>
              <tr><th>Fecha y hora</th><th>Quién</th><th>Tipo</th><th>Estudiante</th><th>Cambio</th><th>Motivo / detalle</th></tr>
            </thead>
            <tbody>
              {datos.historial.map((c) => {
                const e = c.codigo ? estudiantePor.get(c.codigo) : undefined;
                return (
                  <tr key={c.id}>
                    <td data-label="Fecha">{fechaHora(c.fecha)}</td>
                    <td data-label="Quién">{c.usuario}</td>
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
