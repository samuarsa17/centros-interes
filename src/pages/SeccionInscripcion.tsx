// Coordinación: fechas de inscripción del año escolar activo (hora de Colombia),
// con los botones rápidos "Abrir ahora" y "Cerrar ahora". Solo usa la capa de datos `fechasInscripcion`.

import { useEffect, useState, type FormEvent } from 'react';
import { fechasInscripcion, type FechasCoordinacion } from '../data/inscripcion';
import {
  MENSAJE_SIN_CIERRE_FUTURO, abrirAhora, bogotaAIso, cerrarAhora, estadoInscripcion, isoABogota, textoEstado,
  validarFechas, type FechasInscripcion,
} from '../lib/inscripcion';

type Aviso = { tipo: 'exito' | 'error'; texto: string };

const REVISION_MS = 30_000;

export function SeccionInscripcion({ fuente = fechasInscripcion }: { fuente?: FechasCoordinacion }) {
  const [guardadas, setGuardadas] = useState<FechasInscripcion | null>(null);
  const [abre, setAbre] = useState('');
  const [cierra, setCierra] = useState('');
  const [ahora, setAhora] = useState(() => new Date());
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [errorCarga, setErrorCarga] = useState('');
  const [confirmarCierre, setConfirmarCierre] = useState(false);

  useEffect(() => {
    let vigente = true;
    fuente.leer()
      .then((f) => {
        if (!vigente) return;
        setGuardadas(f);
        setAbre(isoABogota(f.abre));
        setCierra(isoABogota(f.cierra));
      })
      .catch((err: Error) => { if (vigente) setErrorCarga(err.message); });
    return () => { vigente = false; };
  }, [fuente]);

  // El estado ("abierta", "abre el…") cambia con la hora: se recalcula cada 30 s.
  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), REVISION_MS);
    return () => clearInterval(id);
  }, []);

  async function guardar(f: FechasInscripcion, exito: string) {
    setOcupado(true);
    setAviso(null);
    try {
      const nuevas = await fuente.guardar(f);
      setGuardadas(nuevas);
      setAbre(isoABogota(nuevas.abre));
      setCierra(isoABogota(nuevas.cierra));
      setAviso({ tipo: 'exito', texto: exito });
    } catch (err) {
      setAviso({ tipo: 'error', texto: (err as Error).message });
    } finally {
      setOcupado(false);
      setAhora(new Date());
    }
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    const f = { abre: bogotaAIso(abre), cierra: bogotaAIso(cierra) };
    const error = validarFechas(f);
    if (error) { setAviso({ tipo: 'error', texto: error }); return; }
    void guardar(f, 'Fechas guardadas.');
  }

  function abrirYa() {
    if (!guardadas) return;
    try {
      void guardar(abrirAhora(guardadas, new Date()), 'La inscripción quedó abierta desde este momento.');
    } catch (err) {
      setAviso({ tipo: 'error', texto: (err as Error).message });
    }
  }

  function cerrarYa() {
    setConfirmarCierre(false);
    if (guardadas) void guardar(cerrarAhora(guardadas, new Date()), 'La inscripción quedó cerrada.');
  }

  if (errorCarga) return <div className="tarjeta"><h2>Inscripción</h2><p className="alerta alerta--error" role="alert">{errorCarga}</p></div>;
  if (!guardadas) return <div className="tarjeta"><h2>Inscripción</h2><p className="ayuda">Cargando las fechas…</p></div>;

  const estado = estadoInscripcion(guardadas, ahora);
  const cierreFuturo = guardadas.cierra !== null && Date.parse(guardadas.cierra) > ahora.getTime();
  const cambiado = abre !== isoABogota(guardadas.abre) || cierra !== isoABogota(guardadas.cierra);

  return (
    <form className="tarjeta inscripcion" onSubmit={enviar}>
      <div className="cabecera">
        <div>
          <h2>Inscripción</h2>
          <p className="ayuda">Fechas en que los estudiantes pueden registrar sus preferencias en el año escolar activo.</p>
        </div>
        <span className={`chip chip--${estado === 'abierta' ? 'aprobada' : estado === 'por-abrir' ? 'borrador' : 'inactivo'}`}>
          {estado === 'abierta' ? 'Abierta' : estado === 'por-abrir' ? 'Por abrir' : 'Cerrada'}
        </span>
      </div>
      <p className={`alerta alerta--${estado === 'abierta' ? 'exito' : 'aviso'}`}><strong>{textoEstado(guardadas, ahora)}</strong></p>

      <div className="dos-columnas inscripcion__campos">
        <label>Apertura <small className="sutil">(hora de Colombia)</small>
          <input type="datetime-local" value={abre} disabled={ocupado} onChange={(e) => { setAbre(e.target.value); setAviso(null); }} />
        </label>
        <label>Cierre <small className="sutil">(hora de Colombia)</small>
          <input type="datetime-local" value={cierra} disabled={ocupado} onChange={(e) => { setCierra(e.target.value); setAviso(null); }} />
        </label>
      </div>

      {aviso && <p className={`alerta alerta--${aviso.tipo}`} role="status">{aviso.texto}</p>}

      <div className="modal__acciones inscripcion__acciones">
        <button type="button" className="boton" disabled={ocupado || estado === 'abierta' || !cierreFuturo} onClick={abrirYa}>
          Abrir ahora
        </button>
        <button type="button" className="boton" disabled={ocupado || estado === 'cerrada'} onClick={() => setConfirmarCierre(true)}>
          Cerrar ahora
        </button>
        <button type="submit" className="boton boton--primario" disabled={ocupado || !cambiado}>
          {ocupado ? 'Guardando…' : 'Guardar fechas'}
        </button>
      </div>
      {estado !== 'abierta' && !cierreFuturo && <p className="ayuda">Para usar «Abrir ahora»: {MENSAJE_SIN_CIERRE_FUTURO}</p>}

      {confirmarCierre && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-cerrar" onClick={() => setConfirmarCierre(false)}>
          <div className="modal__caja tarjeta" onClick={(e) => e.stopPropagation()}>
            <h2 id="titulo-cerrar">¿Cerrar la inscripción ahora?</h2>
            <p>Desde este momento los estudiantes ya no podrán registrar ni cambiar sus preferencias.
              Las que ya registraron se conservan.</p>
            {estado === 'por-abrir' && <p>La apertura programada se borrará.</p>}
            <div className="modal__acciones">
              <button type="button" className="boton" onClick={() => setConfirmarCierre(false)}>Cancelar</button>
              <button type="button" className="boton boton--primario" onClick={cerrarYa}>Sí, cerrar ahora</button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
