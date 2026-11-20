// Capa de datos de la INSCRIPCIÓN.
// - Estudiante (`InscripcionEstudiante`): su fila, su oferta (sin docente ni cupo), sus preferencias y las fechas.
//   En modo real la identidad sale SIEMPRE de la sesión (RLS y funciones de la base de datos), nunca de la pantalla.
// - Coordinación (`fechasInscripcion`): leer y cambiar las fechas del año escolar activo.
// - Modo demostración: datos simulados en memoria (la inscripción empieza abierta).
// Las pantallas solo usan este archivo; nunca importan Supabase.

import { MODO_DEMO, obtenerSupabase } from '../lib/supabase';
import {
  MENSAJE_CIERRE_ANTES, MENSAJE_SIN_PERMISO, estadoInscripcion, mensajeErrorBD, type FechasInscripcion,
} from '../lib/inscripcion';
import { leerAnoActivo } from './anoEscolar';
import { normalizarGrado, normalizarJornada } from './grados';
import { repositorio } from './repositorio';
import type { CodigoGrado, Estudiante, Jornada, OfertaPublica, Preferencias } from '../types';

export interface InscripcionEstudiante {
  /** La fila del estudiante con sesión abierta, o null si la cuenta no está vinculada a un estudiante. */
  miEstudiante(): Promise<Estudiante | null>;
  /** Centros autorizados para su grado: nombre, línea y eje (nunca docente ni cupo). */
  miOferta(): Promise<OfertaPublica[]>;
  /** Sus preferencias guardadas, en orden (posición 0 = 1.ª opción). */
  misPreferencias(): Promise<Preferencias>;
  /** Fechas de inscripción de su año escolar. */
  misFechas(): Promise<FechasInscripcion>;
  /** Guarda sus preferencias "todo o nada". Si la base de datos las rechaza, lanza su mensaje en español. */
  guardarMisPreferencias(ids: Preferencias): Promise<void>;
}

export interface FechasCoordinacion {
  /** Fechas del año escolar activo. */
  leer(): Promise<FechasInscripcion>;
  /** Cambia las fechas del año activo y devuelve cómo quedaron guardadas. */
  guardar(f: FechasInscripcion): Promise<FechasInscripcion>;
}

const ERROR_LECTURA = 'No se pudieron leer tus datos. Inténtalo de nuevo.';

/** La regla de la base de datos (school_years_fechas_inscripcion), revisada antes de enviar. */
function exigirOrden(f: FechasInscripcion) {
  if (f.abre && f.cierra && Date.parse(f.cierra) <= Date.parse(f.abre)) throw new Error(MENSAJE_CIERRE_ANTES);
}

// ── Supabase ─────────────────────────────────────────────────────────────────

class InscripcionSupabase implements InscripcionEstudiante {
  async miEstudiante(): Promise<Estudiante | null> {
    const { data, error } = await obtenerSupabase()
      .from('students')
      .select('institutional_code, first_names, last_names, grade, school_group, school_shift')
      .maybeSingle(); // RLS solo deja ver su propia fila
    if (error) throw new Error(ERROR_LECTURA);
    if (!data) return null;
    return {
      codigo: data.institutional_code,
      nombres: data.first_names,
      apellidos: data.last_names,
      grado: (normalizarGrado(data.grade) ?? data.grade) as CodigoGrado,
      grupo: data.school_group ?? '',
      jornada: (normalizarJornada(data.school_shift) ?? data.school_shift ?? '') as Jornada,
    };
  }

  async miOferta(): Promise<OfertaPublica[]> {
    const { data, error } = await obtenerSupabase().rpc('mi_oferta');
    if (error) throw new Error('No se pudo leer la oferta de Centros de Interés. Inténtalo de nuevo.');
    return (data as { offering_id: number; nombre: string; linea_formacion: string; eje: string }[])
      .map((o) => ({ id: o.offering_id, nombre: o.nombre, lineaFormacion: o.linea_formacion, eje: o.eje }));
  }

