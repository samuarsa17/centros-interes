// Docentes líderes (coordinación): ver, buscar, agregar, corregir el nombre y el correo, activar/desactivar,
// eliminar y administrar su CUENTA (crear, restablecer contraseña, quitar). El docente entra con su correo
// institucional y solo ve sus centros y sus estudiantes (pantalla MisCentros).
// Solo se elimina a un docente INACTIVO, sin cuenta y que no esté registrado en ningún centro; no se desactiva a
// quien dirige un centro activo. Solo usa la capa de datos `docentes`. Los estudiantes nunca ven a los docentes.

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { docentes, type CuentaDocente, type Docente, type RepositorioDocentes } from '../data/docentes';
import {
  errorCorreoDocente, errorCrearCuenta, errorDesactivar, errorEliminar, errorNombreDocente, filtrarDocentes,
  type FiltroEstadoDocente,
} from '../lib/docentes';
import { DIRECCION_APP, type Tarjeta } from '../lib/creacionCuentas';
import { TarjetasCuentas } from './TarjetasCuentas';
import { paginar } from '../lib/paginacion';
import { Paginacion } from './Paginacion';
import {
  IconoActivar, IconoAgregar, IconoCrearCuenta, IconoDesactivar, IconoEditar, IconoEliminar, IconoLlave, IconoQuitarCuenta,
} from './Iconos';

/** Docentes por página en la tabla. */
const POR_PAGINA = 10;

type Aviso = { tipo: 'exito' | 'error'; texto: string };
/** Ventana abierta: agregar, editar un docente o confirmar su desactivación o eliminación. */
type Ventana =
  | { modo: 'agregar' }
  | { modo: 'editar'; docente: Docente }
  | { modo: 'desactivar'; docente: Docente }
  | { modo: 'eliminar'; docente: Docente }
  | { modo: 'restablecer'; docente: Docente }
  | { modo: 'quitar-cuenta'; docente: Docente };

/** Tarjeta imprimible con el correo y la contraseña del docente (la contraseña solo vive en esta vista). */
function tarjetaDocente(c: CuentaDocente): Tarjeta {
  return {
    id: c.id, nombreCompleto: c.nombre, salon: 'Docente líder', grupo: '',
    codigo: c.correo, contrasena: c.contrasena, direccion: DIRECCION_APP,
  };
}

