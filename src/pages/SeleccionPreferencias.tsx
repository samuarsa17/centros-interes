// Formulario de selección: el estudiante elige 3 Centros de Interés en orden de preferencia.
// Solo ve los centros autorizados para su grado y NUNCA ve al docente líder.
// Si la inscripción no está abierta, ve su oferta y sus preferencias guardadas, pero no puede cambiarlas.
// Todo pasa por la capa de datos `fuente` (la interfaz InscripcionEstudiante): en la app es la clase de Supabase y en
// las pruebas una clase en memoria; la pantalla no sabe cuál recibe.

import { useEffect, useState } from 'react';
import type { InscripcionEstudiante } from '../data/inscripcion';
import { esPreescolar, etiquetaGrado } from '../data/grados';
import { estadoInscripcion, textoEstado, type FechasInscripcion } from '../lib/inscripcion';
import type { Estudiante, OfertaPublica, Preferencias } from '../types';
import { IconoAbajo, IconoArriba, IconoQuitar } from './Iconos';

const ORDINAL = ['1.ª opción', '2.ª opción', '3.ª opción'];
/** Cada cuánto se vuelven a leer las fechas y se recalcula el estado de la inscripción. */
const REVISION_MS = 30_000;

interface Datos {
  estudiante: Estudiante;
  oferta: OfertaPublica[];
}

