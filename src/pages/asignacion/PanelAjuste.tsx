// Panel para cambiar (o asignar) el centro de un estudiante. Motivo obligatorio.

import { useState, type FormEvent } from 'react';
import { centrosParaAjuste, validarAjuste } from '../../lib/ajustes';
import type { Estudiante } from '../../types';
import { nombreCentro, type Datos } from './comun';

export function PanelAjuste({ estudiante, datos, onGuardar, onCancelar }: {
  estudiante: Estudiante;
  datos: Datos;
  onGuardar: (ofertaId: number, motivo: string) => Promise<void>;
  onCancelar: () => void;
}) {
  const propuesta = datos.propuesta!;
  const actualId = propuesta.asignaciones.find((a) => a.codigo === estudiante.codigo)?.ofertaId ?? null;
  const centros = centrosParaAjuste(estudiante.grado, datos.oferta, propuesta.asignaciones)
    .filter((c) => c.id !== actualId);
  const [ofertaId, setOfertaId] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const elegido = centros.find((c) => String(c.id) === ofertaId);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!elegido) return setError('Elige un Centro de Interés.');
    const v = validarAjuste({
      estadoPropuesta: propuesta.estado, estudiante, ofertaNuevaId: elegido.id, motivo,
      ofertas: datos.oferta, asignaciones: propuesta.asignaciones,
    });
    if (!v.ok) return setError(v.error);
    setGuardando(true);
    try {
      await onGuardar(elegido.id, motivo.trim()); // si sale bien, el panel se cierra
    } catch (err) {
      setError((err as Error).message);
      setGuardando(false);
    }
  }

  return (
    <form className="ajuste" onSubmit={enviar}>
      <p className="ajuste__titulo">
        <strong>{actualId === null ? 'Asignar' : 'Cambiar'} centro de {estudiante.apellidos} {estudiante.nombres}</strong>
        <span className="sutil"> · Actual: {nombreCentro(datos.oferta, actualId)}</span>
      </p>
      <label>Nuevo Centro de Interés <small className="sutil">(activos y autorizados para su grado)</small>
        <select value={ofertaId} onChange={(e) => { setOfertaId(e.target.value); setError(''); }} autoFocus>
          <option value="">Elige un centro…</option>
          {centros.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre} ({c.ocupados}/{c.cupo}){c.lleno ? ' — lleno' : ''}
            </option>
          ))}
        </select>
      </label>
      {centros.length === 0 && <p className="ayuda">No hay otros centros activos autorizados para este grado.</p>}
      {elegido?.lleno && (
        <p className="alerta alerta--error" role="alert">
          «{elegido.nombre}» está lleno ({elegido.ocupados}/{elegido.cupo}). No se puede asignar aquí:
          elige otro centro o libera primero un cupo cambiando a otro estudiante.
        </p>
      )}
      <label>Motivo del cambio <small className="sutil">(obligatorio, queda en el historial)</small>
        <textarea rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      </label>
      {error && <p className="alerta alerta--error" role="alert">{error}</p>}
      <div className="modal__acciones">
        <button type="button" className="boton" onClick={onCancelar} disabled={guardando}>Cancelar</button>
        <button className="boton boton--primario" disabled={guardando || !elegido || elegido.lleno}>
          {guardando ? 'Guardando…' : 'Guardar cambio'}
        </button>
      </div>
    </form>
  );
}
