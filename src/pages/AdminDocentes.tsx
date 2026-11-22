// Docentes líderes (coordinación): ver, buscar, agregar, corregir el nombre, activar/desactivar y eliminar.
// Solo se elimina a un docente INACTIVO que no esté registrado en ningún centro; no se desactiva a quien dirige un
// centro activo. Solo usa la capa de datos `docentes`. Los estudiantes nunca ven a los docentes.

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { docentes, type Docente } from '../data/docentes';
import {
  errorDesactivar, errorEliminar, errorNombreDocente, filtrarDocentes, type FiltroEstadoDocente,
} from '../lib/docentes';
import { paginar } from '../lib/paginacion';
import { Paginacion } from './Paginacion';
import { IconoActivar, IconoAgregar, IconoDesactivar, IconoEditar, IconoEliminar } from './Iconos';

/** Docentes por página en la tabla. */
const POR_PAGINA = 10;

type Aviso = { tipo: 'exito' | 'error'; texto: string };
/** Ventana abierta: agregar, editar un docente o confirmar su desactivación o eliminación. */
type Ventana =
  | { modo: 'agregar' }
  | { modo: 'editar'; docente: Docente }
  | { modo: 'desactivar'; docente: Docente }
  | { modo: 'eliminar'; docente: Docente };

