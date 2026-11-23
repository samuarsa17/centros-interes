// Reglas puras para EDITAR la oferta (cupo, docente líder y activar/desactivar) y para AGREGAR un centro.
// Las usan la pantalla (para avisar antes) y la capa de datos (antes de enviar). La base de datos decide al final.
// Los docentes se crean y editan en la pantalla "Docentes"; aquí solo se ELIGE uno existente.

import { GRADOS } from '../data/grados';
import { claveDocente, limpiarNombre } from './docentes';
import type { CodigoGrado, EstadoOferta, Oferta } from '../types';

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

// ── Agregar un centro (una oferta nueva en el año activo) ────────────────────

export interface NuevaOferta {
  nombre: string;
  lineaFormacion: string;
  eje: string;
  grados: CodigoGrado[];
  /** Docente líder elegido de la lista (teachers.id); null = sin docente ("Por definir"). */
  docenteId: number | null;
  cupo: number;
  activa: boolean;
}

/** Lo que hace falta saber del año activo para revisar una oferta nueva. */
export interface ContextoNuevaOferta {
  propuestaAprobada: boolean;
  /** Oferta del año activo. */
  oferta: readonly Pick<Oferta, 'id' | 'nombre'>[];
  /** Por id de oferta: su docente líder actual. */
  docenteDe: Readonly<Record<number, number | null>>;
  docentes: readonly { id: number; nombre: string; activo: boolean }[];
}

export const LARGO_MAXIMO_TEXTO = 120;
const CODIGOS_GRADO = new Set<string>(GRADOS.map((g) => g.codigo));

/** La oferta del año con ese nombre de centro (sin importar tildes, mayúsculas ni espacios), o undefined. */
export function buscarCentro<T extends Pick<Oferta, 'nombre'>>(nombre: string, oferta: readonly T[]): T | undefined {
  const clave = claveDocente(nombre);
  return clave === '' ? undefined : oferta.find((o) => claveDocente(o.nombre) === clave);
}

/** Líneas de formación y ejes que ya existen, sin repetir y en orden alfabético. */
export function opcionesLineaEje(oferta: readonly Pick<Oferta, 'lineaFormacion' | 'eje'>[]): { lineas: string[]; ejes: string[] } {
  const unicos = (valores: string[]) => {
    const vistos = new Map<string, string>();
    for (const v of valores.map(limpiarNombre)) if (v && !vistos.has(claveDocente(v))) vistos.set(claveDocente(v), v);
    return [...vistos.values()].sort((a, b) => a.localeCompare(b, 'es'));
  };
  return { lineas: unicos(oferta.map((o) => o.lineaFormacion)), ejes: unicos(oferta.map((o) => o.eje)) };
}

/**
 * Lo que se envía: textos sin espacios de más, grados sin repetir y en orden. Si el centro ya existe,
 * se usan su nombre, línea y eje (la línea y el eje son del CENTRO, no de cada oferta).
 */
export function prepararNuevaOferta<T extends Pick<Oferta, 'nombre' | 'lineaFormacion' | 'eje'>>(
  n: NuevaOferta, oferta: readonly T[],
): NuevaOferta {
  const existente = buscarCentro(n.nombre, oferta);
  const orden = GRADOS.map((g) => g.codigo);
  return {
    ...n,
    nombre: existente?.nombre ?? limpiarNombre(n.nombre),
    lineaFormacion: existente?.lineaFormacion ?? limpiarNombre(n.lineaFormacion),
    eje: existente?.eje ?? limpiarNombre(n.eje),
    grados: [...new Set(n.grados)].sort((a, b) => orden.indexOf(a) - orden.indexOf(b)),
  };
}

/** Por qué no se puede agregar ese centro (null = se puede). La base de datos repite estas reglas. */
export function errorNuevaOferta(n: NuevaOferta, ctx: ContextoNuevaOferta): string | null {
  if (ctx.propuestaAprobada) return MENSAJE_OFERTA_APROBADA;
  const nombre = limpiarNombre(n.nombre);
  if (!nombre) return 'Escribe el nombre del Centro de Interés.';
  if (!limpiarNombre(n.lineaFormacion)) return 'Elige o escribe la línea de formación.';
  if (!limpiarNombre(n.eje)) return 'Elige o escribe el eje.';
  for (const [campo, valor] of [['El nombre', nombre], ['La línea de formación', n.lineaFormacion], ['El eje', n.eje]] as const) {
    if (limpiarNombre(valor).length > LARGO_MAXIMO_TEXTO) return `${campo} puede tener máximo ${LARGO_MAXIMO_TEXTO} caracteres.`;
  }
  if (n.grados.length === 0) return 'Elige al menos un grado autorizado.';
  if (n.grados.some((g) => !CODIGOS_GRADO.has(g))) return 'Hay un grado que no es válido.';
  if (!Number.isInteger(n.cupo) || n.cupo < 1) return 'El cupo debe ser un número entero mayor que 0.';
  if (n.activa && n.docenteId === null) return 'Para activar el centro, elige el docente líder. Sin docente queda "Por definir".';
  const errorDocente = errorDocenteElegido(n.docenteId, null, ctx.docentes);
  if (errorDocente) return errorDocente;

  const clave = claveDocente(nombre);
  const repetida = ctx.oferta.find((o) => claveDocente(o.nombre) === clave && (ctx.docenteDe[o.id] ?? null) === n.docenteId);
  if (repetida) {
    if (n.docenteId === null) return `«${repetida.nombre}» ya tiene una oferta "Por definir" en este año. Edítala en lugar de crear otra.`;
    const docente = ctx.docentes.find((d) => d.id === n.docenteId)?.nombre ?? 'elegido';
    return `«${repetida.nombre}» ya tiene una oferta con el docente ${docente} en este año.`;
  }
  return null;
}
