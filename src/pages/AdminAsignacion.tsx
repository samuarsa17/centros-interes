// Asignación (coordinación): preescolar por salón → generar propuesta con el algoritmo → revisar.
// La propuesta NO se guarda todavía: queda solo en pantalla.

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { repositorio } from '../data/repositorio';
import { claveSalon, esPreescolar, etiquetaGrado } from '../data/grados';
import { asignar, type EntradaAsignacion, type MotivoPendiente, type ResultadoAsignacion } from '../lib/asignacion';
import type { AsignacionGrupo, Estudiante, Oferta, Preferencias, Salon } from '../types';

const MOTIVOS: Record<MotivoPendiente, string> = {
  sin_cupo: 'Sin cupo en sus opciones',
  sin_preferencias: 'No registró preferencias',
  sin_opciones_validas: 'Sus opciones no son válidas (centro inactivo o no autorizado)',
  preescolar_sin_asignar: 'Preescolar: falta asignar centro a su salón',
};

const JORNADAS: Record<string, string> = { 'MAÑANA': 'Mañana', TARDE: 'Tarde', 'ÚNICA': 'Única' };
const etiquetaJornada = (j: string) => JORNADAS[j] ?? j;

interface Datos {
  estudiantes: Estudiante[];
  oferta: Oferta[];
  preferencias: Record<string, Preferencias>;
  salones: AsignacionGrupo[];
}

async function cargarDatos(): Promise<Datos> {
  const [estudiantes, oferta, preferencias, salones] = await Promise.all([
    repositorio.listarEstudiantes(),
    repositorio.listarOferta(),
    repositorio.listarPreferencias(),
    repositorio.listarAsignacionesPreescolar(),
  ]);
  return { estudiantes, oferta, preferencias, salones };
}

/**
 * Convierte los datos de la app en la entrada del algoritmo.
 * El "grupo" que recibe el algoritmo incluye la jornada: así el 4A de la mañana y el 4A
 * de la tarde cuentan como salones distintos en el reparto proporcional.
 */
function prepararEntrada(d: Datos, proporcionalPorGrupo: boolean, semilla?: number): EntradaAsignacion {
  const centroPorSalon = new Map(d.salones.filter((s) => s.ofertaId !== null).map((s) => [claveSalon(s), s.ofertaId!]));
  return {
    estudiantes: d.estudiantes.map((e) => ({ codigo: e.codigo, grado: e.grado, grupo: `${e.grupo} · ${e.jornada}` })),
    ofertas: d.oferta.map((o) => ({ id: o.id, cupo: o.cupo, grados: o.grados, activa: o.estado === 'activo' })),
    preferencias: d.preferencias,
    fijadas: d.estudiantes
      .filter((e) => esPreescolar(e.grado) && centroPorSalon.has(claveSalon(e)))
      .map((e) => ({ codigo: e.codigo, ofertaId: centroPorSalon.get(claveSalon(e))! })),
    proporcionalPorGrupo,
    semilla,
  };
}