export function AdminDocentes() {
  const [lista, setLista] = useState<Docente[] | null>(null);
  const [errorCarga, setErrorCarga] = useState('');
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<FiltroEstadoDocente>('todos');
  const [ventana, setVentana] = useState<Ventana | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [numeroPagina, setNumeroPagina] = useState(1);

  const recargar = useCallback(async () => {
    try {
      setLista(await docentes.listar());
      setErrorCarga('');
    } catch (e) {
      setErrorCarga((e as Error).message);
    }
  }, []);

  useEffect(() => {
    let vigente = true;
    docentes.listar()
      .then((l) => { if (vigente) setLista(l); })
      .catch((e: Error) => { if (vigente) setErrorCarga(e.message); });
    return () => { vigente = false; };
  }, []);

  const todos = useMemo(() => lista ?? [], [lista]);
  const filtrados = useMemo(() => filtrarDocentes(todos, texto, estado), [todos, texto, estado]);
  // Si un filtro o un cambio deja menos páginas, paginar() ajusta la página al rango válido.
  const pagina = useMemo(() => paginar(filtrados, numeroPagina, POR_PAGINA), [filtrados, numeroPagina]);
  const activos = todos.filter((d) => d.activo).length;

  /** Activa o desactiva y, ya con la lista al día, muestra el resultado. */
  async function cambiarEstado(d: Docente, activo: boolean) {
    setVentana(null);
    setAviso(null);
    setOcupado(true);
    let resultado: Aviso;
    try {
      await docentes.cambiarEstado(d.id, activo);
      resultado = { tipo: 'exito', texto: `${d.nombre} quedó ${activo ? 'activo' : 'inactivo'}.` };
    } catch (e) {
      resultado = { tipo: 'error', texto: (e as Error).message };
    }
    await recargar();
    setAviso(resultado);
    setOcupado(false);
  }

  function pedirDesactivar(d: Docente) {
    setAviso(null);
    const error = errorDesactivar(d); // aviso previo; la capa de datos lo revisa otra vez
    if (error) setAviso({ tipo: 'error', texto: error });
    else setVentana({ modo: 'desactivar', docente: d });
  }

  function pedirEliminar(d: Docente) {
    setAviso(null);
    const error = errorEliminar(d); // aviso previo; la capa de datos lo revisa otra vez
    if (error) setAviso({ tipo: 'error', texto: error });
    else setVentana({ modo: 'eliminar', docente: d });
  }

  /** Elimina y, ya con la lista al día, muestra el resultado. */
  async function eliminar(d: Docente) {
    setVentana(null);
    setAviso(null);
    setOcupado(true);
    let resultado: Aviso;
    try {
      await docentes.eliminar(d.id);
      resultado = { tipo: 'exito', texto: `Se eliminó a ${d.nombre}.` };
    } catch (e) {
      resultado = { tipo: 'error', texto: (e as Error).message };
    }
    await recargar();
    setAviso(resultado);
    setOcupado(false);
  }

  async function guardarNombre(nombre: string) {
    if (!ventana || (ventana.modo !== 'agregar' && ventana.modo !== 'editar')) return;
    const guardado = ventana.modo === 'agregar'
      ? await docentes.crear(nombre)
      : await docentes.editar(ventana.docente.id, nombre);
    await recargar();
    setVentana(null);
    setAviso({ tipo: 'exito', texto: ventana.modo === 'agregar' ? `Se agregó a ${guardado}.` : `Se guardaron los cambios de ${guardado}.` });
  }

  return (
    <section className="contenido">
      <header className="cabecera">
        <div>
          <p className="eyebrow">Coordinación</p>
          <h1>Docentes</h1>
        </div>
      </header>

      {errorCarga && <p className="alerta alerta--error" role="alert">{errorCarga}</p>}
      {aviso && <p className={`alerta alerta--${aviso.tipo}`} role={aviso.tipo === 'error' ? 'alert' : 'status'}>{aviso.texto}</p>}

      <div className="resumen resumen--tarjetas">
        <div className="resumen__tarjeta resumen__tarjeta--total"><strong>{todos.length}</strong><span>docentes registrados</span></div>
        <div className="resumen__tarjeta resumen__tarjeta--activos"><strong>{activos}</strong><span>activos</span></div>
        <div className="resumen__tarjeta resumen__tarjeta--inactivos"><strong>{todos.length - activos}</strong><span>inactivos</span></div>
      </div>

      {/* Barra de la lista: filtros a la izquierda (alineados con las tarjetas) y la acción principal a la derecha. */}
      <div className="barra-lista">
        <div className="filtros filtros--tarjetas">
          <label className="filtros__buscar">Buscar por nombre
            <input type="search" value={texto} onChange={(e) => { setTexto(e.target.value); setNumeroPagina(1); }} placeholder="Ej.: Pérez" />
          </label>
          <label>Estado
            <select value={estado} onChange={(e) => { setEstado(e.target.value as FiltroEstadoDocente); setNumeroPagina(1); }}>
              <option value="todos">Todos</option>
              <option value="activos">Activos</option>
              <option value="inactivos">Inactivos</option>
            </select>
          </label>
        </div>
        <button type="button" className="boton boton--primario barra-lista__agregar" disabled={!lista || ocupado}
          onClick={() => { setAviso(null); setVentana({ modo: 'agregar' }); }}>
          <IconoAgregar /> Agregar docente
        </button>
      </div>

      <div className="tabla-envoltura tarjeta">
        <table className="tabla">
          <thead><tr><th>Nombre</th><th>Centros que dirige</th><th>Estado</th><th /></tr></thead>
          <tbody>
            {pagina.elementos.map((d) => (
              <tr key={d.id}>
                <td data-label="Nombre" className="tabla__principal">{d.nombre}</td>
                <td data-label="Centros">
                  {d.centros.length === 0 ? <span className="sutil">Ninguno</span>
                    : d.centros.map((c) => c.activo ? c.nombre : `${c.nombre} (inactivo)`).join(', ')}
                </td>
                <td data-label="Estado">
                  {d.activo ? <span className="chip chip--aprobada">Activo</span> : <span className="chip chip--inactivo">Inactivo</span>}
                </td>
                <td>
                  <div className="acciones">
                    {/* Solo icono: el nombre de la acción va en title (al pasar el mouse) y en aria-label (lectores de pantalla). */}
                    <button type="button" className="accion accion--editar" disabled={ocupado}
                      title="Editar" aria-label={`Editar a ${d.nombre}`}
                      onClick={() => { setAviso(null); setVentana({ modo: 'editar', docente: d }); }}>
                      <IconoEditar />
                    </button>
                    {d.activo
                      ? (
                        <button type="button" className="accion accion--desactivar" disabled={ocupado}
                          title="Desactivar" aria-label={`Desactivar a ${d.nombre}`} onClick={() => pedirDesactivar(d)}>
                          <IconoDesactivar />
                        </button>
                      ) : (
                        <button type="button" className="accion accion--activar" disabled={ocupado}
                          title="Activar" aria-label={`Activar a ${d.nombre}`} onClick={() => void cambiarEstado(d, true)}>
                          <IconoActivar />
                        </button>
                      )}
                    <button type="button" className="accion accion--eliminar" disabled={ocupado || d.activo}
                      title={d.activo ? 'Eliminar (solo docentes inactivos)' : 'Eliminar'} aria-label={`Eliminar a ${d.nombre}`}
                      onClick={() => pedirEliminar(d)}>
                      <IconoEliminar />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtrados.length === 0 && (
              <tr><td colSpan={4} className="vacio">{!lista && !errorCarga ? 'Cargando los docentes…' : 'No hay docentes con estos filtros.'}</td></tr>
            )}
          </tbody>
        </table>
        <Paginacion pagina={pagina} nombre="docentes" onCambiar={setNumeroPagina} />
      </div>

      {ventana && (ventana.modo === 'agregar' || ventana.modo === 'editar') && (
        <FormularioDocente
          titulo={ventana.modo === 'agregar' ? 'Agregar docente' : 'Editar docente'}
          inicial={ventana.modo === 'editar' ? ventana.docente.nombre : ''}
          idActual={ventana.modo === 'editar' ? ventana.docente.id : null}
          lista={todos}
          onCancelar={() => setVentana(null)}
          onGuardar={guardarNombre}
        />
      )}

      {ventana?.modo === 'desactivar' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-desactivar" onClick={() => setVentana(null)}>
          <div className="modal__caja tarjeta" onClick={(e) => e.stopPropagation()}>
            <h2 id="titulo-desactivar">¿Desactivar a {ventana.docente.nombre}?</h2>
            <p>Ya no aparecerá en la lista para elegir docente en Oferta. Podrás activarlo de nuevo cuando quieras.</p>
            <div className="modal__acciones">
              <button className="boton" onClick={() => setVentana(null)}>Cancelar</button>
              <button className="boton boton--primario" onClick={() => void cambiarEstado(ventana.docente, false)}>Sí, desactivar</button>
            </div>
          </div>
        </div>
      )}

      {ventana?.modo === 'eliminar' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-eliminar" onClick={() => setVentana(null)}>
          <div className="modal__caja tarjeta" onClick={(e) => e.stopPropagation()}>
            <h2 id="titulo-eliminar">¿Eliminar a {ventana.docente.nombre}?</h2>
            <p>Se borrará definitivamente de la lista de docentes. <strong>Esta acción no se puede deshacer.</strong>
              {' '}Si solo quieres que no aparezca en Oferta, basta con dejarlo inactivo.</p>
            <div className="modal__acciones">
              <button className="boton" onClick={() => setVentana(null)}>Cancelar</button>
              <button className="boton boton--primario" onClick={() => void eliminar(ventana.docente)}>Sí, eliminar</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function FormularioDocente({ titulo, inicial, idActual, lista, onCancelar, onGuardar }: {
  titulo: string;
  inicial: string;
  idActual: number | null;
  lista: readonly Docente[];
  onCancelar: () => void;
  onGuardar: (nombre: string) => Promise<void>;
}) {
  const [nombre, setNombre] = useState(inicial);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const motivo = errorNombreDocente(nombre, lista, idActual); // aviso previo; la capa de datos lo revisa otra vez
    if (motivo) return setError(motivo);
    setError('');
    setGuardando(true);
    try {
      await onGuardar(nombre);
    } catch (err) {
      setError((err as Error).message);
      setGuardando(false);
    }
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-docente" onClick={onCancelar}>
      <form className="modal__caja tarjeta" onSubmit={enviar} onClick={(e) => e.stopPropagation()}>
        <h2 id="titulo-docente">{titulo}</h2>
        <label>Nombre completo
          <input value={nombre} onChange={(e) => { setNombre(e.target.value); setError(''); }} maxLength={160} autoFocus />
          <small className="ayuda">Así aparecerá en la Oferta y en los reportes. Los estudiantes no lo ven.</small>
        </label>
        {error && <p className="alerta alerta--error" role="alert">{error}</p>}
        <div className="modal__acciones">
          <button type="button" className="boton" onClick={onCancelar} disabled={guardando}>Cancelar</button>
          <button className="boton boton--primario" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </div>
  );
}
