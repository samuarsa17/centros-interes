// Reglas puras de los DOCENTES líderes (tabla teachers): nombre, correo, cuenta, duplicados, desactivación,
// eliminación y búsqueda.
// Las usan la pantalla "Docentes" (para avisar antes), la capa de datos (antes de enviar) y Oferta.

/** Centro de Interés que dirige un docente en el año activo. */
export interface CentroDirigido {
  id: number;
  nombre: string;
  activo: boolean;
}

export interface Docente {
  id: number;
  nombre: string;
  activo: boolean;
  /** Correo institucional (en minúsculas) con el que entra a la app, o null si no tiene. */
  correo: string | null;
  /** true si ya tiene cuenta para entrar (teachers.auth_user_id). */
  conCuenta: boolean;
  /** Centros del año activo en los que es docente líder. */
  centros: CentroDirigido[];
}

export const LARGO_MAXIMO_NOMBRE = 120;

/** Espacios repetidos fuera; '' si queda vacío. */
export function limpiarNombre(nombre: string | null | undefined): string {
  return (nombre ?? '').replace(/\s+/g, ' ').trim();
}

/** Para comparar nombres: sin tildes, sin mayúsculas y sin espacios repetidos. */
export function claveDocente(nombre: string): string {
  return limpiarNombre(nombre.normalize('NFD').replace(/\p{Diacritic}/gu, '')).toLowerCase();
}

/** El docente registrado con ese nombre (sin importar tildes ni mayúsculas), o undefined. */
export function buscarDocente<T extends { nombre: string }>(nombre: string, docentes: readonly T[]): T | undefined {
  const clave = claveDocente(nombre);
  return docentes.find((d) => claveDocente(d.nombre) === clave);
}

/**
 * Por qué no sirve ese nombre (null = sirve): obligatorio, máximo 120 caracteres y sin repetir
 * (comparando sin tildes ni mayúsculas). `idActual` = el docente que se está editando (no choca consigo mismo).
 */
export function errorNombreDocente(
  nombre: string,
  docentes: readonly { id: number; nombre: string }[],
  idActual: number | null = null,
): string | null {
  const limpio = limpiarNombre(nombre);
  if (limpio === '') return 'Escribe el nombre completo del docente.';
  if (limpio.length > LARGO_MAXIMO_NOMBRE) return `El nombre no puede tener más de ${LARGO_MAXIMO_NOMBRE} caracteres.`;
  const igual = buscarDocente(limpio, docentes.filter((d) => d.id !== idActual));
  if (igual) return `Ya existe un docente con ese nombre: ${igual.nombre}.`;
  return null;
}

export const LARGO_MAXIMO_CORREO = 254;
/** Mismo patrón que la restricción teachers_email_formato de la base de datos. */
const PATRON_CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Correo sin espacios y en minúsculas; null si queda vacío. */
export function limpiarCorreo(correo: string | null | undefined): string | null {
  const limpio = (correo ?? '').trim().toLowerCase();
  return limpio === '' ? null : limpio;
}

/**
 * Por qué no sirve ese correo (null = sirve). Es opcional: solo se necesita para crear la cuenta.
 * Formato válido, máximo 254 caracteres, sin repetir (sin importar mayúsculas) y, si el docente ya tiene
 * cuenta, no se puede cambiar (la cuenta entra con ese correo).
 */
export function errorCorreoDocente(
  correo: string,
  docentes: readonly Pick<Docente, 'id' | 'nombre' | 'correo' | 'conCuenta'>[],
  idActual: number | null = null,
): string | null {
  const limpio = limpiarCorreo(correo);
  const actual = docentes.find((d) => d.id === idActual);
  if (actual?.conCuenta && limpio !== actual.correo) {
    return `${actual.nombre} ya tiene cuenta con ${actual.correo}. Para cambiar el correo, primero quita la cuenta.`;
  }
  if (limpio === null) return null;
  if (limpio.length > LARGO_MAXIMO_CORREO) return `El correo no puede tener más de ${LARGO_MAXIMO_CORREO} caracteres.`;
  if (!PATRON_CORREO.test(limpio)) return 'Escribe un correo válido, por ejemplo nombre.apellido@colegio.edu.co.';
  const igual = docentes.find((d) => d.id !== idActual && d.correo === limpio);
  if (igual) return `Ese correo ya está registrado para ${igual.nombre}.`;
  return null;
}

/** Por qué no se le puede crear la cuenta (null = se puede): activo, con correo y sin cuenta. */
export function errorCrearCuenta(d: Pick<Docente, 'nombre' | 'activo' | 'correo' | 'conCuenta'>): string | null {
  if (d.conCuenta) return `${d.nombre} ya tiene cuenta.`;
  if (!d.activo) return `${d.nombre} está inactivo. Actívalo primero.`;
  if (!d.correo) return `${d.nombre} no tiene correo. Agrégalo con «Editar» para crear su cuenta.`;
  return null;
}

/** No se puede desactivar a quien dirige un centro ACTIVO (null = se puede). */
export function errorDesactivar(d: Pick<Docente, 'nombre' | 'centros'>): string | null {
  const activo = d.centros.find((c) => c.activo);
  if (!activo) return null;
  return `No puedes desactivar a ${d.nombre}: dirige «${activo.nombre}». Cambia primero el docente de ese centro en Oferta.`;
}

/**
 * Solo se elimina a un docente INACTIVO que no esté registrado en ningún centro (ni activo ni inactivo):
 * la base de datos no deja borrar a un docente al que todavía apunta un centro. null = se puede.
 */
export function errorEliminar(d: Pick<Docente, 'nombre' | 'activo' | 'centros'> & { conCuenta?: boolean }): string | null {
  if (d.activo) return `Primero desactiva a ${d.nombre}. Solo se pueden eliminar docentes inactivos.`;
  if (d.conCuenta) return `Primero quita la cuenta de ${d.nombre}.`;
  const centro = d.centros[0];
  if (centro) {
    return `No puedes eliminar a ${d.nombre}: sigue registrado como docente de «${centro.nombre}»`
      + `${centro.activo ? '' : ' (inactivo)'}. Cámbialo primero en Oferta.`;
  }
  return null;
}

export type FiltroEstadoDocente = 'todos' | 'activos' | 'inactivos';

/** Búsqueda por nombre (sin tildes ni mayúsculas) y por estado, en orden alfabético. */
export function filtrarDocentes<T extends Pick<Docente, 'nombre' | 'activo'>>(
  lista: readonly T[],
  texto: string,
  estado: FiltroEstadoDocente,
): T[] {
  const q = claveDocente(texto);
  return lista
    .filter((d) => (estado === 'todos' || d.activo === (estado === 'activos')) && (q === '' || claveDocente(d.nombre).includes(q)))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
