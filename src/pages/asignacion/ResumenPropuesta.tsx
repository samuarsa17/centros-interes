// Resumen y ocupación por centro, calculados con las asignaciones ACTUALES (incluidos los ajustes).

import { ocupacionActual, resumenPropuesta } from '../../lib/ajustes';
import type { Propuesta } from '../../types';
import type { Datos } from './comun';

export function ResumenPropuesta({ propuesta, datos, pendientes }: {
  propuesta: Propuesta;
  datos: Datos;
  /** Pendientes totales (incluye estudiantes cargados después de generar). */
  pendientes: number;
}) {
  const resumen = resumenPropuesta(propuesta.asignaciones);
  const ocupados = ocupacionActual(propuesta.asignaciones);
  const noIncluidos = pendientes - resumen.pendientes;
  // Centros activos, y también cualquier otro que tenga estudiantes.
  const centros = datos.oferta.filter((o) => o.estado === 'activo' || (ocupados.get(o.id) ?? 0) > 0);

  return (
    <>
      <div className="tarjeta">
        <h2>Resultado</h2>
        <p className="semilla">
          Semilla usada: <code>{propuesta.semilla}</code> · Reparto proporcional por salón:{' '}
          <strong>{propuesta.proporcionalPorGrupo ? 'sí' : 'no'}</strong>
        </p>
        <p className="ayuda">Anota la semilla: con los mismos datos y la misma semilla se obtiene exactamente el mismo resultado.</p>
        <div className="resumen resumen--tarjetas resumen--rejilla">
          <div className="resumen__tarjeta resumen__tarjeta--total"><strong>{datos.estudiantes.length}</strong><span>estudiantes en total</span></div>
          <div className="resumen__tarjeta"><strong>{resumen.primeraOpcion}</strong><span>1.ª opción</span></div>
          <div className="resumen__tarjeta"><strong>{resumen.segundaOpcion}</strong><span>2.ª opción</span></div>
          <div className="resumen__tarjeta"><strong>{resumen.terceraOpcion}</strong><span>3.ª opción</span></div>
          <div className="resumen__tarjeta"><strong>{resumen.preescolar}</strong><span>preescolar (asignado por salón)</span></div>
          <div className="resumen__tarjeta"><strong>{resumen.manuales}</strong><span>ajustes manuales</span></div>
          <div className={`resumen__tarjeta ${pendientes > 0 ? 'resumen__tarjeta--aviso' : 'resumen__tarjeta--inactivos'}`}>
            <strong>{pendientes}</strong><span>pendientes</span>
          </div>
        </div>
        {(propuesta.advertencias.length > 0 || noIncluidos > 0) && (
          <div className="alerta alerta--aviso" role="status">
            <strong>Para revisar:</strong>
            <ul>
              {propuesta.advertencias.map((a) => <li key={a}>{a}</li>)}
              {noIncluidos > 0 && (
                <li>{noIncluidos} estudiantes se cargaron después de generar la propuesta. Aparecen como pendientes:
                  para incluirlos, genera la propuesta de nuevo.</li>
              )}
            </ul>
          </div>
        )}
      </div>

      <div className="tarjeta">
        <h2>Ocupación por centro</h2>
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead><tr><th>Centro de Interés</th><th>Docente líder</th><th>Ocupados / cupo</th><th>Estado</th></tr></thead>
            <tbody>
              {centros.map((o) => {
                const n = ocupados.get(o.id) ?? 0;
                const lleno = n >= o.cupo;
                return (
                  <tr key={o.id} className={lleno ? 'fila--llena' : ''}>
                    <td data-label="Centro" className="tabla__principal">{o.nombre}</td>
                    <td data-label="Docente">{o.docente ?? <em className="sutil">Sin asignar</em>}</td>
                    <td data-label="Ocupados">{n} / {o.cupo}</td>
                    <td data-label="Estado">
                      {lleno ? <span className="chip chip--lleno">Lleno</span> : <span className="sutil">{o.cupo - n} libres</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
