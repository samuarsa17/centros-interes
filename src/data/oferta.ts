// Capa de datos de la OFERTA de Centros de Interés (center_offerings + interest_centers + teachers + offering_grades).
// - Modo real: Supabase (solo coordinación con aal2, por RLS).
// - Modo demostración: RepositorioSimulado.
// Solo se cambian el cupo, el docente líder y si está activa. Agregar centros o cambiar grados queda para después.
// Las pantallas nunca importan Supabase: usan `ofertas`.

import { MODO_DEMO, obtenerSupabase } from '../lib/supabase';
import { mensajeErrorBD, MENSAJE_SIN_PERMISO } from '../lib/inscripcion';
import {
  buscarDocente, errorCambioOferta, estadoOferta, limpiarDocente, type CambiosOferta, type ContextoOferta,
} from '../lib/oferta';
import { leerAnoActivo } from './anoEscolar';
import { GRADOS, normalizarGrado } from './grados';
import { leerTodo } from './paginas';
import { repositorio } from './repositorio';
import type { CodigoGrado, Oferta } from '../types';

export interface DatosOferta {
  oferta: Oferta[];
  /** Nombres de los docentes registrados (para sugerir al escribir). */
  docentes: string[];
  propuestaAprobada: boolean;
  /** Por id de oferta: asignados en la propuesta actual y preferencias que la eligieron. */
  conteos: Record<number, { asignados: number; preferencias: number }>;
}

export interface RepositorioOferta {
  cargar(): Promise<DatosOferta>;
  /** Cambia cupo, docente y estado. Revisa las 4 reglas antes de enviar; la base de datos decide al final. */
  actualizar(id: number, cambios: CambiosOferta): Promise<void>;
}

/** Contexto de una oferta para errorCambioOferta. */
export function contextoDe(d: DatosOferta, id: number): ContextoOferta {
  return { propuestaAprobada: d.propuestaAprobada, ...(d.conteos[id] ?? { asignados: 0, preferencias: 0 }) };
}

// ── Supabase ─────────────────────────────────────────────────────────────────

const ORDEN_GRADOS = GRADOS.map((g) => g.codigo);

interface FilaOferta {
  id: number;
  capacity: number;
  is_active: boolean;
  teacher_id: number | null;
  interest_centers: { name: string; training_line: string | null; interest_axis: string | null } | null;
  teachers: { full_name: string } | null;
  offering_grades: { grade: string }[];
}

/** Oferta completa del año escolar indicado (solo coordinación puede leerla, por RLS). */
export async function leerOfertaSupabase(anoId: number): Promise<Oferta[]> {
  const { data, error } = await obtenerSupabase()
    .from('center_offerings')
    .select('id, capacity, is_active, teacher_id, interest_centers(name, training_line, interest_axis), teachers(full_name), offering_grades(grade)')
    .eq('school_year_id', anoId)
    .order('id');
  if (error) throw new Error('No se pudo leer la oferta de Centros de Interés.');
  return (data as unknown as FilaOferta[]).map((f) => ({
    id: f.id,
    nombre: f.interest_centers?.name ?? `Centro ${f.id}`,
    lineaFormacion: f.interest_centers?.training_line ?? '',
    eje: f.interest_centers?.interest_axis ?? '',
    docente: f.teachers?.full_name ?? null,
    grados: f.offering_grades
      .map((g) => normalizarGrado(g.grade))
      .filter((g): g is CodigoGrado => g !== null)
      .sort((a, b) => ORDEN_GRADOS.indexOf(a) - ORDEN_GRADOS.indexOf(b)),
    cupo: f.capacity,
    estado: estadoOferta(f.is_active, f.teacher_id !== null),
  }));
}

/** true si la propuesta más reciente del año está aprobada. */
async function propuestaAprobada(anoId: number): Promise<boolean> {
  const { data, error } = await obtenerSupabase()
    .from('assignment_runs').select('status')
    .eq('school_year_id', anoId).order('id', { ascending: false }).limit(1);
  if (error) throw new Error('No se pudo leer el estado de la propuesta.');
  return data[0]?.status === 'approved';
}

class OfertaSupabase implements RepositorioOferta {
  async cargar(): Promise<DatosOferta> {
    const sb = obtenerSupabase();
    const ano = await leerAnoActivo();
    const [oferta, docentes, aprobada, asignadas, preferidas] = await Promise.all([
      leerOfertaSupabase(ano.id),
      leerTodo<{ full_name: string }>((d, h) => sb.from('teachers').select('full_name').order('id').range(d, h), 'los docentes'),
      propuestaAprobada(ano.id),
      leerTodo<{ offering_id: number }>((d, h) => sb.from('assignments')
        .select('offering_id, center_offerings!inner(school_year_id)')
        .eq('center_offerings.school_year_id', ano.id).eq('status', 'assigned')
        .order('id').range(d, h), 'las asignaciones'),
      leerTodo<{ offering_id: number }>((d, h) => sb.from('student_preferences')
        .select('offering_id, center_offerings!inner(school_year_id)')
        .eq('center_offerings.school_year_id', ano.id)
        .order('id').range(d, h), 'las preferencias'),
    ]);
    const conteos: DatosOferta['conteos'] = {};
    const sumar = (id: number, campo: 'asignados' | 'preferencias') => {
      conteos[id] ??= { asignados: 0, preferencias: 0 };
      conteos[id][campo]++;
    };
    for (const a of asignadas) sumar(a.offering_id, 'asignados');
    for (const p of preferidas) sumar(p.offering_id, 'preferencias');
    const nombres = [...new Set(docentes.map((d) => d.full_name))].sort((a, b) => a.localeCompare(b, 'es'));
    return { oferta, docentes: nombres, propuestaAprobada: aprobada, conteos };
  }