export function AdminAsignacion() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [proporcional, setProporcional] = useState(true);
  const [semillaTexto, setSemillaTexto] = useState('');
  const [resultado, setResultado] = useState<ResultadoAsignacion | null>(null);
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState('');
  const [avisoDemo, setAvisoDemo] = useState('');
  const [errorPreescolar, setErrorPreescolar] = useState('');

  useEffect(() => { cargarDatos().then(setDatos); }, []);

  const conPreferencias = useMemo(() => {
    if (!datos) return { con: 0, total: 0 };
    const participan = datos.estudiantes.filter((e) => !esPreescolar(e.grado));
    return {
      con: participan.filter((e) => (datos.preferencias[e.codigo]?.length ?? 0) > 0).length,
      total: participan.length,
    };
  }, [datos]);

  async function generarPreferenciasPrueba() {
    if (!repositorio.generarPreferenciasPrueba) return;
    const n = await repositorio.generarPreferenciasPrueba();
    setDatos(await cargarDatos());
    setResultado(null);
    setAvisoDemo(n === 0
      ? 'Todos los estudiantes ya tenían preferencias; no se generó ninguna.'
      : `Se generaron preferencias FICTICIAS para ${n} estudiantes.`);
  }

  async function cambiarCentroSalon(salon: Salon, valor: string) {
    setErrorPreescolar('');
    try {
      await repositorio.guardarAsignacionPreescolar(salon, valor === '' ? null : Number(valor));
      setDatos(await cargarDatos());
      setResultado(null); // la propuesta anterior ya no corresponde a los datos
    } catch (e) {
      // El selector vuelve solo al valor guardado, porque el estado no cambió.
      setErrorPreescolar(`${salon.grupo} (${etiquetaJornada(salon.jornada)}): ${(e as Error).message}`);
    }
  }

  async function generarPropuesta(ev: FormEvent) {
    ev.preventDefault();
    setError('');
    const texto = semillaTexto.trim();
    const semilla = texto === '' ? undefined : Number(texto);
    if (semilla !== undefined && (!Number.isInteger(semilla) || semilla < 0 || semilla > 0xffffffff)) {
      setError('La semilla debe ser un número entero entre 0 y 4294967295, o dejarse vacía.');
      return;
    }
    setGenerando(true);
    try {
      const frescos = await cargarDatos(); // datos al día (p. ej. preferencias recién guardadas)
      setDatos(frescos);
      setResultado(asignar(prepararEntrada(frescos, proporcional, semilla)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGenerando(false);
    }
  }

  if (!datos) {
    return <section className="contenido"><p className="vacio">Cargando datos…</p></section>;
  }

  return (
    <section className="contenido">
      <header className="cabecera">
        <div>
          <p className="eyebrow">Coordinación</p>
          <h1>Asignación</h1>
        </div>
      </header>

      {repositorio.generarPreferenciasPrueba && (
        <div className="demo">
          <strong>Modo demostración · datos ficticios</strong>
          <span>
            {conPreferencias.con} de {conPreferencias.total} estudiantes (sin contar preescolar) tienen preferencias.
            Para probar el sorteo puedes generar preferencias aleatorias de prueba para quienes no tengan.
          </span>
          <div>
            <button className="boton" onClick={generarPreferenciasPrueba}>Generar preferencias de prueba</button>
          </div>
          {avisoDemo && <span role="status">{avisoDemo}</span>}
        </div>
      )}

      <Preescolar datos={datos} error={errorPreescolar} onCambiar={cambiarCentroSalon} />

      <form className="tarjeta propuesta" onSubmit={generarPropuesta}>
        <h2>Propuesta de asignación</h2>
        <p className="ayuda">
          Se resuelven primero todas las 1.ª opciones, luego las 2.ª y luego las 3.ª. Si un centro tiene más
          solicitudes que cupos libres, se sortean. La propuesta todavía no se guarda.
        </p>
        <div className="propuesta__controles">
          <label className="casilla">
            <input type="checkbox" checked={proporcional} onChange={(e) => setProporcional(e.target.checked)} />
            Reparto proporcional por salón
          </label>
          <label>Semilla <small className="sutil">(opcional, para repetir un sorteo)</small>
            <input inputMode="numeric" value={semillaTexto} onChange={(e) => setSemillaTexto(e.target.value)} placeholder="Al azar" />
          </label>
          <button className="boton boton--primario" disabled={generando}>
            {generando ? 'Generando…' : 'Generar propuesta'}
          </button>
        </div>
        {error && <p className="alerta alerta--error" role="alert">{error}</p>}
      </form>

      {resultado && <Resultado resultado={resultado} datos={datos} />}
    </section>
  );
}

function Preescolar({ datos, error, onCambiar }: {
  datos: Datos; error: string; onCambiar: (s: Salon, valor: string) => void;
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
        estudiantes del salón quedan asignados y esos cupos se descuentan antes del sorteo.
      </p>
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

function Resultado({ resultado, datos }: { resultado: ResultadoAsignacion; datos: Datos }) {
  const { resumen } = resultado;
  const ofertaPorId = new Map(datos.oferta.map((o) => [o.id, o]));
  const estudiantePorCodigo = new Map(datos.estudiantes.map((e) => [e.codigo, e]));
  // Centros activos, y también cualquier otro que haya recibido estudiantes.
  const centros = resultado.ocupacion.filter((c) => ofertaPorId.get(c.ofertaId)?.estado === 'activo' || c.ocupados > 0);

  return (
    <>
      <div className="tarjeta">
        <h2>Resultado</h2>
        <p className="semilla">
          Semilla usada: <code>{resultado.semilla}</code> · Reparto proporcional por salón:{' '}
          <strong>{resultado.proporcionalPorGrupo ? 'sí' : 'no'}</strong>
        </p>
        <p className="ayuda">Anota la semilla: con los mismos datos y la misma semilla se obtiene exactamente el mismo resultado.</p>
        <div className="resumen">
          <div><strong>{resumen.primeraOpcion}</strong><span>1.ª opción</span></div>
          <div><strong>{resumen.segundaOpcion}</strong><span>2.ª opción</span></div>
          <div><strong>{resumen.terceraOpcion}</strong><span>3.ª opción</span></div>
          <div><strong>{resumen.fijadas}</strong><span>preescolar (asignado por salón)</span></div>
          <div className={resumen.pendientes > 0 ? 'resumen--aviso' : ''}><strong>{resumen.pendientes}</strong><span>pendientes</span></div>
          <div><strong>{resumen.total}</strong><span>estudiantes en total</span></div>
        </div>
        {resultado.advertencias.length > 0 && (
          <div className="alerta alerta--aviso" role="status">
            <strong>Para revisar:</strong>
            <ul>{resultado.advertencias.map((a) => <li key={a}>{a}</li>)}</ul>
          </div>
        )}
      </div>

      <div className="tarjeta">
        <h2>Ocupación por centro</h2>
        <div className="tabla-envoltura">
          <table className="tabla">
            <thead><tr><th>Centro de Interés</th><th>Docente líder</th><th>Ocupados / cupo</th><th>Estado</th></tr></thead>
            <tbody>
              {centros.map((c) => {
                const o = ofertaPorId.get(c.ofertaId)!;
                const lleno = c.libres === 0;
                return (
                  <tr key={c.ofertaId} className={lleno ? 'fila--llena' : ''}>
                    <td data-label="Centro" className="tabla__principal">{o.nombre}</td>
                    <td data-label="Docente">{o.docente ?? <em className="sutil">Sin asignar</em>}</td>
                    <td data-label="Ocupados">{c.ocupados} / {c.cupo}</td>
                    <td data-label="Estado">
                      {lleno ? <span className="chip chip--lleno">Lleno</span> : <span className="sutil">{c.libres} libres</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="tarjeta">
        <h2>Estudiantes pendientes ({resultado.pendientes.length})</h2>
        {resultado.pendientes.length === 0 ? (
          <p className="vacio">No hay estudiantes pendientes.</p>
        ) : (
          <div className="tabla-envoltura">
            <table className="tabla">
              <thead><tr><th>Código</th><th>Estudiante</th><th>Grado</th><th>Grupo</th><th>Jornada</th><th>Motivo</th></tr></thead>
              <tbody>
                {resultado.pendientes.map((p) => {
                  const e = estudiantePorCodigo.get(p.codigo)!;
                  return (
                    <tr key={p.codigo}>
                      <td data-label="Código">{p.codigo}</td>
                      <td data-label="Estudiante" className="tabla__principal">{e.apellidos} {e.nombres}</td>
                      <td data-label="Grado">{etiquetaGrado(e.grado)}</td>
                      <td data-label="Grupo">{e.grupo}</td>
                      <td data-label="Jornada">{etiquetaJornada(e.jornada)}</td>
                      <td data-label="Motivo">{MOTIVOS[p.motivo]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
