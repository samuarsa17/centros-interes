// Conversión entre la PROPUESTA de la app y las tablas de Supabase (assignments, assignment_runs,
// assignment_history). Funciones puras, sin Supabase: las prueba Vitest (src/lib/propuesta.test.ts).

import type { MotivoPendiente, ResultadoAsignacion } from './asignacion';
import type {
  AsignacionPropuesta, CambioHistorial, EventoPropuesta, OrigenAsignacion, Propuesta, TipoEventoPropuesta,
} from '../types';

// ── App → base de datos (jsonb de guardar_propuesta) ─────────────────────────

/** Un elemento del jsonb que recibe guardar_propuesta(p_semilla, p_proporcional, p_asignaciones). */
export interface ElementoPropuesta {
  student_id: number;
  /** null = pendiente. */
  offering_id: number | null;
  preference_rank: 1 | 2 | 3 | null;
  origin: 'algorithm' | 'preschool' | null;
  /** Solo en pendientes: la CLAVE del motivo (sin_cupo, …). La pantalla y los reportes la traducen. */
  notes: MotivoPendiente | null;
}

/**
 * Resultado del algoritmo → jsonb de guardar_propuesta.
 * - Asignado por el algoritmo: origin 'algorithm' y preference_rank = la ronda (1, 2 o 3).
 * - Fijado (preescolar por salón): origin 'preschool', sin rango.
 * - Pendiente: sin centro, sin rango, sin origen y con la clave del motivo en notes.
 * Lanza un error si un código no tiene id en el año activo o si un estudiante aparece dos veces.
 */
export function aJsonPropuesta(
  resultado: Pick<ResultadoAsignacion, 'asignaciones' | 'pendientes'>,
  idPorCodigo: ReadonlyMap<string, number>,
): ElementoPropuesta[] {
  const vistos = new Set<string>();
  const idDe = (codigo: string): number => {
    if (vistos.has(codigo)) throw new Error(`El estudiante ${codigo} aparece dos veces en la propuesta.`);
    vistos.add(codigo);
    const id = idPorCodigo.get(codigo);
    if (id === undefined) {
      throw new Error(`No se encontró al estudiante ${codigo} en el año escolar activo. Recarga la página y genera de nuevo.`);
    }
    return id;
  };

  return [
    ...resultado.asignaciones.map((a): ElementoPropuesta => ({
      student_id: idDe(a.codigo),
      offering_id: a.ofertaId,
      preference_rank: a.ronda === 'fijada' ? null : a.ronda,
      origin: a.ronda === 'fijada' ? 'preschool' : 'algorithm',
      notes: null,
    })),
    ...resultado.pendientes.map((p): ElementoPropuesta => ({
      student_id: idDe(p.codigo),
      offering_id: null,
      preference_rank: null,
      origin: null,
      notes: p.motivo,
    })),
  ];
}

// ── Base de datos → app ──────────────────────────────────────────────────────

/** Fila de assignment_runs (columnas que usa la app). */
export interface FilaCorrida {
  id: number;
  seed: number;
  proportional_by_group: boolean;
  status: string;
  created_by: string | null;
  created_at: string;
  approved_by: string | null;
  approved_at: string | null;
  reopened_by: string | null;
  reopened_at: string | null;
  reopen_reason: string | null;
}

/** Fila de assignments (columnas que usa la app). */
export interface FilaAsignacion {
  student_id: number;
  offering_id: number | null;
  preference_rank: number | null;
  origin: string | null;
  notes: string | null;
}

/** Fila de assignment_history (columnas que usa la app). */
export interface FilaHistorial {
  id: number;
  student_id: number | null;
  previous_offering_id: number | null;
  new_offering_id: number | null;
  change_reason: string | null;
  changed_at: string;
  changed_by: string | null;
}

const MOTIVOS_VALIDOS: readonly MotivoPendiente[] = ['sin_cupo', 'sin_preferencias', 'sin_opciones_validas', 'preescolar_sin_asignar'];

export function esMotivoPendiente(valor: unknown): valor is MotivoPendiente {
  return MOTIVOS_VALIDOS.includes(valor as MotivoPendiente);
}

const ORIGENES: Record<string, OrigenAsignacion> = { algorithm: 'algoritmo', preschool: 'preescolar', manual: 'manual' };

/** La cuenta con la sesión abierta. */
export interface CuentaActual {
  id: string;
  correo: string;
  /** Correo de cada cuenta de coordinación, por id (RPC cuentas_coordinacion); vacío si no se pudo leer. */
  correos?: ReadonlyMap<string, string>;
}

/**
 * Quién hizo un cambio: el correo, con "(tú)", si fue la cuenta con sesión abierta.
 * De otra cuenta, su correo según la lista de coordinación. Si no está (cuenta borrada, sin el rol o
 * la lista no se pudo leer): "Coordinación".
 */
export function nombreUsuario(uid: string | null, yo: CuentaActual | null): string {
  if (uid === null) return 'Coordinación';
  if (uid !== yo?.id) return yo?.correos?.get(uid) ?? 'Coordinación';
  return yo.correo ? `${yo.correo} (tú)` : 'Tú';
}