  async actualizar(id: number, cambios: CambiosOferta): Promise<void> {
    const sb = obtenerSupabase();
    const ano = await leerAnoActivo();

    // Datos al día de esta oferta, para revisar las reglas antes de enviar.
    const [oferta, aprobada, asignados, preferencias] = await Promise.all([
      leerOfertaSupabase(ano.id),
      propuestaAprobada(ano.id),
      sb.from('assignments').select('id', { count: 'exact', head: true }).eq('offering_id', id).eq('status', 'assigned'),
      sb.from('student_preferences').select('id', { count: 'exact', head: true }).eq('offering_id', id),
    ]);
    if (asignados.error || preferencias.error) throw new Error('No se pudieron contar los estudiantes de este centro.');
    const actual = oferta.find((o) => o.id === id);
    if (!actual) throw new Error('Ese Centro de Interés no existe en el año escolar activo.');
    const error = errorCambioOferta(actual, cambios, {
      propuestaAprobada: aprobada, asignados: asignados.count ?? 0, preferencias: preferencias.count ?? 0,
    });
    if (error) throw new Error(error);

    // Docente: si ya existe (sin importar tildes ni mayúsculas) se reutiliza; si no, se crea.
    const nombre = limpiarDocente(cambios.docente);
    let docenteId: number | null = null;
    if (nombre !== null) {
      const lista = await leerTodo<{ id: number; full_name: string }>(
        (d, h) => sb.from('teachers').select('id, full_name').order('id').range(d, h), 'los docentes');
      const existente = buscarDocente(nombre, lista.map((t) => ({ id: t.id, nombre: t.full_name })));
      if (existente) docenteId = existente.id;
      else {
        const nuevo = await sb.from('teachers').insert({ full_name: nombre }).select('id').single();
        if (nuevo.error) throw new Error(`No se pudo registrar al docente. ${mensajeErrorBD(nuevo.error)}`);
        docenteId = nuevo.data.id;
      }
    }

    const { data, error: errorBD } = await sb.from('center_offerings')
      .update({ capacity: cambios.cupo, teacher_id: docenteId, is_active: cambios.activa })
      .eq('id', id)
      .select('id');
    if (errorBD) {
      if (errorBD.code === '23505') throw new Error('Ese docente ya dirige otra oferta de este mismo Centro de Interés.');
      throw new Error(mensajeErrorBD(errorBD));
    }
    // Si RLS no lo permite, PostgREST no da error: simplemente no actualiza ninguna fila.
    if (data.length !== 1) throw new Error(MENSAJE_SIN_PERMISO);
  }
}

// ── Demostración (datos simulados) ───────────────────────────────────────────

class OfertaSimulada implements RepositorioOferta {
  async cargar(): Promise<DatosOferta> {
    const [oferta, propuesta, preferencias] = await Promise.all([
      repositorio.listarOferta(), repositorio.obtenerPropuesta(), repositorio.listarPreferencias(),
    ]);
    const conteos: DatosOferta['conteos'] = {};
    const sumar = (id: number, campo: 'asignados' | 'preferencias') => {
      conteos[id] ??= { asignados: 0, preferencias: 0 };
      conteos[id][campo]++;
    };
    for (const a of propuesta?.asignaciones ?? []) if (a.ofertaId !== null) sumar(a.ofertaId, 'asignados');
    for (const lista of Object.values(preferencias)) for (const id of lista) sumar(id, 'preferencias');
    const docentes = [...new Set(oferta.map((o) => o.docente).filter((d): d is string => d !== null))]
      .sort((a, b) => a.localeCompare(b, 'es'));
    return { oferta, docentes, propuestaAprobada: propuesta?.estado === 'aprobada', conteos };
  }

  async actualizar(id: number, cambios: CambiosOferta): Promise<void> {
    const d = await this.cargar();
    const actual = d.oferta.find((o) => o.id === id);
    if (!actual) throw new Error('Ese Centro de Interés no existe.');
    const error = errorCambioOferta(actual, cambios, contextoDe(d, id));
    if (error) throw new Error(error);
    const nombre = limpiarDocente(cambios.docente);
    const docente = nombre === null ? null : buscarDocente(nombre, d.docentes.map((n) => ({ nombre: n })))?.nombre ?? nombre;
    await repositorio.guardarOferta({ ...actual, cupo: cambios.cupo, docente, estado: estadoOferta(cambios.activa, docente !== null) });
  }
}

export const ofertas: RepositorioOferta = MODO_DEMO ? new OfertaSimulada() : new OfertaSupabase();
