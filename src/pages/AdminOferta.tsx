// Oferta de Centros de Interés (coordinación): ver y filtrar; agregar centros (AgregarCentro.tsx); editar cupo,
// docente líder y si está activo. Cambiar los grados queda para después. Solo usa la capa de datos `ofertas`.

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { contextoDe, ofertas, type DatosOferta, type RepositorioOferta } from '../data/oferta';
import { PAQUETES, resumenGrados } from '../data/grados';
import {
  MENSAJE_OFERTA_APROBADA, avisoPreferencias, errorCambioOferta, errorDocenteElegido, type CambiosOferta,
  type NuevaOferta,
} from '../lib/oferta';
import type { EstadoOferta, Oferta } from '../types';
import { AgregarCentro } from './AgregarCentro';
import { IconoAgregar, IconoEditar } from './Iconos';

const ESTADOS: Record<EstadoOferta, string> = { activo: 'Activo', por_definir: 'Por definir', inactivo: 'Inactivo' };

export function AdminOferta({ fuente = ofertas }: { fuente?: RepositorioOferta }) {
  const [datos, setDatos] = useState<DatosOferta | null>(null);
  const [errorCarga, setErrorCarga] = useState('');
  const [paquete, setPaquete] = useState('todos');
  const [estado, setEstado] = useState<'todos' | EstadoOferta>('todos');
  const [editando, setEditando] = useState<Oferta | null>(null);
  const [agregando, setAgregando] = useState(false);
  const [aviso, setAviso] = useState('');

  const recargar = useCallback(async () => {
    try {
      setDatos(await fuente.cargar());
      setErrorCarga('');
    } catch (e) {
      setErrorCarga((e as Error).message);
    }
  }, [fuente]);

  useEffect(() => {
    let vigente = true;
    fuente.cargar()
      .then((d) => { if (vigente) setDatos(d); })
      .catch((e: Error) => { if (vigente) setErrorCarga(e.message); });
    return () => { vigente = false; };
  }, [fuente]);

  const oferta = useMemo(() => datos?.oferta ?? [], [datos]);
  const filtrada = useMemo(() => {
    const grados = PAQUETES.find((p) => p.id === paquete)?.grados;
    return oferta.filter((o) =>
      (!grados || o.grados.some((g) => grados.includes(g))) && (estado === 'todos' || o.estado === estado));
  }, [oferta, paquete, estado]);

  const conteo = (e: EstadoOferta) => oferta.filter((o) => o.estado === e).length;

  async function guardar(o: Oferta, cambios: CambiosOferta) {
    await fuente.actualizar(o.id, cambios); // si falla, el formulario muestra el error
    setEditando(null);
    setAviso(`Se guardaron los cambios de «${o.nombre}».`);
    await recargar();
  }

  async function agregar(nueva: NuevaOferta) {
    const nombre = await fuente.crear(nueva); // si falla, el formulario muestra el error
    setAgregando(false);
    setAviso(`Se agregó «${nombre}» a la oferta.`);
    await recargar();
  }

  return (
    <section className="contenido">
      <header className="cabecera">
        <div>
          <p className="eyebrow">Coordinación</p>
          <h1>Oferta de Centros de Interés</h1>
        </div>
      </header>

      {errorCarga && <p className="alerta alerta--error" role="alert">{errorCarga}</p>}
      {datos?.propuestaAprobada && <p className="alerta alerta--aviso">{MENSAJE_OFERTA_APROBADA}</p>}
      {aviso && <p className="alerta alerta--exito" role="status">{aviso}</p>}

      <div className="resumen resumen--tarjetas">
        <div className="resumen__tarjeta resumen__tarjeta--total"><strong>{oferta.length}</strong><span>centros registrados</span></div>
        <div className="resumen__tarjeta resumen__tarjeta--activos"><strong>{conteo('activo')}</strong><span>activos</span></div>
        <div className="resumen__tarjeta resumen__tarjeta--aviso"><strong>{conteo('por_definir')}</strong><span>por definir</span></div>
      </div>

      <div className="barra-lista">
      <div className="filtros filtros--tarjetas">
        <label>Grados
          <select value={paquete} onChange={(e) => setPaquete(e.target.value)}>
            <option value="todos">Todos</option>
            {PAQUETES.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </label>
        <label>Estado
          <select value={estado} onChange={(e) => setEstado(e.target.value as typeof estado)}>
            <option value="todos">Todos</option>
            {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>
        <button type="button" className="boton boton--primario barra-lista__agregar" disabled={!datos || datos.propuestaAprobada}
          title={datos?.propuestaAprobada ? MENSAJE_OFERTA_APROBADA : undefined}
          onClick={() => { setAviso(''); setAgregando(true); }}>
          <IconoAgregar /> Agregar centro
        </button>
      </div>

      <div className="tabla-envoltura tarjeta">
        <table className="tabla">
          <thead>
            <tr><th>Centro de Interés</th><th>Línea / Eje</th><th>Docente líder</th><th>Grados</th><th>Cupo</th><th>Estado</th><th /></tr>
          </thead>
          <tbody>
            {filtrada.map((o) => (
              <tr key={o.id}>
                <td data-label="Centro" className="tabla__principal">{o.nombre}</td>
                <td data-label="Línea / Eje"><span><span className="sutil">{o.lineaFormacion}</span><br />{o.eje}</span></td>
                <td data-label="Docente">{o.docente ?? <em className="sutil">Sin asignar</em>}</td>
                <td data-label="Grados">{resumenGrados(o.grados)}</td>
                <td data-label="Cupo">{o.cupo}</td>
                <td data-label="Estado"><span className={`chip chip--${o.estado}`}>{ESTADOS[o.estado]}</span></td>
                <td>
                  <div className="acciones">
                    <button type="button" className="accion accion--editar" disabled={!datos || datos.propuestaAprobada}
                      title="Editar" aria-label={`Editar ${o.nombre}`}
                      onClick={() => { setAviso(''); setEditando(o); }}>
                      <IconoEditar />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtrada.length === 0 && (
              <tr><td colSpan={7} className="vacio">{!datos && !errorCarga ? 'Cargando la oferta…' : 'No hay centros con estos filtros.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {agregando && datos && (
        <AgregarCentro datos={datos} onCancelar={() => setAgregando(false)} onGuardar={agregar} />
      )}
      {editando && datos && (
        <FormularioOferta oferta={editando} datos={datos} onCancelar={() => setEditando(null)} onGuardar={guardar} />
      )}
    </section>
  );
}

function FormularioOferta({ oferta: o, datos, onCancelar, onGuardar }: {
  oferta: Oferta; datos: DatosOferta; onCancelar: () => void; onGuardar: (o: Oferta, cambios: CambiosOferta) => Promise<void>;
}) {
  const [cupo, setCupo] = useState(String(o.cupo));
  const docenteActualId = datos.docenteDe[o.id] ?? null;
  const [docenteId, setDocenteId] = useState(docenteActualId === null ? '' : String(docenteActualId));
  const [activa, setActiva] = useState(o.estado === 'activo');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const ctx = contextoDe(datos, o.id);
  const cambios: CambiosOferta = { cupo: Number(cupo), docenteId: docenteId === '' ? null : Number(docenteId), activa };
  // Para elegir: los docentes activos y, si el centro tiene uno inactivo, también ese (para no perderlo).
  const opciones = datos.docentes
    .filter((d) => d.activo || d.id === docenteActualId)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const advertencia = avisoPreferencias(o, cambios, ctx);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    // Aviso previo; la capa de datos lo revisa otra vez.
    const motivo = errorCambioOferta(o, cambios, ctx) ?? errorDocenteElegido(cambios.docenteId, docenteActualId, datos.docentes);
    if (motivo) return setError(motivo);
    setError('');
    setGuardando(true);
    try {
      await onGuardar(o, cambios);
    } catch (err) {
      setError((err as Error).message);
      setGuardando(false);
    }
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-modal" onClick={onCancelar}>
      <form className="modal__caja tarjeta" onSubmit={enviar} onClick={(e) => e.stopPropagation()}>
        <div>
          <p className="eyebrow">{o.lineaFormacion} · {o.eje}</p>
          <h2 id="titulo-modal">{o.nombre}</h2>
          <p className="ayuda">Grados: {resumenGrados(o.grados)} · En la propuesta actual: {ctx.asignados} asignados ·
            {' '}{ctx.preferencias} preferencias de estudiantes.</p>
        </div>
        <label>Docente líder <small className="sutil">(no lo ven los estudiantes)</small>
          <select value={docenteId} onChange={(e) => { setDocenteId(e.target.value); setError(''); }} autoFocus>
            <option value="">Sin docente (Por definir)</option>
            {opciones.map((d) => (
              <option key={d.id} value={d.id}>{d.nombre}{d.activo ? '' : ' (inactivo)'}</option>
            ))}
          </select>
          <small className="ayuda">¿No está en la lista? Agrégalo en Docentes.</small>
        </label>
        <div className="dos-columnas">
          <label>Cupo
            <input type="number" min={Math.max(1, ctx.asignados)} step={1} value={cupo} onChange={(e) => setCupo(e.target.value)} />
          </label>
          <label className="casilla">
            <input type="checkbox" checked={activa} onChange={(e) => setActiva(e.target.checked)} />
            Activo (los estudiantes lo ven y el algoritmo lo usa)
          </label>
        </div>
        {advertencia && <p className="alerta alerta--aviso">{advertencia}</p>}
        {error && <p className="alerta alerta--error" role="alert">{error}</p>}
        <div className="modal__acciones">
          <button type="button" className="boton" onClick={onCancelar} disabled={guardando}>Cancelar</button>
          <button className="boton boton--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </div>
  );
}
