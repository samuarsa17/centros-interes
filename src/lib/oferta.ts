// Reglas puras para EDITAR la oferta (cupo, docente líder y activar/desactivar).
// Las usan la pantalla (para avisar antes) y la capa de datos (antes de enviar). La base de datos decide al final.
// Los docentes se crean y editan en la pantalla "Docentes"; aquí solo se ELIGE uno existente.

import type { EstadoOferta, Oferta } from '../types';

export interface CambiosOferta {
  cupo: number;
  /** Docente líder elegido de la lista (teachers.id); null = sin docente. */
  docenteId: number | null;
  activa: boolean;
}

/** Lo que hay que saber de la propuesta y las preferencias para decidir si un cambio se permite. */
export interface ContextoOferta {
  propuestaAprobada: boolean;
  /** Estudiantes asignados a esta oferta en la propuesta actual. */
  asignados: number;
  /** Preferencias de estudiantes que apuntan a esta oferta. */
  preferencias: number;
}

export const MENSAJE_OFERTA_APROBADA = 'La propuesta está aprobada. Para cambiar la oferta, primero reábrela en Asignación.';

/**
 * Estado de la app según la base de datos:
 * activa → "activo"; inactiva sin docente → "por definir"; inactiva con docente → "inactivo".
 */
export function estadoOferta(activa: boolean, conDocente: boolean): EstadoOferta {
  if (activa) return 'activo';
  return conDocente ? 'inactivo' : 'por_definir';
}

/**
 * Por qué no se puede hacer el cambio (null = se puede). Reglas aprobadas:
 * 1. Con la propuesta aprobada, la oferta es de solo lectura.
 * 2. El cupo es un entero ≥ 1 y no puede quedar por debajo de los asignados.
 * 3. No se puede desactivar un centro con estudiantes asignados.
 * 4. Para activar un centro hace falta un docente líder.
 */
export function errorCambioOferta(actual: Pick<Oferta, 'nombre'>, cambios: CambiosOferta, ctx: ContextoOferta): string | null {
  if (ctx.propuestaAprobada) return MENSAJE_OFERTA_APROBADA;
  if (!Number.isInteger(cambios.cupo) || cambios.cupo < 1) return 'El cupo debe ser un número entero mayor que 0.';
  if (cambios.cupo < ctx.asignados) {
    return `No puedes bajar el cupo a ${cambios.cupo}: «${actual.nombre}» ya tiene ${ctx.asignados} estudiantes asignados en la propuesta actual.`;
  }
  if (!cambios.activa && ctx.asignados > 0) {
    return `No puedes desactivar «${actual.nombre}»: tiene ${ctx.asignados} estudiantes asignados en la propuesta actual.`;
  }
  if (cambios.activa && cambios.docenteId === null) {
    return 'Para activar el centro, elige el docente líder. Sin docente queda "Por definir".';
  }
  return null;
}

/**
 * El docente elegido debe existir y estar activo. Se permite conservar el docente que el centro ya tenía
 * aunque esté inactivo (para no perderlo al abrir la ventana). null = sirve.
 */
export function errorDocenteElegido(
  docenteId: number | null,
  docenteActualId: number | null,
  docentes: readonly { id: number; activo: boolean }[],
): string | null {
  if (docenteId === null || docenteId === docenteActualId) return null;
  const d = docentes.find((x) => x.id === docenteId);
  if (!d) return 'Ese docente no existe. Recarga la página e inténtalo de nuevo.';
  if (!d.activo) return 'Ese docente está inactivo. Actívalo primero en Docentes.';
  return null;
}

/** Aviso (no bloquea) al desactivar un centro que algunos estudiantes eligieron. */
export function avisoPreferencias(actual: Pick<Oferta, 'estado'>, cambios: CambiosOferta, ctx: ContextoOferta): string | null {
  if (actual.estado !== 'activo' || cambios.activa || ctx.preferencias === 0) return null;
  return `${ctx.preferencias} preferencias de estudiantes apuntan a este centro. Al desactivarlo, el algoritmo las ignorará `
    + 'y los estudiantes ya no lo verán en su formulario.';
}
