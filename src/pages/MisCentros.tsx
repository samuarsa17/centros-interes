// Pantalla del DOCENTE: sus Centros de Interés del año activo y, con la propuesta APROBADA, los estudiantes
// asignados a cada uno (apellidos, nombres, grado, grupo y jornada), con descarga en Excel. Solo lectura.
// Cada centro es plegable (así la página no se alarga con varios centros); si tiene uno solo, aparece abierto.
// Solo usa la capa de datos `cargarMisCentros`; las reglas están en src/lib/misCentros.ts.

import { useEffect, useState } from 'react';
import { cargarMisCentros } from '../data/misCentros';
import { resumenGrados, etiquetaGrado } from '../data/grados';
import {
  AVISO_ESTADO, MENSAJE_DOCENTE_INACTIVO, libroDocente, type CentroConEstudiantes, type DatosDocente,
} from '../lib/misCentros';
import { paginar } from '../lib/paginacion';
import { etiquetaJornada } from '../lib/textos';
import { IconoDescargar, IconoDesplegar } from './Iconos';
import { Paginacion } from './Paginacion';

const POR_PAGINA = 15;

export function MisCentros() {
  const [datos, setDatos] = useState<DatosDocente | null>(null);
  const [error, setError] = useState('');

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
        {aprobada && datos.centros.length > 1 && (
          <DescargarExcel centros={datos.centros} texto="Descargar todos en Excel" />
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

          {datos.centros.length === 0
            ? <p className="tarjeta vacio">Todavía no tienes Centros de Interés asignados este año. Comunícate con coordinación.</p>
            : datos.centros.map((c) => (
              <TarjetaCentro key={c.id} centro={c} aprobada={aprobada} abiertoAlInicio={datos.centros.length === 1} />
            ))}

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
          {aprobada && c.estudiantes.length > 0 && <DescargarExcel centros={[c]} texto="Descargar Excel" />}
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

function DescargarExcel({ centros, texto }: { centros: CentroConEstudiantes[]; texto: string }) {
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState('');

  async function descargar() {
    setError('');
    setGenerando(true);
    try {
      // Se carga aquí para no descargar ExcelJS hasta que se necesite.
      const { descargarReporte } = await import('../lib/excelReportes');
      await descargarReporte(libroDocente(centros, new Date()));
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
