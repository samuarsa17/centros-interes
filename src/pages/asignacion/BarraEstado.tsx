// Estado de la propuesta (Borrador / Aprobada) con aprobación y reapertura.
// La confirmación se hace DENTRO de la página (sin ventanas emergentes del navegador).

import { useState } from 'react';
import { errorMotivo } from '../../lib/ajustes';
import type { Propuesta } from '../../types';
import { fechaHora } from './comun';

/** "Tú" → "ti" para que se lea "Generada por ti". */
const quien = (usuario: string | null) => (usuario === 'Tú' ? 'ti' : usuario ?? '');

export function BarraEstado({ propuesta, pendientes, onAprobar, onReabrir }: {
  propuesta: Propuesta;
  pendientes: number;
  onAprobar: () => Promise<void>;
  onReabrir: (motivo: string) => Promise<void>;
}) {
  const [modo, setModo] = useState<null | 'aprobar' | 'reabrir'>(null);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const aprobada = propuesta.estado === 'aprobada';

  function cancelar() { setModo(null); setMotivo(''); setError(''); }

  async function confirmar() {
    setError('');
    if (modo === 'reabrir') {
      const m = errorMotivo(motivo);
      if (m) return setError(m);
    }
    setEnviando(true);
    try {
      if (modo === 'aprobar') await onAprobar();
      else await onReabrir(motivo.trim());
      cancelar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className={`tarjeta estado estado--${propuesta.estado}`}>
      <div className="estado__fila">
        <div>
          <span className={`chip chip--${propuesta.estado}`}>{aprobada ? 'Aprobada' : 'Borrador'}</span>{' '}
          <span className="sutil">
            Generada por {quien(propuesta.generadaPor)} el {fechaHora(propuesta.generadaEn)}
            {aprobada && propuesta.aprobadaEn && ` · aprobada por ${quien(propuesta.aprobadaPor)} el ${fechaHora(propuesta.aprobadaEn)}`}
          </span>
        </div>
        {modo === null && (aprobada
          ? <button className="boton" onClick={() => setModo('reabrir')}>Reabrir</button>
          : <button className="boton boton--primario" onClick={() => setModo('aprobar')}>Aprobar propuesta</button>)}
      </div>

      {modo === 'aprobar' && (
        <div className="confirmacion" role="group" aria-label="Confirmar aprobación">
          <p><strong>¿Aprobar la propuesta?</strong> Una vez aprobada no se podrá volver a generar ni ajustar,
            salvo reabriéndola con un motivo.</p>
          {pendientes > 0 && (
            <p className="alerta alerta--aviso">Quedan <strong>{pendientes}</strong> estudiantes pendientes sin centro.</p>
          )}
          <div className="modal__acciones">
            <button className="boton" onClick={cancelar} disabled={enviando}>Cancelar</button>
            <button className="boton boton--primario" onClick={confirmar} disabled={enviando} autoFocus>
              {enviando ? 'Aprobando…' : 'Sí, aprobar'}
            </button>
          </div>
        </div>
      )}

      {modo === 'reabrir' && (
        <div className="confirmacion" role="group" aria-label="Reabrir propuesta">
          <p><strong>Reabrir la propuesta</strong> la devuelve a borrador para poder ajustarla o generarla de nuevo.
            Queda registrado en el historial.</p>
          <label>Motivo de la reapertura
            <textarea rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} autoFocus />
          </label>
          <div className="modal__acciones">
            <button className="boton" onClick={cancelar} disabled={enviando}>Cancelar</button>
            <button className="boton boton--primario" onClick={confirmar} disabled={enviando}>
              {enviando ? 'Reabriendo…' : 'Reabrir propuesta'}
            </button>
          </div>
        </div>
      )}

      {error && <p className="alerta alerta--error" role="alert">{error}</p>}
    </div>
  );
}
