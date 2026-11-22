// Qué eligió cada estudiante y qué centro tiene en la propuesta, para la pantalla Estudiantes (solo coordinación).
// Funciones puras, sin Supabase.

import type { EstadoPropuesta, Oferta, Preferencias } from '../types';

export interface PropuestaResumida {
  estado: EstadoPropuesta;
  asignaciones: readonly { codigo: string; ofertaId: number | null }[];
}

export interface Inscrito {
  /** Nombres de los centros que eligió, en orden (vacío = todavía no ha elegido). */
  opciones: string[];
  /** Su lugar en la propuesta; null = no hay propuesta o no está incluido. centro null = pendiente. */
  asignacion: { centro: string | null; estado: EstadoPropuesta } | null;
}

/** Por código de estudiante. Quien no eligió ni está en la propuesta no aparece en el mapa. */
export function armarInscritos(
  preferencias: Readonly<Record<string, Preferencias>>,
  oferta: readonly Pick<Oferta, 'id' | 'nombre'>[],
  propuesta: PropuestaResumida | null,
): Map<string, Inscrito> {
  const nombres = new Map(oferta.map((o) => [o.id, o.nombre]));
  const nombre = (id: number) => nombres.get(id) ?? `Centro ${id} (ya no existe)`;
  const mapa = new Map<string, Inscrito>();
  for (const [codigo, ids] of Object.entries(preferencias)) {
    mapa.set(codigo, { opciones: ids.map(nombre), asignacion: null });
  }
  for (const a of propuesta?.asignaciones ?? []) {
    mapa.set(a.codigo, {
      opciones: mapa.get(a.codigo)?.opciones ?? [],
      asignacion: { centro: a.ofertaId === null ? null : nombre(a.ofertaId), estado: propuesta!.estado },
    });
  }
  return mapa;
}
