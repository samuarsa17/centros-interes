// Estudiantes de coordinación: fechas de inscripción, importación desde Excel, lista por salón,
// creación de cuentas (con tarjetas imprimibles) y restablecimiento de contraseñas.
// Solo usa las capas de datos `estudiantes` e `inscripcion` (esta última, dentro de SeccionInscripcion).

import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { estudiantes, type RepositorioEstudiantes, type ResultadoGuardado } from '../data/estudiantes';
import { fechasInscripcion, type FechasCoordinacion } from '../data/inscripcion';
import { inscritos, type Inscrito, type LecturaInscritos } from '../data/inscritos';
import { GRADOS, esPreescolar, etiquetaGrado } from '../data/grados';
import { descargarPlantilla, leerExcelEstudiantes, type ResultadoImportacion } from '../lib/excel';
import {
  agruparPorSalon, armarTarjetas, crearEnLotes, descripcionSalon, type Tarjeta,
} from '../lib/creacionCuentas';
import { paginar } from '../lib/paginacion';
import { IconoAgregar, IconoDescargar, IconoLlave, IconoSubir } from './Iconos';
import { Paginacion } from './Paginacion';
import { SeccionInscripcion } from './SeccionInscripcion';
import { TarjetasCuentas } from './TarjetasCuentas';
import type { Estudiante, EstudianteRegistrado, ResultadoCuenta } from '../types';

interface VistaTarjetas {
  titulo: string;
  tarjetas: Tarjeta[];
  resultados: ResultadoCuenta[];
  pendientes?: number;
  error?: string;
}

type Aviso = { tipo: 'exito' | 'error' | 'aviso'; texto: string };

type Pestana = 'salones' | 'importar' | 'inscripcion';
const PESTANAS: { id: Pestana; titulo: string }[] = [
  { id: 'salones', titulo: 'Salones y cuentas' },
  { id: 'importar', titulo: 'Importar Excel' },
  { id: 'inscripcion', titulo: 'Inscripción' },
];
const SALONES_POR_PAGINA = 10;
/** Cada cuánto se vuelve a leer lo que guardaron los estudiantes. */
const ACTUALIZAR_CADA_MS = 30_000;

