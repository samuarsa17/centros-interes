// Pantalla del DOCENTE: sus Centros de Interés del año activo y, con la propuesta APROBADA, los estudiantes
// asignados a cada uno (apellidos, nombres, grado, grupo y jornada), con descarga en Excel. Solo lectura.
// Cada centro es plegable (así la página no se alarga con varios centros); si tiene uno solo, aparece abierto.
// Pestaña «Estudiantes por grado» (13 dic 2026): cualquier grado, con el centro asignado a cada estudiante y
// descarga en Excel (una hoja por salón). También solo con la propuesta APROBADA.
// Solo usa la capa de datos (`cargarMisCentros`, `estudiantesDeGrado`); las reglas están en src/lib/misCentros.ts.

import { useEffect, useRef, useState } from 'react';
import { cargarMisCentros, estudiantesDeGrado } from '../data/misCentros';
import { GRADOS, resumenGrados, etiquetaGrado } from '../data/grados';
import {
  AVISO_ESTADO, MENSAJE_DOCENTE_INACTIVO, PENDIENTE, agruparPorSalon, libroDocente, libroGrado, nombreSalon,
  type CentroConEstudiantes, type DatosDocente, type EstudianteDeGrado,
} from '../lib/misCentros';
import type { LibroReporte } from '../lib/reportes';
import type { CodigoGrado } from '../types';
import { paginar } from '../lib/paginacion';
import { etiquetaJornada } from '../lib/textos';
import { IconoDescargar, IconoDesplegar } from './Iconos';
import { Paginacion } from './Paginacion';

const POR_PAGINA = 15;

type Pestana = 'centros' | 'grados';
const PESTANAS: { id: Pestana; texto: string }[] = [
  { id: 'centros', texto: 'Mis centros' },
  { id: 'grados', texto: 'Estudiantes por grado' },
];

