// Tipos de datos de la aplicación.
// Reflejan las tablas de Supabase para que, cuando conectemos la base de datos,
// solo haya que cambiar la "capa de datos" (src/data/repositorio.ts) y no las pantallas.

import type { MotivoPendiente, RegistroSorteo } from './lib/asignacion';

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

/** Estudiante guardado (en Supabase o en la demo), con su id y si ya tiene cuenta. */
export interface EstudianteRegistrado extends Estudiante {
  id: number;
  activo: boolean;
  conCuenta: boolean;
}

/** Resultado por estudiante de crear-cuentas (y de la simulación de la demo). */
export interface ResultadoCuenta {
  id: number;
  codigo: string | null;
  apellidos: string | null;
  nombres: string | null;
  grupo: string | null;
  resultado: 'creada' | 'omitida' | 'error';
  contrasena?: string;
  error?: string;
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

// ─── Propuesta de asignación ─────────────────────────────────────────────────

/** De dónde salió la asignación de un estudiante. */
export type OrigenAsignacion = 'algoritmo' | 'preescolar' | 'manual';

export type EstadoPropuesta = 'borrador' | 'aprobada';

/** Situación de un estudiante en la propuesta. ofertaId null = pendiente. */
export interface AsignacionPropuesta {
  codigo: string;
  ofertaId: number | null;
  /** null si está pendiente. */
  origen: OrigenAsignacion | null;
  /** Ronda en la que el algoritmo lo asignó (1.ª, 2.ª o 3.ª opción); null en otros casos. */
  ronda: 1 | 2 | 3 | null;
  /** Solo si está pendiente: por qué. */
  motivoPendiente: MotivoPendiente | null;
}

export interface Propuesta {
  estado: EstadoPropuesta;
  semilla: number;
  proporcionalPorGrupo: boolean;
  /** Fechas en formato ISO 8601 (UTC). */
  generadaEn: string;
  generadaPor: string;
  aprobadaEn: string | null;
  aprobadaPor: string | null;
  /** Una por estudiante incluido en la propuesta. */
  asignaciones: AsignacionPropuesta[];
  advertencias: string[];
  /** Registro de los sorteos del algoritmo, para auditoría. */
  sorteos: RegistroSorteo[];
}

export type TipoCambio = 'generacion' | 'ajuste' | 'aprobacion' | 'reapertura';

/** Entrada del historial de cambios. Equivale a la tabla assignment_history. */
export interface CambioHistorial {
  id: number;
  /** ISO 8601 (UTC). La pone la capa de datos, no la pantalla. */
  fecha: string;
  /** Quién hizo el cambio. Lo pone la capa de datos según la sesión, no la pantalla. */
  usuario: string;
  tipo: TipoCambio;
  /** Estudiante afectado (solo en ajustes). */
  codigo: string | null;
  ofertaAnteriorId: number | null;
  ofertaNuevaId: number | null;
  /** Motivo escrito por coordinación (ajustes y reaperturas). */
  motivo: string | null;
  /** Descripción automática (generaciones y aprobaciones). */
  detalle: string | null;
}

export type TipoEventoPropuesta = 'generada' | 'aprobada' | 'reabierta';

/** Una línea del historial de la propuesta. Equivale a la tabla assignment_run_events (solo lectura). */
export interface EventoPropuesta {
  id: number;
  /** Corrida (assignment_runs.id); null si la corrida ya no existe. */
  corrida: number | null;
  evento: TipoEventoPropuesta;
  /** Motivo escrito por coordinación (reaperturas). */
  motivo: string | null;
  /** En las generaciones: semilla y reparto proporcional; null si la corrida ya no existe. */
  detalle: string | null;
  /** "correo (tú)", el correo de otra cuenta o "Coordinación" (ver nombreUsuario). */
  usuario: string;
  /** ISO 8601 (UTC). */
  fecha: string;
}

/** Todo lo que usa la pantalla "Asignación" (y sus reportes), del año escolar activo. */
export interface DatosAsignacion {
  /** Estudiantes ACTIVOS del año. */
  estudiantes: Estudiante[];
  oferta: Oferta[];
  /** Preferencias por código de estudiante, en orden. */
  preferencias: Record<string, Preferencias>;
  /** Salones de preescolar con el centro elegido para la próxima generación. */
  salones: AsignacionGrupo[];
  propuesta: Propuesta | null;
  /** Ajustes manuales, del más reciente al más antiguo. */
  historial: CambioHistorial[];
  /** Historial de la propuesta (generada, aprobada, reabierta), del más reciente al más antiguo. */
  eventos: EventoPropuesta[];
}

export type Sesion =
  | { rol: 'estudiante'; estudiante: Estudiante }
  | { rol: 'coordinacion'; nombre: string };