export function AdminDocentes({ fuente = docentes }: { fuente?: RepositorioDocentes }) {
  const [lista, setLista] = useState<Docente[] | null>(null);
  const [errorCarga, setErrorCarga] = useState('');
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<FiltroEstadoDocente>('todos');
  const [ventana, setVentana] = useState<Ventana | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [numeroPagina, setNumeroPagina] = useState(1);
  const [tarjeta, setTarjeta] = useState<{ titulo: string; tarjeta: Tarjeta } | null>(null);
  // Los avisos salen arriba de la página: si se pulsó un botón de la tabla, se desplaza hasta el aviso para que se vea.
  const refAviso = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (aviso) refAviso.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [aviso]);

  const recargar = useCallback(async () => {
    try {
      setLista(await fuente.listar());
      setErrorCarga('');
    } catch (e) {
      setErrorCarga((e as Error).message);
    }
  }, [fuente]);

  useEffect(() => {
    let vigente = true;
    fuente.listar()
      .then((l) => { if (vigente) setLista(l); })
      .catch((e: Error) => { if (vigente) setErrorCarga(e.message); });
    return () => { vigente = false; };
  }, [fuente]);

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
      await fuente.cambiarEstado(d.id, activo);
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
      await fuente.eliminar(d.id);
      resultado = { tipo: 'exito', texto: `Se eliminó a ${d.nombre}.` };
    } catch (e) {
      resultado = { tipo: 'error', texto: (e as Error).message };
    }
    await recargar();
    setAviso(resultado);
    setOcupado(false);
  }

  function pedirCrearCuenta(d: Docente) {
    setAviso(null);
    const error = errorCrearCuenta(d); // aviso previo; la capa de datos y la Edge Function lo revisan otra vez
    if (error) setAviso({ tipo: 'error', texto: error });
    else void operarCuenta(d, 'crear');
  }

  /** Crea la cuenta, restablece la contraseña o quita la cuenta; luego muestra la tarjeta o el resultado. */
  async function operarCuenta(d: Docente, accion: 'crear' | 'restablecer' | 'quitar') {
    setVentana(null);
    setAviso(null);
    setOcupado(true);
    let resultado: Aviso | null = null;
    try {
      if (accion === 'quitar') {
        await fuente.quitarCuenta(d.id);
        resultado = { tipo: 'exito', texto: `Se quitó la cuenta de ${d.nombre}. Ya no puede entrar a la app.` };
      } else {
        const cuenta = accion === 'crear' ? await fuente.crearCuenta(d.id) : await fuente.restablecerContrasena(d.id);
        setTarjeta({
          titulo: accion === 'crear' ? `Cuenta creada · ${d.nombre}` : `Contraseña nueva de ${d.nombre}`,
          tarjeta: tarjetaDocente(cuenta),
        });
      }
    } catch (e) {
      resultado = { tipo: 'error', texto: (e as Error).message };
    }
    await recargar();
    setAviso(resultado);
    setOcupado(false);
  }

  async function guardarDocente(nombre: string, correo: string) {
    if (!ventana || (ventana.modo !== 'agregar' && ventana.modo !== 'editar')) return;
    const guardado = ventana.modo === 'agregar'
      ? await fuente.crear(nombre, correo)
      : await fuente.editar(ventana.docente.id, nombre, correo);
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
      {aviso && <p ref={refAviso} className={`alerta alerta--${aviso.tipo}`} role={aviso.tipo === 'error' ? 'alert' : 'status'}>{aviso.texto}</p>}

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
          <thead><tr><th>Nombre</th><th>Centros que dirige</th><th>Estado</th><th>Cuenta</th><th /></tr></thead>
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
                <td data-label="Cuenta">
                  {d.conCuenta
                    ? <span className="chip chip--aprobada" title={d.correo ?? ''}>Con cuenta</span>
                    : d.correo
                      ? <span className="chip chip--borrador" title={d.correo}>Sin cuenta</span>
                      : <span className="chip chip--inactivo">Sin correo</span>}
                  {d.correo && <span className="sutil correo-docente">{d.correo}</span>}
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
                    {d.conCuenta
                      ? (
                        <>
                          <button type="button" className="accion accion--editar" disabled={ocupado}
                            title="Restablecer contraseña" aria-label={`Restablecer la contraseña de ${d.nombre}`}
                            onClick={() => { setAviso(null); setVentana({ modo: 'restablecer', docente: d }); }}>
                            <IconoLlave />
                          </button>
                          <button type="button" className="accion accion--desactivar" disabled={ocupado}
                            title="Quitar cuenta" aria-label={`Quitar la cuenta de ${d.nombre}`}
                            onClick={() => { setAviso(null); setVentana({ modo: 'quitar-cuenta', docente: d }); }}>
                            <IconoQuitarCuenta />
                          </button>
                        </>
                      ) : (
                        <button type="button" className="accion accion--editar" disabled={ocupado || !d.activo || !d.correo}
                          title={!d.correo ? 'Crear cuenta (primero agrega su correo con Editar)' : !d.activo ? 'Crear cuenta (solo docentes activos)' : 'Crear cuenta'}
                          aria-label={`Crear la cuenta de ${d.nombre}`} onClick={() => pedirCrearCuenta(d)}>
                          <IconoCrearCuenta />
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
              <tr><td colSpan={5} className="vacio">{!lista && !errorCarga ? 'Cargando los docentes…' : 'No hay docentes con estos filtros.'}</td></tr>
            )}
          </tbody>
        </table>
        <Paginacion pagina={pagina} nombre="docentes" singular="docente" onCambiar={setNumeroPagina} />
      </div>

      {ventana && (ventana.modo === 'agregar' || ventana.modo === 'editar') && (
        <FormularioDocente
          titulo={ventana.modo === 'agregar' ? 'Agregar docente' : 'Editar docente'}
          inicial={ventana.modo === 'editar' ? ventana.docente.nombre : ''}
          correoInicial={ventana.modo === 'editar' ? ventana.docente.correo ?? '' : ''}
          conCuenta={ventana.modo === 'editar' && ventana.docente.conCuenta}
          idActual={ventana.modo === 'editar' ? ventana.docente.id : null}
          lista={todos}
          onCancelar={() => setVentana(null)}
          onGuardar={guardarDocente}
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

      {ventana?.modo === 'restablecer' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-restablecer" onClick={() => setVentana(null)}>
          <div className="modal__caja tarjeta" onClick={(e) => e.stopPropagation()}>
            <h2 id="titulo-restablecer">¿Restablecer la contraseña?</h2>
            <p>Se generará una contraseña nueva para <strong>{ventana.docente.nombre}</strong> ({ventana.docente.correo}).
              {' '}La anterior dejará de funcionar.</p>
            <div className="modal__acciones">
              <button className="boton" onClick={() => setVentana(null)}>Cancelar</button>
              <button className="boton boton--primario" onClick={() => void operarCuenta(ventana.docente, 'restablecer')}>Sí, generar contraseña nueva</button>
            </div>
          </div>
        </div>
      )}

      {ventana?.modo === 'quitar-cuenta' && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-quitar" onClick={() => setVentana(null)}>
          <div className="modal__caja tarjeta" onClick={(e) => e.stopPropagation()}>
            <h2 id="titulo-quitar">¿Quitar la cuenta de {ventana.docente.nombre}?</h2>
            <p>Ya no podrá entrar a la app con {ventana.docente.correo}. El docente sigue registrado y sigue dirigiendo sus
              centros. Podrás crearle una cuenta nueva cuando quieras.</p>
            <div className="modal__acciones">
              <button className="boton" onClick={() => setVentana(null)}>Cancelar</button>
              <button className="boton boton--primario" onClick={() => void operarCuenta(ventana.docente, 'quitar')}>Sí, quitar la cuenta</button>
            </div>
          </div>
        </div>
      )}

      {tarjeta && (
        <TarjetasCuentas titulo={tarjeta.titulo} tarjetas={[tarjeta.tarjeta]} resultados={[]} tipo="docentes"
          alCerrar={() => setTarjeta(null)} />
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

function FormularioDocente({ titulo, inicial, correoInicial, conCuenta, idActual, lista, onCancelar, onGuardar }: {
  titulo: string;
  inicial: string;
  correoInicial: string;
  /** Con cuenta, el correo no se puede cambiar (la cuenta entra con ese correo). */
  conCuenta: boolean;
  idActual: number | null;
  lista: readonly Docente[];
  onCancelar: () => void;
  onGuardar: (nombre: string, correo: string) => Promise<void>;
}) {
  const [nombre, setNombre] = useState(inicial);
  const [correo, setCorreo] = useState(correoInicial);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    // Aviso previo; la capa de datos lo revisa otra vez y la base de datos decide al final.
    const motivo = errorNombreDocente(nombre, lista, idActual) ?? errorCorreoDocente(correo, lista, idActual);
    if (motivo) return setError(motivo);
    setError('');
    setGuardando(true);
    try {
      await onGuardar(nombre, correo);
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
        <label>Correo institucional (opcional)
          <input type="email" value={correo} onChange={(e) => { setCorreo(e.target.value); setError(''); }} maxLength={254}
            disabled={conCuenta} autoComplete="off" spellCheck={false} placeholder="nombre.apellido@colegio.edu.co" />
          <small className="ayuda">
            {conCuenta
              ? 'Tiene cuenta con este correo. Para cambiarlo, primero quita la cuenta.'
              : 'Con este correo el docente entra a la app para ver sus centros y sus estudiantes. Se necesita para crear su cuenta.'}
          </small>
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
