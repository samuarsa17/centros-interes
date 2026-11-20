// Preescolar: los docentes titulares definen el centro de cada salón (grado + grupo + jornada).

import { claveSalon, etiquetaGrado } from '../../data/grados';
import type { Salon } from '../../types';
import { etiquetaJornada, type Datos } from './comun';

export function Preescolar({ datos, error, aviso, bloqueado, onCambiar }: {
  datos: Datos;
  error: string;
  aviso: string;
  bloqueado: boolean;
  onCambiar: (s: Salon, valor: string) => void;
}) {
  // Estudiantes de preescolar ya asignados a cada centro (para mostrar el cupo libre).
  const ocupados = new Map<number, number>();
  for (const s of datos.salones) {
    if (s.ofertaId !== null) ocupados.set(s.ofertaId, (ocupados.get(s.ofertaId) ?? 0) + s.estudiantes);
  }

  return (
    <div className="tarjeta">
      <h2>Preescolar</h2>
      <p className="ayuda">
        Preescolar no elige: el centro lo definen sus docentes titulares. Al elegir un centro, todos los
        estudiantes del salón quedan asignados y esos cupos se descuentan antes del sorteo. La elección se aplica
        al generar la propuesta.
      </p>
      {aviso && <p className="alerta alerta--aviso" role="status">{aviso}</p>}
      {error && <p className="alerta alerta--error" role="alert">{error}</p>}
      {datos.salones.length === 0 ? (
        <p className="vacio">No hay estudiantes de preescolar cargados.</p>
      ) : (
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead><tr><th>Grado</th><th>Grupo</th><th>Jornada</th><th>Estudiantes</th><th>Centro de Interés</th></tr></thead>
            <tbody>
              {datos.salones.map((s) => {
                const opciones = datos.oferta.filter((o) => o.estado === 'activo' && o.grados.includes(s.grado));
                return (
                  <tr key={claveSalon(s)}>
                    <td data-label="Grado">{etiquetaGrado(s.grado)}</td>
                    <td data-label="Grupo" className="tabla__principal">{s.grupo}</td>
                    <td data-label="Jornada">{etiquetaJornada(s.jornada)}</td>
                    <td data-label="Estudiantes">{s.estudiantes}</td>
                    <td data-label="Centro">
                      <select
                        aria-label={`Centro para ${s.grupo}, jornada ${etiquetaJornada(s.jornada)}`}
                        value={s.ofertaId ?? ''}
                        disabled={bloqueado}
                        onChange={(e) => onCambiar(s, e.target.value)}
                      >
                        <option value="">Sin asignar</option>
                        {opciones.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.nombre} ({ocupados.get(o.id) ?? 0}/{o.cupo})
                          </option>
                        ))}
                      </select>
                    </td>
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
