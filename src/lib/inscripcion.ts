// Reglas puras de la INSCRIPCIÓN: estado según las fechas, hora de Colombia, validación de fechas,
// botones "Abrir ahora" / "Cerrar ahora" y mensajes de error de la base de datos.
// Sin Supabase ni React: lo prueba Vitest (src/lib/inscripcion.test.ts).

/** Fechas de inscripción del año escolar, en ISO 8601 (como las devuelve Supabase). null = sin definir. */
export interface FechasInscripcion {
  abre: string | null;
  cierra: string | null;
}

export type EstadoInscripcion = 'por-abrir' | 'abierta' | 'cerrada';

/**
 * Colombia usa UTC−5 todo el año (no tiene horario de verano desde 1993).
 * Por eso se usa un desfase fijo: el resultado no depende de la zona horaria del computador.
 */
const DESFASE_MS = 5 * 60 * 60 * 1000;
const DESFASE_TEXTO = '-05:00';

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

function milisegundos(iso: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Misma regla que puedo_inscribirme() en la base de datos:
 * abierta si apertura ≤ ahora < cierre. Si falta alguna fecha, está cerrada
 * (en SQL, comparar con un valor vacío da falso).
 */
export function estadoInscripcion(f: FechasInscripcion, ahora: Date = new Date()): EstadoInscripcion {
  const abre = milisegundos(f.abre);
  const cierra = milisegundos(f.cierra);
  if (abre === null || cierra === null) return 'cerrada';
  const t = ahora.getTime();
  if (t < abre) return 'por-abrir';
  if (t < cierra) return 'abierta';
  return 'cerrada';
}

/** Texto para mostrar el estado: "Inscripción abierta hasta el…", "La inscripción abre el…" o "…está cerrada". */
export function textoEstado(f: FechasInscripcion, ahora: Date = new Date()): string {
  switch (estadoInscripcion(f, ahora)) {
    case 'abierta': return `Inscripción abierta hasta el ${formatearFecha(f.cierra!)}`;
    case 'por-abrir': return `La inscripción abre el ${formatearFecha(f.abre!)}`;
    default: return 'La inscripción está cerrada';
  }
}

// ── Hora de Colombia ─────────────────────────────────────────────────────────

const dos = (n: number) => String(n).padStart(2, '0');

/** La fecha "de reloj" en Colombia, leída con getUTC…(). */
function relojColombia(iso: string): Date | null {
  const ms = milisegundos(iso);
  return ms === null ? null : new Date(ms - DESFASE_MS);
}

/** "2026-11-25T13:00:00Z" → "25 de noviembre de 2026, 8:00 a. m." (hora de Colombia). */
export function formatearFecha(iso: string): string {
  const d = relojColombia(iso);
  if (!d) return '';
  const h = d.getUTCHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}, `
    + `${h12}:${dos(d.getUTCMinutes())} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** ISO → valor para un campo <input type="datetime-local"> en hora de Colombia ("2026-11-25T08:00"). */
export function isoABogota(iso: string | null): string {
  const d = iso ? relojColombia(iso) : null;
  if (!d) return '';
  return `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}T${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}`;
}

/**
 * Valor de un campo datetime-local, SIEMPRE como hora de Colombia → ISO en UTC.
 * "2026-11-25T08:00" → "2026-11-25T13:00:00.000Z". Vacío o inválido → null.
 */
export function bogotaAIso(valor: string): string | null {
  const v = valor.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(v)) return null;
  const conSegundos = v.length === 16 ? `${v}:00` : v;
  const ms = Date.parse(`${conSegundos}${DESFASE_TEXTO}`);
  if (Number.isNaN(ms)) return null;
  // Rechaza fechas imposibles que Date "corrige" (p. ej. 31 de febrero).
  if (isoABogota(new Date(ms).toISOString()) !== conSegundos.slice(0, 16)) return null;
  return new Date(ms).toISOString();
}

// ── Validación y botones rápidos ─────────────────────────────────────────────

/** Las dos fechas son obligatorias y el cierre debe ser posterior a la apertura. null = válidas. */
export function validarFechas(f: FechasInscripcion): string | null {
  const abre = milisegundos(f.abre);
  const cierra = milisegundos(f.cierra);
  if (abre === null) return 'Escribe la fecha y hora de apertura.';
  if (cierra === null) return 'Escribe la fecha y hora de cierre.';
  if (cierra <= abre) return MENSAJE_CIERRE_ANTES;
  return null;
}

export const MENSAJE_CIERRE_ANTES = 'La fecha de cierre debe ser posterior a la de apertura.';
export const MENSAJE_SIN_CIERRE_FUTURO = 'Primero guarda una fecha de cierre futura.';

/** "Abrir ahora": apertura = ahora, conservando el cierre. Exige un cierre futuro. */
export function abrirAhora(f: FechasInscripcion, ahora: Date = new Date()): FechasInscripcion {
  const cierra = milisegundos(f.cierra);
  if (cierra === null || cierra <= ahora.getTime()) throw new Error(MENSAJE_SIN_CIERRE_FUTURO);
  return { abre: ahora.toISOString(), cierra: f.cierra };
}

/**
 * "Cerrar ahora": cierre = ahora. Si la apertura estaba en el futuro (o vacía) se deja vacía,
 * para no romper la regla "cierre posterior a apertura".
 */
export function cerrarAhora(f: FechasInscripcion, ahora: Date = new Date()): FechasInscripcion {
  const abre = milisegundos(f.abre);
  return { abre: abre !== null && abre < ahora.getTime() ? f.abre : null, cierra: ahora.toISOString() };
}

// ── Errores de la base de datos ──────────────────────────────────────────────

export const MENSAJE_SIN_PERMISO = 'No tienes permiso para hacer este cambio (o la inscripción no está abierta).';
export const MENSAJE_GENERAL = 'No se pudo completar la operación. Revisa tu conexión e inténtalo de nuevo.';

/** Error de Supabase/PostgREST → mensaje en español para la pantalla. */
export function mensajeErrorBD(error: { code?: string | null; message?: string | null }): string {
  switch (error.code) {
    case 'P0001': // raise exception de una función o trigger: el texto ya está en español
      return error.message?.trim() || MENSAJE_GENERAL;
    case '42501': return MENSAJE_SIN_PERMISO;
    case '23514': return MENSAJE_CIERRE_ANTES;
    default: return MENSAJE_GENERAL;
  }
}
