// Buscador de estudiantes: asignación actual, origen y sus 3 preferencias.

import { useState, type ReactNode } from 'react';
import { esPreescolar, etiquetaGrado } from '../../data/grados';
import type { Estudiante } from '../../types';
import { etiquetaJornada, etiquetaOrigen, MOTIVOS, NO_INCLUIDO, nombreCentro, normalizar, type Datos } from './comun';

const MAXIMO = 20;

export function Buscador({ datos, puedeAjustar, ajustando, onAjustar, panel }: {
  datos: Datos;
  puedeAjustar: boolean;
  ajustando: string | null;
  onAjustar: (codigo: string) => void;
  panel: (e: Estudiante) => ReactNode;
}) {
  const [texto, setTexto] = useState('');
  const q = normalizar(texto.trim());
  const encontrados = q === '' ? [] : datos.estudiantes.filter((e) =>
    [e.codigo, `${e.apellidos} ${e.nombres}`, `${e.nombres} ${e.apellidos}`, e.grupo]
      .some((campo) => normalizar(campo).includes(q)));
  const asignacionPor = new Map(datos.propuesta?.asignaciones.map((a) => [a.codigo, a]));

  return (
    <div className="tarjeta">
      <h2>Buscar estudiante</h2>
      <div className="filtros filtros--tarjetas">
        <label className="filtros__buscar">Código, nombre o grupo
          <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ej.: 6A, Pérez o 2027A015" />
        </label>
      </div>
      {q !== '' && encontrados.length === 0 && <p className="vacio">No hay estudiantes que coincidan.</p>}
      {encontrados.length > MAXIMO && (
        <p className="ayuda">Mostrando {MAXIMO} de {encontrados.length}. Escribe más para afinar la búsqueda.</p>
      )}
      <ul className="resultados">
        {encontrados.slice(0, MAXIMO).map((e) => {
          const a = asignacionPor.get(e.codigo);
          const prefs = datos.preferencias[e.codigo] ?? [];
          return (
            <li key={e.codigo} className="resultado">
              <div className="resultado__cabecera">
                <div>
                  <strong>{e.apellidos} {e.nombres}</strong>
                  <span className="sutil"> · {e.codigo} · {etiquetaGrado(e.grado)} · {e.grupo} · {etiquetaJornada(e.jornada)}</span>
                </div>
                {puedeAjustar && a && ajustando !== e.codigo && (
                  <button className="boton" onClick={() => onAjustar(e.codigo)}>
                    {a && a.ofertaId !== null ? 'Cambiar' : 'Asignar'}
                  </button>
                )}
              </div>
              <p className="resultado__dato">
                <span className="sutil">Asignación: </span>
                {!datos.propuesta ? <em className="sutil">Aún no hay propuesta</em>
                  : !a ? <><span className="chip chip--pendiente">Pendiente</span> <span className="sutil">{NO_INCLUIDO}. Genera la propuesta de nuevo para incluirlo.</span></>
                  : a.ofertaId === null
                    ? <><span className="chip chip--pendiente">Pendiente</span> <span className="sutil">{a.motivoPendiente ? MOTIVOS[a.motivoPendiente] : ''}</span></>
                    : <><strong>{nombreCentro(datos.oferta, a.ofertaId)}</strong> <span className={`chip chip--origen-${a.origen}`}>{etiquetaOrigen(a)}</span></>}
              </p>
              <div className="resultado__dato">
                <span className="sutil">Preferencias: </span>
                {esPreescolar(e.grado) ? <em className="sutil">Preescolar no elige</em>
                  : prefs.length === 0 ? <em className="sutil">No registró</em>
                  : (
                    <ol className="preferencias">
                      {prefs.map((id) => (
                        <li key={id} className={id === a?.ofertaId ? 'preferencia--obtenida' : ''}>
                          {nombreCentro(datos.oferta, id)}{id === a?.ofertaId && ' ✓'}
                        </li>
                      ))}
                    </ol>
                  )}
              </div>
              {ajustando === e.codigo && panel(e)}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