/** Por defecto usa Supabase; las pruebas le pasan clases en memoria que cumplen las mismas interfaces. */
export function AdminImportar({ fuente = estudiantes, fuenteInscritos = inscritos, fuenteFechas = fechasInscripcion }: {
  fuente?: RepositorioEstudiantes;
  fuenteInscritos?: LecturaInscritos;
  fuenteFechas?: FechasCoordinacion;
}) {
  const [lista, setLista] = useState<EstudianteRegistrado[]>([]);
  const [errorCarga, setErrorCarga] = useState('');
  /** null = todavía no se ha podido leer (no confundir con "nadie ha elegido"). */
  const [centros, setCentros] = useState<ReadonlyMap<string, Inscrito> | null>(null);
  const [errorCentros, setErrorCentros] = useState('');
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null);
  const [archivo, setArchivo] = useState('');
  const [leyendo, setLeyendo] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [guardado, setGuardado] = useState<ResultadoGuardado | null>(null);
  const [ocupado, setOcupado] = useState('');
  const [aRestablecer, setARestablecer] = useState<EstudianteRegistrado | null>(null);
  const [vistaTarjetas, setVistaTarjetas] = useState<VistaTarjetas | null>(null);
  const [pestana, setPestana] = useState<Pestana>('salones');
  const [grado, setGrado] = useState('todos');
  const [numeroPagina, setNumeroPagina] = useState(1);

  const recargar = useCallback(async () => {
    try {
      setLista(await fuente.listar());
      setErrorCarga('');
    } catch (err) {
      setErrorCarga((err as Error).message);
    }
  }, [fuente]);

  // Carga inicial (después de cada operación se usa recargar()).
  useEffect(() => {
    let vigente = true;
    fuente.listar()
      .then((l) => { if (vigente) setLista(l); })
      .catch((err: Error) => { if (vigente) setErrorCarga(err.message); });
    return () => { vigente = false; };
  }, [fuente]);

  // Lo que guardan los estudiantes aparece solo, sin recargar la página.
  useEffect(() => {
    let vigente = true;
    const consulta = { enCurso: false };
    async function leer() {
      if (consulta.enCurso || document.hidden) return;
      consulta.enCurso = true;
      try {
        const m = await fuenteInscritos.listar();
        if (vigente) { setCentros(m); setErrorCentros(''); }
      } catch {
        if (vigente) setErrorCentros('No se pudieron actualizar los centros de los estudiantes. Se intentará de nuevo en 30 segundos.');
      } finally {
        consulta.enCurso = false;
      }
    }
    void leer();
    const reloj = setInterval(leer, ACTUALIZAR_CADA_MS);
    document.addEventListener('visibilitychange', leer);
    return () => { vigente = false; clearInterval(reloj); document.removeEventListener('visibilitychange', leer); };
  }, [fuenteInscritos]);

  const salones = useMemo(() => agruparPorSalon(lista), [lista]);
  const porId = useMemo(() => new Map(lista.map((e) => [e.id, e])), [lista]);
  const todosSinCuenta = useMemo(() => salones.flatMap((s) => s.sinCuenta), [salones]);

  async function alSeleccionar(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo
    if (!f) return;
    setAviso(null); setGuardado(null); setResultado(null); setArchivo(f.name); setLeyendo(true);
    try {
      // Los códigos del año activo, en mayúsculas como los deja el Excel, para marcar repetidos.
      setResultado(await leerExcelEstudiantes(f, new Set(lista.map((x) => x.codigo.toUpperCase()))));
    } catch {
      setAviso({ tipo: 'error', texto: 'No se pudo leer el archivo. Verifica que sea un Excel (.xlsx).' });
    } finally {
      setLeyendo(false);
    }
  }

  async function confirmar() {
    if (!resultado) return;
    setOcupado('Guardando estudiantes…');
    try {
      const g = await fuente.importar(resultado.validos);
      setResultado(null);
      setGuardado(g);
      setAviso({
        tipo: g.repetidos.length ? 'aviso' : 'exito',
        texto: `Se importaron ${g.insertados} estudiantes.` + (g.repetidos.length ? ` ${g.repetidos.length} no se guardaron porque su código ya estaba cargado.` : ''),
      });
    } catch (err) {
      setAviso({ tipo: 'error', texto: (err as Error).message });
    } finally {
      setOcupado('');
      await recargar();
    }
  }

  async function crearCuentas(ids: number[], titulo: string) {
    if (ids.length === 0) return;
    setAviso(null);
    const r = await crearEnLotes(
      ids,
      (lote) => fuente.crearCuentas(lote),
      (i, n) => setOcupado(n > 1 ? `Creando cuentas: lote ${i} de ${n}…` : 'Creando cuentas…'),
    );
    setOcupado('');
    // Las tarjetas se arman con la lista ANTERIOR (tiene grado y jornada); luego se recarga.
    setVistaTarjetas({
      titulo, tarjetas: armarTarjetas(r.resultados, porId), resultados: r.resultados,
      pendientes: r.pendientes.length, error: r.error,
    });
    await recargar();
  }

  async function restablecer(e: EstudianteRegistrado) {
    setARestablecer(null);
    setAviso(null);
    setOcupado('Restableciendo contraseña…');
    try {
      const r = await fuente.restablecerContrasena(e.id);
      setVistaTarjetas({ titulo: `Contraseña nueva de ${e.nombres} ${e.apellidos}`, tarjetas: armarTarjetas([r], porId), resultados: [] });
    } catch (err) {
      setAviso({ tipo: 'error', texto: (err as Error).message });
    } finally {
      setOcupado('');
    }
  }

  const porGrado = GRADOS.map((g) => ({ ...g, n: lista.filter((e) => e.grado === g.codigo).length })).filter((g) => g.n > 0);
  const conCuenta = lista.filter((e) => e.conCuenta).length;
  const salonesFiltrados = grado === 'todos' ? salones : salones.filter((s) => s.salon.grado === grado);
  const pagina = paginar(salonesFiltrados, numeroPagina, SALONES_POR_PAGINA);

  return (
    <section className="contenido">
      <header className="cabecera">
        <div>
          <p className="eyebrow">Coordinación</p>
          <h1>Estudiantes y cuentas</h1>
        </div>
      </header>

      <div className="resumen resumen--tarjetas">
        <div className="resumen__tarjeta resumen__tarjeta--total"><strong>{lista.length}</strong><span>estudiantes cargados</span></div>
        <div className="resumen__tarjeta resumen__tarjeta--activos"><strong>{conCuenta}</strong><span>con cuenta</span></div>
        <div className="resumen__tarjeta resumen__tarjeta--aviso"><strong>{todosSinCuenta.length}</strong><span>sin cuenta</span></div>
      </div>

      {errorCarga && <p className="alerta alerta--error" role="alert">{errorCarga}</p>}
      {errorCentros && <p className="alerta alerta--error" role="alert">{errorCentros}</p>}
      {aviso && <p className={`alerta alerta--${aviso.tipo}`} role="status">{aviso.texto}</p>}
      {ocupado && <p className="alerta alerta--aviso" role="status">{ocupado}</p>}

      {/* Pestañas: se ve una sección a la vez. Las tres quedan montadas (solo se ocultan), así no se pierde
          lo que se estaba escribiendo al cambiar de pestaña. */}
      <div className="pestanas" role="tablist" aria-label="Secciones de estudiantes">
        {PESTANAS.map((p) => (
          <button key={p.id} type="button" role="tab" id={`pestana-${p.id}`} aria-controls={`panel-${p.id}`}
            aria-selected={pestana === p.id} className={`pestana${pestana === p.id ? ' pestana--activa' : ''}`}
            onClick={() => setPestana(p.id)}>
            {p.titulo}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="panel-inscripcion" aria-labelledby="pestana-inscripcion" hidden={pestana !== 'inscripcion'}>
        <SeccionInscripcion fuente={fuenteFechas} />
      </div>

      <div role="tabpanel" id="panel-importar" aria-labelledby="pestana-importar" hidden={pestana !== 'importar'}>
      <div className="tarjeta pasos">
        <ol>
          <li>Descarga la plantilla o usa tu Excel con las columnas <strong>APELLIDOS, NOMBRES, CÓDIGO INSTITUCIONAL, GRADO, GRUPO y JORNADA</strong>.</li>
          <li>Selecciona el archivo. La aplicación revisa cada fila antes de guardar.</li>
          <li>Revisa el resultado y confirma. Las filas con errores no se importan.</li>
        </ol>
        <div className="pasos__botones">
          <button type="button" className="boton" onClick={() => descargarPlantilla()}><IconoDescargar /> Descargar plantilla</button>
          <label className={`boton boton--primario cargar${errorCarga || ocupado ? ' boton--desactivado' : ''}`}>
            <IconoSubir /> {leyendo ? 'Leyendo…' : 'Seleccionar archivo Excel'}
            <input type="file" accept=".xlsx" onChange={alSeleccionar} hidden disabled={!!errorCarga || !!ocupado} />
          </label>
        </div>
        {guardado && guardado.repetidos.length > 0 && (
          <details open className="errores">
            <summary>No guardados ({guardado.repetidos.length})</summary>
            <ul>{guardado.repetidos.map((r) => <li key={r.codigo}><strong>{r.codigo}</strong>: {r.motivo}</li>)}</ul>
          </details>
        )}
      </div>

      {resultado && (
        <div className="tarjeta">
          <h2>Revisión de «{archivo}»</h2>
          {resultado.columnasFaltantes.length > 0 ? (
            <p className="alerta alerta--error">
              No encontramos estas columnas: <strong>{resultado.columnasFaltantes.join(', ')}</strong>.
              Revisa los encabezados o usa la plantilla.
            </p>
          ) : (
            <>
              <div className="resumen">
                <div><strong>{resultado.validos.length}</strong><span>filas correctas</span></div>
                <div className={resultado.conError.length ? 'resumen--error' : ''}>
                  <strong>{resultado.conError.length}</strong><span>filas con errores</span>
                </div>
              </div>

              {resultado.conError.length > 0 && (
                <details open className="errores">
                  <summary>Filas con errores (no se importarán)</summary>
                  <ul>
                    {resultado.conError.map((f) => (
                      <li key={f.fila}><strong>Fila {f.fila}</strong> {f.datos.apellidos} {f.datos.nombres}: {f.errores.join('; ')}</li>
                    ))}
                  </ul>
                </details>
              )}

              {resultado.validos.length > 0 && (
                <>
                  <TablaRevision datos={resultado.validos.slice(0, 50)} />
                  {resultado.validos.length > 50 && <p className="ayuda">Mostrando 50 de {resultado.validos.length}.</p>}
                  <div className="modal__acciones">
                    <button className="boton" onClick={() => setResultado(null)} disabled={!!ocupado}>Cancelar</button>
                    <button className="boton boton--primario" onClick={confirmar} disabled={!!ocupado}>
                      {ocupado || `Importar ${resultado.validos.length} estudiantes`}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
      </div>

      <div role="tabpanel" id="panel-salones" aria-labelledby="pestana-salones" hidden={pestana !== 'salones'}>
      <div className="barra-lista">
        <div className="filtros filtros--tarjetas">
          <label>Grado
            <select value={grado} onChange={(e) => { setGrado(e.target.value); setNumeroPagina(1); }}>
              <option value="todos">Todos ({lista.length})</option>
              {porGrado.map((g) => <option key={g.codigo} value={g.codigo}>{g.etiqueta} ({g.n})</option>)}
            </select>
          </label>
        </div>
        <button type="button" className="boton boton--primario barra-lista__agregar" disabled={todosSinCuenta.length === 0 || !!ocupado}
          onClick={() => crearCuentas(todosSinCuenta, 'Cuentas creadas (todos los salones)')}>
          <IconoAgregar /> Crear cuentas a todos los que no tienen ({todosSinCuenta.length})
        </button>
      </div>

      <div className="tarjeta">
        <p className="ayuda">Abre un salón para ver sus estudiantes. Preescolar no necesita cuenta: no se cuenta en «sin cuenta».
          Los centros elegidos se actualizan solos cada 30 segundos.</p>
        {pagina.total === 0 && (
          <p className="vacio">{lista.length === 0 && !errorCarga ? 'Todavía no hay estudiantes cargados. Usa la pestaña «Importar Excel».' : 'No hay salones con este filtro.'}</p>
        )}

        {pagina.elementos.map((s) => (
          <details key={s.clave} className="salon">
            <summary>
              <strong>{descripcionSalon(s.salon)}</strong>
              <span className="sutil"> — {s.estudiantes.length} estudiantes
                {esPreescolar(s.salon.grado) ? ' · preescolar (no necesita cuenta)' : ` · ${s.sinCuenta.length} sin cuenta${textoEleccion(s.estudiantes, centros)}`}</span>
            </summary>
            {s.sinCuenta.length > 0 && (
              <div className="salon__acciones">
                <button className="boton boton--primario" disabled={!!ocupado}
                  onClick={() => crearCuentas(s.sinCuenta, `Cuentas creadas · ${descripcionSalon(s.salon)}`)}>
                  <IconoAgregar /> Crear cuentas ({s.sinCuenta.length})
                </button>
              </div>
            )}
            <TablaSalon datos={s.estudiantes} centros={centros} ocupado={!!ocupado} alRestablecer={setARestablecer} />
          </details>
        ))}
        <Paginacion pagina={pagina} nombre="salones" singular="salón" onCambiar={setNumeroPagina} />
      </div>
      </div>

      {aRestablecer && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-restablecer" onClick={() => setARestablecer(null)}>
          <div className="modal__caja tarjeta" onClick={(e) => e.stopPropagation()}>
            <h2 id="titulo-restablecer">¿Restablecer la contraseña?</h2>
            <p>Se generará una contraseña nueva para <strong>{aRestablecer.nombres} {aRestablecer.apellidos}</strong>{' '}
              ({aRestablecer.codigo}). La anterior dejará de funcionar.</p>
            <div className="modal__acciones">
              <button className="boton" onClick={() => setARestablecer(null)}>Cancelar</button>
              <button className="boton boton--primario" onClick={() => restablecer(aRestablecer)}>Sí, generar contraseña nueva</button>
            </div>
          </div>
        </div>
      )}

      {vistaTarjetas && <TarjetasCuentas {...vistaTarjetas} alCerrar={() => setVistaTarjetas(null)} />}
    </section>
  );
}

function marcaCuenta(e: EstudianteRegistrado) {
  if (!e.activo) return <span className="chip chip--inactivo">Inactivo</span>;
  if (esPreescolar(e.grado)) return <span className="chip chip--inactivo">No necesita</span>;
  return e.conCuenta
    ? <span className="chip chip--aprobada">Con cuenta</span>
    : <span className="chip chip--pendiente">Sin cuenta</span>;
}

/** " · 12 de 30 ya eligieron" (solo los activos). */
function textoEleccion(datos: EstudianteRegistrado[], centros: ReadonlyMap<string, Inscrito> | null) {
  if (!centros) return '';
  const activos = datos.filter((e) => e.activo);
  const n = activos.filter((e) => (centros.get(e.codigo)?.opciones.length ?? 0) > 0).length;
  return ` · ${n} de ${activos.length} ya eligieron`;
}

function centrosElegidos(e: EstudianteRegistrado, centros: ReadonlyMap<string, Inscrito> | null) {
  if (esPreescolar(e.grado)) return <span className="sutil">No elige</span>;
  if (!centros) return <span className="sutil">—</span>;
  const opciones = centros.get(e.codigo)?.opciones ?? [];
  if (opciones.length === 0) return <span className="sutil">Aún no elige</span>;
  return <ol className="preferencias preferencias--tabla">{opciones.map((nombre, i) => <li key={i}>{nombre}</li>)}</ol>;
}

function centroAsignado(e: EstudianteRegistrado, centros: ReadonlyMap<string, Inscrito> | null) {
  if (!centros) return <span className="sutil">—</span>;
  const a = centros.get(e.codigo)?.asignacion;
  if (!a) return <span className="sutil">Sin asignar todavía</span>;
  if (a.centro === null) return <span className="chip chip--pendiente">Pendiente</span>;
  return (
    <span className="centro-asignado">
      {a.centro}
      <span className={`chip chip--${a.estado}`}>{a.estado === 'aprobada' ? 'Aprobada' : 'Borrador'}</span>
    </span>
  );
}

function TablaSalon({ datos, centros, ocupado, alRestablecer }: {
  datos: EstudianteRegistrado[]; centros: ReadonlyMap<string, Inscrito> | null; ocupado: boolean; alRestablecer: (e: EstudianteRegistrado) => void;
}) {
  return (
    <div className="tabla-envoltura">
      <table className="tabla">
        <thead><tr><th>Código</th><th>Apellidos</th><th>Nombres</th><th>Cuenta</th><th>Centros que eligió</th><th>Centro asignado</th><th></th></tr></thead>
        <tbody>
          {datos.map((e) => (
            <tr key={e.id}>
              <td data-label="Código">{e.codigo}</td>
              <td data-label="Apellidos" className="tabla__principal">{e.apellidos}</td>
              <td data-label="Nombres">{e.nombres}</td>
              <td data-label="Cuenta">{marcaCuenta(e)}</td>
              <td data-label="Eligió">{centrosElegidos(e, centros)}</td>
              <td data-label="Asignado">{centroAsignado(e, centros)}</td>
              <td>
                {e.conCuenta && (
                  <div className="acciones">
                    <button type="button" className="accion accion--editar" disabled={ocupado} onClick={() => alRestablecer(e)}
                      title="Restablecer contraseña" aria-label={`Restablecer la contraseña de ${e.nombres} ${e.apellidos}`}>
                      <IconoLlave />
                    </button>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TablaRevision({ datos }: { datos: Estudiante[] }) {
  return (
    <div className="tabla-envoltura">
      <table className="tabla">
        <thead><tr><th>Código</th><th>Apellidos</th><th>Nombres</th><th>Grado</th><th>Grupo</th><th>Jornada</th></tr></thead>
        <tbody>
          {datos.map((e) => (
            <tr key={e.codigo}>
              <td data-label="Código">{e.codigo}</td>
              <td data-label="Apellidos" className="tabla__principal">{e.apellidos}</td>
              <td data-label="Nombres">{e.nombres}</td>
              <td data-label="Grado">{etiquetaGrado(e.grado)}</td>
              <td data-label="Grupo">{e.grupo}</td>
              <td data-label="Jornada">{e.jornada}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
