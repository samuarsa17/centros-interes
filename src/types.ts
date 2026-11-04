// Tipos de datos de la aplicación.
// Reflejan las tablas de Supabase para que, cuando conectemos la base de datos,
// solo haya que cambiar la "capa de datos" (src/data/repositorio.ts) y no las pantallas.

/** Código de grado normalizado. Es el mismo valor que se guardará en la base de datos. */
export type CodigoGrado =
  | 'PREJARDIN' | 'JARDIN' | 'TRANSICION'
  | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | '11';

export type Jornada = 'MAÑANA' | 'TARDE' | 'ÚNICA';

/** Estado de una oferta de Centro de Interés. */
export type EstadoOferta = 'activo' | 'por_definir' | 'inactivo';

/** Oferta completa (la ve solo coordinación). Equivale a center_offerings + interest_centers + teachers. */
export interface Oferta {
  id: number;
  lineaFormacion: string;
  eje: string;
  nombre: string;
  docente: string | null;
  grados: CodigoGrado[];
  cupo: number;
  estado: EstadoOferta;
}

/**
 * Oferta tal como la ve un estudiante: SIN docente líder ni cupo.
 * La carta del colegio exige que el estudiante no vea al docente.
 * En Supabase esto será una "vista" con solo estas columnas.
 */
export type OfertaPublica = Pick<Oferta, 'id' | 'lineaFormacion' | 'eje' | 'nombre'>;

export interface Estudiante {
  codigo: string;
  apellidos: string;
  nombres: string;
  grado: CodigoGrado;
  grupo: string;
  jornada: Jornada;
}

/** Preferencias de un estudiante: ids de oferta en orden (posición 0 = opción 1). */
export type Preferencias = number[];

/**
 * Salón: grado + grupo + jornada. El mismo grupo puede existir en dos jornadas
 * (p. ej. PJA de la mañana y PJA de la tarde) y son salones distintos.
 */
export interface Salon {
  grado: CodigoGrado;
  grupo: string;
  jornada: Jornada;
}

/** Centro que los docentes titulares asignan a un salón de preescolar (null = aún sin asignar). */
export interface AsignacionGrupo extends Salon {
  ofertaId: number | null;
  /** Cuántos estudiantes tiene el salón. */
  estudiantes: number;
}

export type Sesion =
  | { rol: 'estudiante'; estudiante: Estudiante }
  | { rol: 'coordinacion'; nombre: string };
