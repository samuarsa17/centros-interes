// Reglas de los AJUSTES MANUALES de coordinación sobre la propuesta de asignación.
//
// Son funciones puras (sin base de datos ni pantallas). Las usa la pantalla, para
// avisar antes de guardar, y la capa de datos, para volver a validar al guardar
// (así la regla se cumple aunque alguien se salte la pantalla).
//
// Carta del colegio: "los ajustes no pueden exceder cupos y quedan registrados".

import { etiquetaGrado } from '../data/grados';
import type { AsignacionPropuesta, CodigoGrado, EstadoPropuesta, Estudiante, Oferta } from '../types';

export const MOTIVO_MINIMO = 5;

export type OfertaAjuste = Pick<Oferta, 'id' | 'nombre' | 'cupo' | 'grados' | 'estado'>;
type AsignacionMinima = Pick<AsignacionPropuesta, 'codigo' | 'ofertaId'>;

export type Validacion = { ok: true } | { ok: false; error: string };

const fallo = (error: string): Validacion => ({ ok: false, error });

/** Devuelve el mensaje de error si el motivo es muy corto, o null si está bien. */
export function errorMotivo(motivo: string): string | null {
  return motivo.trim().length < MOTIVO_MINIMO
    ? `Escribe el motivo del cambio (al menos ${MOTIVO_MINIMO} caracteres).`
    : null;
}

/** Estudiantes asignados a cada oferta, contando las asignaciones actuales (incluidos ajustes). */
export function ocupacionActual(asignaciones: readonly Pick<AsignacionPropuesta, 'ofertaId'>[]): Map<number, number> {
  const ocupados = new Map<number, number>();
  for (const a of asignaciones) {
    if (a.ofertaId !== null) ocupados.set(a.ofertaId, (ocupados.get(a.ofertaId) ?? 0) + 1);
  }
  return ocupados;
}

export interface CentroDisponible {
  id: number;
  nombre: string;
  cupo: number;
  ocupados: number;
  lleno: boolean;
}

/** Centros que se pueden ofrecer para un ajuste: activos y autorizados para el grado (llenos incluidos, marcados). */
export function centrosParaAjuste(
  grado: CodigoGrado,
  ofertas: readonly OfertaAjuste[],
  asignaciones: readonly AsignacionMinima[],
): CentroDisponible[] {
  const ocupados = ocupacionActual(asignaciones);
  return ofertas
    .filter((o) => o.estado === 'activo' && o.grados.includes(grado))
    .map((o) => {
      const n = ocupados.get(o.id) ?? 0;
      return { id: o.id, nombre: o.nombre, cupo: o.cupo, ocupados: n, lleno: n >= o.cupo };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

export interface DatosAjuste {
  estadoPropuesta: EstadoPropuesta;
  estudiante: Pick<Estudiante, 'codigo' | 'grado'>;
  ofertaNuevaId: number;
  motivo: string;
  ofertas: readonly OfertaAjuste[];
  /** Asignaciones actuales de la propuesta. */
  asignaciones: readonly AsignacionMinima[];
}

/** Revisa si un ajuste manual se puede hacer. */
export function validarAjuste(d: DatosAjuste): Validacion {
  if (d.estadoPropuesta === 'aprobada') {
    return fallo('La propuesta está aprobada. Para hacer cambios, primero reábrela.');
  }
  const oferta = d.ofertas.find((o) => o.id === d.ofertaNuevaId);
  if (!oferta || oferta.estado !== 'activo') {
    return fallo('Ese Centro de Interés no existe o no está activo.');
  }
  if (!oferta.grados.includes(d.estudiante.grado)) {
    return fallo(`«${oferta.nombre}» no está autorizado para ${etiquetaGrado(d.estudiante.grado)}.`);
  }
  const actual = d.asignaciones.find((a) => a.codigo === d.estudiante.codigo)?.ofertaId ?? null;
  if (actual === oferta.id) {
    return fallo('El estudiante ya está asignado a ese Centro de Interés.');
  }
  // El estudiante no está en la oferta nueva, así que su cambio no altera este conteo.
  const ocupados = ocupacionActual(d.asignaciones).get(oferta.id) ?? 0;
  if (ocupados >= oferta.cupo) {
    return fallo(`«${oferta.nombre}» está lleno (${ocupados}/${oferta.cupo}). Elige otro centro o libera un cupo primero.`);
  }
  const motivo = errorMotivo(d.motivo);
  if (motivo) return fallo(motivo);
  return { ok: true };
}

export interface ResumenPropuesta {
  total: number;
  primeraOpcion: number;
  segundaOpcion: number;
  terceraOpcion: number;
  preescolar: number;
  manuales: number;
  pendientes: number;
}

/** Resumen de la propuesta con las asignaciones actuales (incluidos los ajustes manuales). */
export function resumenPropuesta(asignaciones: readonly AsignacionPropuesta[]): ResumenPropuesta {
  const r: ResumenPropuesta = {
    total: asignaciones.length, primeraOpcion: 0, segundaOpcion: 0, terceraOpcion: 0,
    preescolar: 0, manuales: 0, pendientes: 0,
  };
  for (const a of asignaciones) {
    if (a.ofertaId === null) r.pendientes++;
    else if (a.origen === 'manual') r.manuales++;
    else if (a.origen === 'preescolar') r.preescolar++;
    else if (a.ronda === 1) r.primeraOpcion++;
    else if (a.ronda === 2) r.segundaOpcion++;
    else if (a.ronda === 3) r.terceraOpcion++;
  }
  return r;
}
