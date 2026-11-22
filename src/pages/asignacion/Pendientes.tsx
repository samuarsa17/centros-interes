// Estudiantes sin centro en la propuesta, con opción de asignarlos manualmente.

import { Fragment, type ReactNode } from 'react';
import { etiquetaGrado } from '../../data/grados';
import type { Estudiante } from '../../types';
import { IconoAsignar } from '../Iconos';
import { etiquetaJornada, listarPendientes, type Datos } from './comun';

export function Pendientes({ datos, puedeAjustar, ajustando, onAjustar, panel }: {
  datos: Datos;
  puedeAjustar: boolean;
  ajustando: string | null;
  onAjustar: (codigo: string) => void;
  panel: (e: Estudiante) => ReactNode;
}) {
  const pendientes = listarPendientes(datos);
  const columnas = puedeAjustar ? 7 : 6;
  // Quien se cargó después de generar no tiene fila en la propuesta: no se puede ajustar.
  const incluidos = new Set(datos.propuesta?.asignaciones.map((a) => a.codigo));

  return (
    <div className="tarjeta">
      <h2>Estudiantes pendientes ({pendientes.length})</h2>
      {pendientes.length === 0 ? (
        <p className="vacio">No hay estudiantes pendientes.</p>
      ) : (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead>
              <tr><th>Código</th><th>Estudiante</th><th>Grado</th><th>Grupo</th><th>Jornada</th><th>Motivo</th>{puedeAjustar && <th />}</tr>
            </thead>
            <tbody>
              {pendientes.map(({ estudiante: e, motivo }) => (
                <Fragment key={e.codigo}>
                  <tr>
                    <td data-label="Código">{e.codigo}</td>
                    <td data-label="Estudiante" className="tabla__principal">{e.apellidos} {e.nombres}</td>
                    <td data-label="Grado">{etiquetaGrado(e.grado)}</td>
                    <td data-label="Grupo">{e.grupo}</td>
                    <td data-label="Jornada">{etiquetaJornada(e.jornada)}</td>
                    <td data-label="Motivo">{motivo}</td>
                    {puedeAjustar && (
                      <td>
                        {!incluidos.has(e.codigo)
                          ? <span className="sutil">Genera la propuesta de nuevo para incluirlo</span>
                          : ajustando !== e.codigo && (
                            <div className="acciones">
                              <button type="button" className="accion accion--editar" onClick={() => onAjustar(e.codigo)}
                                title="Asignar un centro" aria-label={`Asignar un centro a ${e.apellidos} ${e.nombres}`}>
                                <IconoAsignar />
                              </button>
                            </div>
                          )}
                      </td>
                    )}
                  </tr>
                  {ajustando === e.codigo && (
                    <tr className="fila--panel"><td colSpan={columnas}>{panel(e)}</td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
