// Formulario de selección: el estudiante elige 3 Centros de Interés en orden de preferencia.
// Solo ve los centros autorizados para su grado y NUNCA ve al docente líder.

import { useEffect, useState } from 'react';
import { repositorio } from '../data/repositorio';
import { esPreescolar, etiquetaGrado } from '../data/grados';
import type { Estudiante, OfertaPublica } from '../types';

const ORDINAL = ['1.ª opción', '2.ª opción', '3.ª opción'];

export function SeleccionPreferencias({ estudiante }: { estudiante: Estudiante }) {
  const [oferta, setOferta] = useState<OfertaPublica[]>([]);
  const [elegidas, setElegidas] = useState<number[]>([]);
  const [guardadas, setGuardadas] = useState<number[]>([]);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);

  useEffect(() => {
    Promise.all([
      repositorio.ofertaParaEstudiante(estudiante.codigo),
      repositorio.obtenerPreferencias(estudiante.codigo),
    ]).then(([o, p]) => { setOferta(o); setElegidas(p); setGuardadas(p); setCargando(false); });
  }, [estudiante.codigo]);

  const encabezado = (
    <header className="saludo">
      <p className="eyebrow">Grado {etiquetaGrado(estudiante.grado)} · Grupo {estudiante.grupo} · Jornada {estudiante.jornada.toLowerCase()}</p>
      <h1>Hola, {estudiante.nombres}</h1>
    </header>
  );

  // Regla especial de preescolar: no hay selección individual.
  if (esPreescolar(estudiante.grado)) {
    return (
      <section className="contenido">
        {encabezado}
        <div className="tarjeta vacio">
          <h2>Tu Centro de Interés lo asigna tu docente</h2>
          <p>En preescolar, las docentes titulares eligen un mismo Centro de Interés para todo el grupo.
            No necesitas hacer ninguna selección.</p>
        </div>
      </section>
    );
  }

  if (cargando) return <section className="contenido">{encabezado}<p className="ayuda">Cargando la oferta…</p></section>;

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
    try {
      await repositorio.guardarPreferencias(estudiante.codigo, elegidas);
      setGuardadas(elegidas);
      setMensaje({ tipo: 'exito', texto: '¡Listo! Tus preferencias quedaron registradas. Puedes cambiarlas mientras la inscripción esté abierta.' });
    } catch (err) {
      setMensaje({ tipo: 'error', texto: (err as Error).message });
    }
  }

  return (
    <section className="contenido">
      {encabezado}
      <p className="instruccion">
        Toca los Centros de Interés en el orden en que te gustan: el primero que toques será tu <strong>1.ª opción</strong>.
        {oferta.length === 3 && ' En tu grado hay tres centros: ordénalos todos.'}
      </p>

      <div className="seleccion">
        <ol className="ranking tarjeta" aria-label="Tus opciones en orden">
          {Array.from({ length: necesarias }, (_, i) => {
            const id = elegidas[i];
            return (
              <li key={i} className={id ? 'ranking__item ranking__item--lleno' : 'ranking__item'}>
                <span className="ranking__numero">{i + 1}</span>
                <span className="ranking__texto">
                  <small>{ORDINAL[i]}</small>
                  {id ? nombreDe(id) : <em>Sin elegir</em>}
                </span>
                {id && (
                  <span className="ranking__acciones">
                    <button type="button" aria-label="Subir" disabled={i === 0} onClick={() => mover(i, -1)}>↑</button>
                    <button type="button" aria-label="Bajar" disabled={i === elegidas.length - 1} onClick={() => mover(i, 1)}>↓</button>
                    <button type="button" aria-label="Quitar" onClick={() => alternar(id)}>✕</button>
                  </span>
                )}
              </li>
            );
          })}
          <li className="ranking__pie">
            {mensaje && <p className={`alerta alerta--${mensaje.tipo}`} role="status">{mensaje.texto}</p>}
            <button className="boton boton--primario" disabled={!completo || sinCambios} onClick={guardar}>
              {sinCambios ? 'Preferencias guardadas' : 'Guardar mis preferencias'}
            </button>
          </li>
        </ol>

        <div className="opciones">
          {oferta.length === 0 && <p className="tarjeta vacio">Aún no hay Centros de Interés habilitados para tu grado.</p>}
          {oferta.map((o) => {
            const posicion = elegidas.indexOf(o.id);
            const lleno = posicion < 0 && elegidas.length >= necesarias;
            return (
              <button key={o.id} type="button" disabled={lleno} onClick={() => alternar(o.id)}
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