export function MisCentros() {
  const [datos, setDatos] = useState<DatosDocente | null>(null);
  const [error, setError] = useState('');
  const [pestana, setPestana] = useState<Pestana>('centros');

  useEffect(() => {
    let vigente = true;
    cargarMisCentros()
      .then((d) => { if (vigente) setDatos(d); })
      .catch((e: Error) => { if (vigente) setError(e.message); });
    return () => { vigente = false; };
  }, []);

  const aviso = datos ? AVISO_ESTADO[datos.estadoPropuesta] : null;
  const aprobada = datos?.estadoPropuesta === 'aprobada';
  const total = datos?.centros.reduce((s, c) => s + c.estudiantes.length, 0) ?? 0;

  return (
    <section className="contenido">
      <header className="cabecera">
        <div>
          <p className="eyebrow">Docente líder</p>
          <h1>Mis Centros de Interés</h1>
        </div>
        {aprobada && pestana === 'centros' && datos.centros.length > 1 && (
          <DescargarExcel libro={() => libroDocente(datos.centros, new Date())} texto="Descargar todos en Excel" />
        )}
      </header>

      {error && <p className="alerta alerta--error" role="alert">{error}</p>}
      {!datos && !error && <p className="vacio">Cargando tus centros…</p>}

      {datos && !datos.activo && <p className="alerta alerta--aviso" role="status">{MENSAJE_DOCENTE_INACTIVO}</p>}

      {datos?.activo && (
        <>
          <div className="resumen resumen--tarjetas">
            <div className="resumen__tarjeta resumen__tarjeta--total"><strong>{datos.centros.length}</strong><span>centros a tu cargo</span></div>
            <div className="resumen__tarjeta resumen__tarjeta--activos"><strong>{aprobada ? total : '—'}</strong><span>estudiantes asignados</span></div>
          </div>

          {aviso && <p className="alerta alerta--aviso" role="status">{aviso}</p>}

          <div className="pestanas" role="tablist" aria-label="Secciones del docente">
            {PESTANAS.map((p) => (
              <button key={p.id} type="button" role="tab" id={`pestana-${p.id}`} aria-controls={`panel-${p.id}`}
                aria-selected={pestana === p.id} className={`pestana${pestana === p.id ? ' pestana--activa' : ''}`}
                onClick={() => setPestana(p.id)}>
                {p.texto}
              </button>
            ))}
          </div>

          <div role="tabpanel" id="panel-centros" aria-labelledby="pestana-centros" hidden={pestana !== 'centros'}>
            {datos.centros.length === 0
              ? <p className="tarjeta vacio">Todavía no tienes Centros de Interés asignados este año. Comunícate con coordinación.</p>
              : datos.centros.map((c) => (
                <TarjetaCentro key={c.id} centro={c} aprobada={aprobada} abiertoAlInicio={datos.centros.length === 1} />
              ))}
          </div>

          <div role="tabpanel" id="panel-grados" aria-labelledby="pestana-grados" hidden={pestana !== 'grados'}>
            {aprobada
              ? <EstudiantesPorGrado />
              : <p className="tarjeta vacio">Cuando coordinación apruebe la asignación, aquí podrás consultar cualquier grado y descargar en Excel el Centro de Interés de cada estudiante.</p>}
          </div>

          {aprobada && (
            <p className="ayuda">
              Estos listados contienen datos personales de menores de edad (Ley 1581 de 2012): guárdalos en un lugar seguro
              y no los compartas por canales públicos.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function TarjetaCentro({ centro: c, aprobada, abiertoAlInicio }: {
  centro: CentroConEstudiantes;
  aprobada: boolean;
  abiertoAlInicio: boolean;
}) {
  const [numeroPagina, setNumeroPagina] = useState(1);
  const [abierto, setAbierto] = useState(abiertoAlInicio);
  const pagina = paginar(c.estudiantes, numeroPagina, POR_PAGINA);
  // Solo se puede abrir cuando hay una lista que mostrar (propuesta aprobada).
  const plegable = aprobada;
  const idLista = `lista-centro-${c.id}`;
  const titulo = (
    <>
      <h2>{c.nombre}</h2>
      <p className="ayuda">{c.lineaFormacion} · {c.eje} · Grados: {resumenGrados(c.grados)}</p>
    </>
  );

  return (
    <article className="tarjeta centro-docente">
      <div className="cabecera">
        {plegable
          ? (
            <button type="button" className="centro-docente__abrir" aria-expanded={abierto} aria-controls={idLista}
              onClick={() => setAbierto((a) => !a)}>
              <span className={`centro-docente__flecha${abierto ? ' centro-docente__flecha--abierta' : ''}`}><IconoDesplegar /></span>
              <span>{titulo}</span>
            </button>
          )
          : <div>{titulo}</div>}
        <div className="acciones-centro">
          {!c.activa && <span className="chip chip--inactivo">Inactivo</span>}
          {aprobada && <span className="chip chip--aprobada">{c.estudiantes.length} estudiante{c.estudiantes.length === 1 ? '' : 's'}</span>}
          {aprobada && c.estudiantes.length > 0 && <DescargarExcel libro={() => libroDocente([c], new Date())} texto="Descargar Excel" />}
        </div>
      </div>

      {plegable && abierto && (c.estudiantes.length === 0
        ? <p className="vacio">No hay estudiantes asignados a este centro.</p>
        : (
          <div id={idLista}>
            <div className="tabla-envoltura">
              <table className="tabla">
                <thead><tr><th>N°</th><th>Apellidos</th><th>Nombres</th><th>Grado</th><th>Grupo</th><th>Jornada</th></tr></thead>
                <tbody>
                  {pagina.elementos.map((e, i) => (
                    <tr key={`${e.apellidos}-${e.nombres}-${e.grupo}-${pagina.desde + i}`}>
                      <td data-label="N°">{pagina.desde + i}</td>
                      <td data-label="Apellidos" className="tabla__principal">{e.apellidos}</td>
                      <td data-label="Nombres">{e.nombres}</td>
                      <td data-label="Grado">{etiquetaGrado(e.grado)}</td>
                      <td data-label="Grupo">{e.grupo}</td>
                      <td data-label="Jornada">{etiquetaJornada(e.jornada)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Paginacion pagina={pagina} nombre="estudiantes" singular="estudiante" onCambiar={setNumeroPagina} />
          </div>
        ))}
    </article>
  );
}

function DescargarExcel({ libro, texto }: { libro: () => LibroReporte; texto: string }) {
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState('');

  async function descargar() {
    setError('');
    setGenerando(true);
    try {
      // Se carga aquí para no descargar ExcelJS hasta que se necesite.
      const { descargarReporte } = await import('../lib/excelReportes');
      await descargarReporte(libro());
    } catch (e) {
      setError(`No se pudo generar el archivo: ${(e as Error).message}`);
    } finally {
      setGenerando(false);
    }
  }

  return (
    <>
      <button type="button" className="boton" onClick={descargar} disabled={generando}>
        <IconoDescargar /> {generando ? 'Generando…' : texto}
      </button>
      {error && <span className="alerta alerta--error" role="alert">{error}</span>}
    </>
  );
}

/** Pestaña «Estudiantes por grado»: elegir un grado, ver a sus estudiantes con el centro asignado y descargarlos. */
function EstudiantesPorGrado() {
  const [grado, setGrado] = useState<CodigoGrado | ''>('');
  const [salon, setSalon] = useState('todos');
  const [estudiantes, setEstudiantes] = useState<EstudianteDeGrado[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [numeroPagina, setNumeroPagina] = useState(1);

  // La consulta más reciente gana: si se cambia de grado mientras carga, se descarta la respuesta anterior.
  const ultima = useRef(0);

  function elegirGrado(nuevo: CodigoGrado | '') {
    setGrado(nuevo);
    setSalon('todos');
    setNumeroPagina(1);
    setError('');
    setEstudiantes(null);
    if (!nuevo) return;
    const consulta = ++ultima.current;
    setCargando(true);
    estudiantesDeGrado(nuevo)
      .then((lista) => { if (consulta === ultima.current) setEstudiantes(lista); })
      .catch((e: Error) => { if (consulta === ultima.current) setError(e.message); })
      .finally(() => { if (consulta === ultima.current) setCargando(false); });
  }

  const salones = agruparPorSalon(estudiantes ?? []);
  const visibles = salon === 'todos'
    ? salones.flatMap((s) => s.estudiantes)
    : salones.find((s) => nombreSalon(s) === salon)?.estudiantes ?? [];
  const pendientes = (estudiantes ?? []).filter((e) => e.centro === null).length;
  const pagina = paginar(visibles, numeroPagina, POR_PAGINA);

  return (
    <div className="tarjeta">
      <p className="ayuda">
        Elige un grado para ver a sus estudiantes con el Centro de Interés que les asignaron. El Excel trae una hoja por salón.
      </p>
      <div className="barra-lista">
        <div className="filtros filtros--tarjetas">
          <label>Grado
            <select value={grado} onChange={(e) => elegirGrado(e.target.value as CodigoGrado | '')}>
              <option value="">Elige un grado</option>
              {GRADOS.map((g) => <option key={g.codigo} value={g.codigo}>{g.etiqueta}</option>)}
            </select>
          </label>
          <label>Salón
            <select value={salon} disabled={salones.length === 0} onChange={(e) => { setSalon(e.target.value); setNumeroPagina(1); }}>
              <option value="todos">Todos</option>
              {salones.map((s) => <option key={nombreSalon(s)} value={nombreSalon(s)}>{nombreSalon(s)}</option>)}
            </select>
          </label>
        </div>
        {grado && estudiantes && estudiantes.length > 0 && (
          <DescargarExcel libro={() => libroGrado(grado, estudiantes, new Date())} texto={`Descargar ${etiquetaGrado(grado)} en Excel`} />
        )}
      </div>

      {error && <p className="alerta alerta--error" role="alert">{error}</p>}
      {cargando && <p className="vacio">Cargando estudiantes…</p>}
      {grado && estudiantes && estudiantes.length === 0 && <p className="vacio">No hay estudiantes cargados en {etiquetaGrado(grado)}.</p>}

      {estudiantes && estudiantes.length > 0 && (
        <>
          <p className="ayuda" role="status">
            {estudiantes.length} estudiante{estudiantes.length === 1 ? '' : 's'} en {salones.length} {salones.length === 1 ? 'salón' : 'salones'}
            {pendientes > 0 && ` · ${pendientes} pendiente${pendientes === 1 ? '' : 's'} (sin centro asignado)`}
          </p>
          <div className="tabla-envoltura">
            <table className="tabla">
              <thead><tr><th>N°</th><th>Apellidos</th><th>Nombres</th><th>Salón</th><th>Centro de interés</th></tr></thead>
              <tbody>
                {pagina.elementos.map((e, i) => (
                  <tr key={`${e.apellidos}-${e.nombres}-${e.grupo}-${e.jornada}-${pagina.desde + i}`}>
                    <td data-label="N°">{pagina.desde + i}</td>
                    <td data-label="Apellidos" className="tabla__principal">{e.apellidos}</td>
                    <td data-label="Nombres">{e.nombres}</td>
                    <td data-label="Salón">{nombreSalon(e)}</td>
                    <td data-label="Centro de interés">
                      {e.centro ?? <span className="chip chip--pendiente">{PENDIENTE}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Paginacion pagina={pagina} nombre="estudiantes" singular="estudiante" onCambiar={setNumeroPagina} />
        </>
      )}
    </div>
  );
}