/** Una fila de assignments → asignación de la app. Devuelve null si el estudiante no está en el mapa. */
export function asignacionDesdeFila(f: FilaAsignacion, codigoPorId: ReadonlyMap<number, string>): AsignacionPropuesta | null {
  const codigo = codigoPorId.get(f.student_id);
  if (codigo === undefined) return null;
  if (f.offering_id === null) {
    return { codigo, ofertaId: null, origen: null, ronda: null, motivoPendiente: esMotivoPendiente(f.notes) ? f.notes : null };
  }
  const origen = ORIGENES[f.origin ?? ''] ?? 'manual';
  const rango = f.preference_rank;
  const ronda = origen === 'algoritmo' && (rango === 1 || rango === 2 || rango === 3) ? rango : null;
  return { codigo, ofertaId: f.offering_id, origen, ronda, motivoPendiente: null };
}

/**
 * Corrida más reciente + sus asignaciones → Propuesta de la app.
 * Los sorteos y las advertencias del algoritmo no se guardan en la base de datos: quedan vacíos.
 */
export function propuestaDesdeFilas(
  corrida: FilaCorrida,
  filas: readonly FilaAsignacion[],
  codigoPorId: ReadonlyMap<number, string>,
  yo: CuentaActual | null,
): Propuesta {
  const aprobada = corrida.status === 'approved';
  return {
    estado: aprobada ? 'aprobada' : 'borrador',
    semilla: Number(corrida.seed),
    proporcionalPorGrupo: corrida.proportional_by_group,
    generadaEn: corrida.created_at,
    generadaPor: nombreUsuario(corrida.created_by, yo),
    aprobadaEn: aprobada ? corrida.approved_at : null,
    aprobadaPor: aprobada ? nombreUsuario(corrida.approved_by, yo) : null,
    asignaciones: filas
      .map((f) => asignacionDesdeFila(f, codigoPorId))
      .filter((a): a is AsignacionPropuesta => a !== null)
      .sort((a, b) => (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0)),
    advertencias: [],
    sorteos: [],
  };
}

/**
 * Historial de AJUSTES manuales (de assignment_history, que llena el trigger log_assignment_change),
 * del más reciente al más antiguo. Lo de la propuesta (generada, aprobada, reabierta) va aparte:
 * ver eventosDesdeFilas.
 */
export function historialDesdeFilas(
  cambios: readonly FilaHistorial[],
  codigoPorId: ReadonlyMap<number, string>,
  yo: CuentaActual | null,
): CambioHistorial[] {
  return cambios
    .map((c): CambioHistorial => ({
      id: c.id,
      fecha: c.changed_at,
      usuario: nombreUsuario(c.changed_by, yo),
      tipo: 'ajuste',
      codigo: c.student_id === null ? null : codigoPorId.get(c.student_id) ?? null,
      ofertaAnteriorId: c.previous_offering_id,
      ofertaNuevaId: c.new_offering_id,
      motivo: c.change_reason,
      detalle: null,
    }))
    .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha) || b.id - a.id);
}

/** Fila de assignment_run_events (la escribe el trigger log_assignment_run_event; la app solo la lee). */
export interface FilaEvento {
  id: number;
  run_id: number | null;
  event: string;
  reason: string | null;
  created_by: string | null;
  created_at: string;
}

const EVENTOS: readonly TipoEventoPropuesta[] = ['generada', 'aprobada', 'reabierta'];

/** Texto de una generación: "Semilla 123 · reparto proporcional: sí". */
export function detalleGeneracion(semilla: number, proporcional: boolean): string {
  return `Semilla ${semilla} · reparto proporcional: ${proporcional ? 'sí' : 'no'}`;
}

/**
 * Historial de la propuesta, del más reciente al más antiguo.
 * En las generaciones, la semilla y el reparto salen de la corrida; si la corrida ya no existe, detalle = null.
 * Se descarta cualquier evento con un valor desconocido.
 */
export function eventosDesdeFilas(
  filas: readonly FilaEvento[],
  corridas: readonly Pick<FilaCorrida, 'id' | 'seed' | 'proportional_by_group'>[],
  yo: CuentaActual | null,
): EventoPropuesta[] {
  const corridaPor = new Map(corridas.map((r) => [r.id, r]));
  return filas
    .filter((f) => EVENTOS.includes(f.event as TipoEventoPropuesta))
    .map((f): EventoPropuesta => {
      const corrida = f.run_id === null ? undefined : corridaPor.get(f.run_id);
      return {
        id: f.id,
        corrida: f.run_id,
        evento: f.event as TipoEventoPropuesta,
        motivo: f.reason,
        detalle: f.event === 'generada' && corrida ? detalleGeneracion(Number(corrida.seed), corrida.proportional_by_group) : null,
        usuario: nombreUsuario(f.created_by, yo),
        fecha: f.created_at,
      };
    })
    .sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha) || b.id - a.id);
}