  async misPreferencias(): Promise<Preferencias> {
    const { data, error } = await obtenerSupabase()
      .from('student_preferences')
      .select('offering_id, preference_rank')
      .order('preference_rank'); // RLS solo deja ver las suyas
    if (error) throw new Error('No se pudieron leer tus preferencias. Inténtalo de nuevo.');
    return data.map((p) => p.offering_id as number);
  }

  async misFechas(): Promise<FechasInscripcion> {
    const sb = obtenerSupabase();
    // El año de SU fila, igual que puedo_inscribirme() en la base de datos.
    const fila = await sb.from('students').select('school_year_id').maybeSingle();
    if (fila.error) throw new Error(ERROR_LECTURA);
    if (!fila.data) return { abre: null, cierra: null };
    const ano = await sb.from('school_years')
      .select('enrollment_opens_at, enrollment_closes_at')
      .eq('id', fila.data.school_year_id)
      .maybeSingle();
    if (ano.error) throw new Error('No se pudieron leer las fechas de inscripción.');
    return { abre: ano.data?.enrollment_opens_at ?? null, cierra: ano.data?.enrollment_closes_at ?? null };
  }

  async guardarMisPreferencias(ids: Preferencias): Promise<void> {
    const { error } = await obtenerSupabase().rpc('guardar_mis_preferencias', { p_ofertas: ids });
    if (error) throw new Error(mensajeErrorBD(error));
  }
}

class FechasSupabase implements FechasCoordinacion {
  async leer(): Promise<FechasInscripcion> {
    const { abre, cierra } = await leerAnoActivo();
    return { abre, cierra };
  }

  async guardar(f: FechasInscripcion): Promise<FechasInscripcion> {
    exigirOrden(f);
    const { id } = await leerAnoActivo();
    const { data, error } = await obtenerSupabase()
      .from('school_years')
      .update({ enrollment_opens_at: f.abre, enrollment_closes_at: f.cierra })
      .eq('id', id)
      .select('enrollment_opens_at, enrollment_closes_at');
    if (error) throw new Error(mensajeErrorBD(error));
    // Si RLS no lo permite, PostgREST no da error: simplemente no actualiza ninguna fila.
    if (data.length !== 1) throw new Error(MENSAJE_SIN_PERMISO);
    return { abre: data[0].enrollment_opens_at, cierra: data[0].enrollment_closes_at };
  }
}

// ── Demostración (datos simulados) ───────────────────────────────────────────

const DIA_MS = 24 * 60 * 60 * 1000;
/** Compartidas por coordinación y estudiantes de la demo. Empiezan abiertas: desde ayer hasta dentro de 7 días. */
let fechasDemo: FechasInscripcion = {
  abre: new Date(Date.now() - DIA_MS).toISOString(),
  cierra: new Date(Date.now() + 7 * DIA_MS).toISOString(),
};

/** Inscripción de un estudiante de la demo (la identidad es el código con el que inició sesión). */
export function inscripcionDemo(codigo: string): InscripcionEstudiante {
  return {
    async miEstudiante() {
      return (await repositorio.listarEstudiantes()).find((e) => e.codigo === codigo) ?? null;
    },
    miOferta: () => repositorio.ofertaParaEstudiante(codigo),
    misPreferencias: () => repositorio.obtenerPreferencias(codigo),
    async misFechas() { return { ...fechasDemo }; },
    async guardarMisPreferencias(ids) {
      if (estadoInscripcion(fechasDemo) !== 'abierta') throw new Error('La inscripción no está abierta.');
      await repositorio.guardarPreferencias(codigo, ids);
    },
  };
}

class FechasSimuladas implements FechasCoordinacion {
  async leer() { return { ...fechasDemo }; }
  async guardar(f: FechasInscripcion) {
    exigirOrden(f);
    fechasDemo = { ...f };
    return { ...fechasDemo };
  }
}

// ── Lo que usan las pantallas ────────────────────────────────────────────────

/** Inscripción del estudiante con sesión real (Supabase). */
export const inscripcionReal: InscripcionEstudiante = new InscripcionSupabase();

/** Fechas de inscripción para coordinación (Supabase o demo, según VITE_MODO_DEMO). */
export const fechasInscripcion: FechasCoordinacion = MODO_DEMO ? new FechasSimuladas() : new FechasSupabase();