export function SeleccionPreferencias({ fuente }: { fuente: InscripcionEstudiante }) {
  // undefined = cargando · null = la cuenta no está vinculada a un estudiante
  const [datos, setDatos] = useState<Datos | null | undefined>(undefined);
  const [errorCarga, setErrorCarga] = useState('');
  const [fechas, setFechas] = useState<FechasInscripcion>({ abre: null, cierra: null });
  const [ahora, setAhora] = useState(() => new Date());
  const [elegidas, setElegidas] = useState<Preferencias>([]);
  const [guardadas, setGuardadas] = useState<Preferencias>([]);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);

  // Carga inicial: su fila, su oferta, sus preferencias y las fechas.
  useEffect(() => {
    let vigente = true;
    Promise.all([fuente.miEstudiante(), fuente.miOferta(), fuente.misPreferencias(), fuente.misFechas()])
      .then(([estudiante, oferta, preferencias, f]) => {
        if (!vigente) return;
        setDatos(estudiante ? { estudiante, oferta } : null);
        setElegidas(preferencias);
        setGuardadas(preferencias);
        setFechas(f);
        setAhora(new Date());
      })
      .catch((err: Error) => { if (vigente) setErrorCarga(err.message); });
    return () => { vigente = false; };
  }, [fuente]);

  // Cada 30 s: vuelve a leer las fechas (coordinación pudo cambiarlas) y recalcula el estado.
  useEffect(() => {
    let vigente = true;
    const id = setInterval(() => {
      setAhora(new Date());
      fuente.misFechas()
        .then((f) => { if (vigente) setFechas(f); })
        .catch((e: unknown) => {
          // Sin conexión: se conservan las fechas anteriores y se reintenta en la siguiente revisión.
          console.warn('No se pudieron releer las fechas de inscripción:', e);
        });
    }, REVISION_MS);
    return () => { vigente = false; clearInterval(id); };
  }, [fuente]);

  if (errorCarga) return <section className="contenido"><p className="alerta alerta--error" role="alert">{errorCarga}</p></section>;
  if (datos === undefined) return <section className="contenido"><p className="ayuda">Cargando tus datos…</p></section>;
  if (datos === null) {
    return (
      <section className="contenido">
        <p className="alerta alerta--aviso">Tu cuenta no está vinculada a un estudiante. Comunícate con coordinación.</p>
      </section>
    );
  }

  const { estudiante, oferta } = datos;
  const salon = [
    `Grado ${etiquetaGrado(estudiante.grado)}`,
    estudiante.grupo && `Grupo ${estudiante.grupo}`,
    estudiante.jornada && `Jornada ${estudiante.jornada.toLowerCase()}`,
  ].filter(Boolean).join(' · ');
  const encabezado = (
    <header className="saludo">
      <p className="eyebrow">{salon}</p>
      <h1>Hola, {estudiante.nombres}</h1>
    </header>
  );

  // Regla especial de preescolar: no hay selección individual.
  if (esPreescolar(estudiante.grado)) {
    return (
      <section className="contenido">
        {encabezado}
        <div className="tarjeta tarjeta--nota">
          <h2>Tu Centro de Interés lo asigna tu docente</h2>
          <p>En preescolar, las docentes titulares eligen un mismo Centro de Interés para todo el grupo.
            No necesitas hacer ninguna selección.</p>
        </div>
      </section>
    );
  }

  const abierta = estadoInscripcion(fechas, ahora) === 'abierta';
  // Con la inscripción cerrada se muestra lo que quedó guardado, no lo que estaba a medio cambiar.
  const mostradas = abierta ? elegidas : guardadas;
  const necesarias = Math.min(3, oferta.length);
  const completo = elegidas.length === necesarias;
  const sinCambios = completo && elegidas.join() === guardadas.join();
  const nombreDe = (id: number) => oferta.find((o) => o.id === id)?.nombre ?? '';

  function alternar(id: number) {
    setMensaje(null);
    setElegidas((act) => act.includes(id) ? act.filter((x) => x !== id) : act.length < necesarias ? [...act, id] : act);
  }
  function mover(indice: number, delta: -1 | 1) {
    setMensaje(null);
    setElegidas((act) => {
      const copia = [...act];
      const destino = indice + delta;
      [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
      return copia;
    });
  }
  async function guardar() {
    setGuardando(true);
    try {
      await fuente.guardarMisPreferencias(elegidas);
      setGuardadas(elegidas);
      setMensaje({ tipo: 'exito', texto: '¡Listo! Tus preferencias quedaron registradas. Puedes cambiarlas mientras la inscripción esté abierta.' });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: (err as Error).message });
      // Por si la rechazó porque la inscripción cerró: se actualiza el estado.
      fuente.misFechas().then(setFechas).catch((e: unknown) => {
        // Si tampoco se pueden releer (p. ej. sin internet), se conservan las fechas anteriores: el estudiante ya ve
        // el mensaje de error de arriba y la revisión de cada 30 s lo vuelve a intentar.
        console.warn('No se pudieron releer las fechas de inscripción:', e);
      });
      setAhora(new Date());
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="contenido">
      {encabezado}
      <p className={`alerta alerta--${abierta ? 'exito' : 'aviso'}`} role="status">
        <strong>{textoEstado(fechas, ahora)}</strong>
        {!abierta && <><br />No puedes cambiar tus preferencias porque la inscripción no está abierta.</>}
      </p>
      {abierta ? (
        <p className="instruccion">
          Toca los Centros de Interés en el orden en que te gustan: el primero que toques será tu <strong>1.ª opción</strong>.
          {oferta.length === 3 && ' En tu grado hay tres centros: ordénalos todos.'}
        </p>
      ) : (
        <p className="instruccion">
          {guardadas.length > 0 ? 'Estas son las preferencias que registraste:' : 'No registraste preferencias.'}
        </p>
      )}

      <div className="seleccion">
        <ol className="ranking tarjeta" aria-label="Tus opciones en orden">
          {Array.from({ length: necesarias }, (_, i) => {
            const id = mostradas[i];
            return (
              <li key={i} className={id ? 'ranking__item ranking__item--lleno' : 'ranking__item'}>
                <span className="ranking__numero">{i + 1}</span>
                <span className="ranking__texto">
                  <small>{ORDINAL[i]}</small>
                  {id ? nombreDe(id) : <em>Sin elegir</em>}
                </span>
                {id && abierta && (
                  <span className="ranking__acciones">
                    <button type="button" className="ranking__boton" aria-label="Subir" title="Subir"
                      disabled={i === 0 || guardando} onClick={() => mover(i, -1)}><IconoArriba /></button>
                    <button type="button" className="ranking__boton" aria-label="Bajar" title="Bajar"
                      disabled={i === elegidas.length - 1 || guardando} onClick={() => mover(i, 1)}><IconoAbajo /></button>
                    <button type="button" className="ranking__boton ranking__boton--quitar" aria-label="Quitar" title="Quitar"
                      disabled={guardando} onClick={() => alternar(id)}><IconoQuitar /></button>
                  </span>
                )}
              </li>
            );
          })}
          {/* En celular, con opciones elegidas, el pie (mensaje + Guardar) queda fijo abajo para tenerlo siempre a mano. */}
          <li className={abierta && elegidas.length > 0 ? 'ranking__pie ranking__pie--fijo' : 'ranking__pie'}>
            {mensaje && <p className={`alerta alerta--${mensaje.tipo}`} role="status">{mensaje.texto}</p>}
            {abierta && (
              <button className="boton boton--primario" disabled={!completo || sinCambios || guardando} onClick={guardar}>
                {guardando ? 'Guardando…' : sinCambios ? 'Preferencias guardadas' : 'Guardar mis preferencias'}
              </button>
            )}
          </li>
        </ol>

        <div className={abierta ? 'opciones' : 'opciones opciones--lectura'}>
          {oferta.length === 0 && <p className="tarjeta vacio">Aún no hay Centros de Interés habilitados para tu grado.</p>}
          {oferta.map((o) => {
            const posicion = mostradas.indexOf(o.id);
            const lleno = posicion < 0 && mostradas.length >= necesarias;
            return (
              <button key={o.id} type="button" disabled={!abierta || lleno || guardando} onClick={() => alternar(o.id)}
                className={posicion >= 0 ? 'centro centro--elegido' : 'centro'} aria-pressed={posicion >= 0}>
                <span className="centro__linea">{o.lineaFormacion}</span>
                <span className="centro__nombre">{o.nombre}</span>
                <span className="centro__eje">{o.eje}</span>
                {posicion >= 0 && <span className="centro__insignia">{posicion + 1}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
