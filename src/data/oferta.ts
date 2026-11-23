// Capa de datos de la OFERTA de Centros de Interés (center_offerings + interest_centers + teachers + offering_grades).
// - Modo real: Supabase (solo coordinación con aal2, por RLS).
// - Modo demostración: RepositorioSimulado.
// Se cambian el cupo, el docente líder y si está activa, y se agregan centros (crear_oferta). Cambiar grados queda para después.
// El docente se ELIGE de la lista (los docentes se crean y editan en la pantalla "Docentes", src/data/docentes.ts).
// Las pantallas nunca importan Supabase: usan `ofertas`.

import { MODO_DEMO, obtenerSupabase } from '../lib/supabase';
import { mensajeErrorBD, MENSAJE_SIN_PERMISO } from '../lib/inscripcion';
import {
  errorCambioOferta, errorDocenteElegido, errorNuevaOferta, estadoOferta, prepararNuevaOferta,
  type CambiosOferta, type ContextoNuevaOferta, type ContextoOferta, type NuevaOferta,
} from '../lib/oferta';
import { leerAnoActivo } from './anoEscolar';
import { listaDocentesDemo } from './docentes';
import { GRADOS, normalizarGrado } from './grados';
import { leerTodo } from './paginas';
import { repositorio } from './repositorio';
import type { CodigoGrado, Oferta } from '../types';

export interface DatosOferta {
  oferta: Oferta[];
  /** Todos los docentes registrados (la lista para elegir muestra solo los activos). */
  docentes: DocenteParaElegir[];
  /** Por id de oferta: el docente líder actual (teachers.id) o null. */
  docenteDe: Record<number, number | null>;
  propuestaAprobada: boolean;
  /** Por id de oferta: asignados en la propuesta actual y preferencias que la eligieron. */
  conteos: Record<number, { asignados: number; preferencias: number }>;
}

export interface DocenteParaElegir {
  id: number;
  nombre: string;
  activo: boolean;
}

export interface RepositorioOferta {
  cargar(): Promise<DatosOferta>;
  /** Cambia cupo, docente y estado. Revisa las 4 reglas antes de enviar; la base de datos decide al final. */
  actualizar(id: number, cambios: CambiosOferta): Promise<void>;
  /** Agrega un centro al año activo (todo o nada). Devuelve el nombre con el que quedó. */
  crear(nueva: NuevaOferta): Promise<string>;
}

/** Contexto para errorNuevaOferta a partir de lo cargado. */
export function contextoNuevaDe(d: DatosOferta): ContextoNuevaOferta {
  return { propuestaAprobada: d.propuestaAprobada, oferta: d.oferta, docenteDe: d.docenteDe, docentes: d.docentes };
}

/** Prepara la oferta nueva y revisa las reglas con los datos al día. Lanza el error para mostrar. */
function revisarNueva(nueva: NuevaOferta, d: DatosOferta): NuevaOferta {
  const lista = prepararNuevaOferta(nueva, d.oferta);
  const error = errorNuevaOferta(lista, contextoNuevaDe(d));
  if (error) throw new Error(error);
  return lista;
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
  return (await leerOfertaConDocentes(anoId)).oferta;
}

/** La oferta del año y, por cada oferta, el id de su docente líder. */
async function leerOfertaConDocentes(anoId: number): Promise<{ oferta: Oferta[]; docenteDe: Record<number, number | null> }> {
  const { data, error } = await obtenerSupabase()
    .from('center_offerings')
    .select('id, capacity, is_active, teacher_id, interest_centers(name, training_line, interest_axis), teachers(full_name), offering_grades(grade)')
    .eq('school_year_id', anoId)
    .order('id');
  if (error) throw new Error('No se pudo leer la oferta de Centros de Interés.');
  const filas = data as unknown as FilaOferta[];
  const docenteDe = Object.fromEntries(filas.map((f) => [f.id, f.teacher_id]));
  const oferta = filas.map((f): Oferta => ({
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
  return { oferta, docenteDe };
}

/** Todos los docentes (teachers), activos e inactivos. */
async function leerDocentes(): Promise<DocenteParaElegir[]> {
  const filas = await leerTodo<{ id: number; full_name: string; is_active: boolean }>(
    (d, h) => obtenerSupabase().from('teachers').select('id, full_name, is_active').order('id').range(d, h), 'los docentes');
  return filas.map((f) => ({ id: f.id, nombre: f.full_name, activo: f.is_active }));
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
    const [{ oferta, docenteDe }, docentes, aprobada, asignadas, preferidas] = await Promise.all([
      leerOfertaConDocentes(ano.id),
      leerDocentes(),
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
    return { oferta, docentes, docenteDe, propuestaAprobada: aprobada, conteos };
  }

  async actualizar(id: number, cambios: CambiosOferta): Promise<void> {
    const sb = obtenerSupabase();
    const ano = await leerAnoActivo();

    // Datos al día de esta oferta, para revisar las reglas antes de enviar.
    const [{ oferta, docenteDe }, docentesLista, aprobada, asignados, preferencias] = await Promise.all([
      leerOfertaConDocentes(ano.id),
      leerDocentes(),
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
    const errorDocente = errorDocenteElegido(cambios.docenteId, docenteDe[id] ?? null, docentesLista);
    if (errorDocente) throw new Error(errorDocente);

    const { data, error: errorBD } = await sb.from('center_offerings')
      .update({ capacity: cambios.cupo, teacher_id: cambios.docenteId, is_active: cambios.activa })
      .eq('id', id)
      .select('id');
    if (errorBD) {
      if (errorBD.code === '23505') throw new Error('Ese docente ya dirige otra oferta de este mismo Centro de Interés.');
      throw new Error(mensajeErrorBD(errorBD));
    }
    // Si RLS no lo permite, PostgREST no da error: simplemente no actualiza ninguna fila.
    if (data.length !== 1) throw new Error(MENSAJE_SIN_PERMISO);
  }

  async crear(nueva: NuevaOferta): Promise<string> {
    const n = revisarNueva(nueva, await this.cargar()); // las mismas reglas, con datos al día
    // crear_oferta: centro (o el existente), oferta y grados en una sola transacción. La BD decide al final.
    const { error } = await obtenerSupabase().rpc('crear_oferta', {
      p_nombre: n.nombre, p_linea: n.lineaFormacion, p_eje: n.eje, p_grados: n.grados,
      p_docente: n.docenteId, p_cupo: n.cupo, p_activa: n.activa,
    });
    if (error) {
      if (error.code === '23505') throw new Error('Ese centro u oferta ya existe. Recarga la página e inténtalo de nuevo.');
      if (error.code === 'PGRST202') throw new Error('La base de datos todavía no tiene la función para agregar centros (crear_oferta). Falta aplicar su migración.');
      throw new Error(mensajeErrorBD(error));
    }
    return n.nombre;
  }
}

// ── Demostración (datos simulados) ───────────────────────────────────────────

class OfertaSimulada implements RepositorioOferta {
  async cargar(): Promise<DatosOferta> {
    const [oferta, propuesta, preferencias, docentes] = await Promise.all([
      repositorio.listarOferta(), repositorio.obtenerPropuesta(), repositorio.listarPreferencias(), listaDocentesDemo(),
    ]);
    const conteos: DatosOferta['conteos'] = {};
    const sumar = (id: number, campo: 'asignados' | 'preferencias') => {
      conteos[id] ??= { asignados: 0, preferencias: 0 };
      conteos[id][campo]++;
    };
    for (const a of propuesta?.asignaciones ?? []) if (a.ofertaId !== null) sumar(a.ofertaId, 'asignados');
    for (const lista of Object.values(preferencias)) for (const id of lista) sumar(id, 'preferencias');
    // En la demo, la oferta guarda el NOMBRE del docente: se traduce a su id.
    const docenteDe = Object.fromEntries(oferta.map((o) => [o.id, docentes.find((x) => x.nombre === o.docente)?.id ?? null]));
    return { oferta, docentes: docentes.map((x) => ({ ...x })), docenteDe, propuestaAprobada: propuesta?.estado === 'aprobada', conteos };
  }

  async actualizar(id: number, cambios: CambiosOferta): Promise<void> {
    const d = await this.cargar();
    const actual = d.oferta.find((o) => o.id === id);
    if (!actual) throw new Error('Ese Centro de Interés no existe.');
    const error = errorCambioOferta(actual, cambios, contextoDe(d, id));
    if (error) throw new Error(error);
    const errorDocente = errorDocenteElegido(cambios.docenteId, d.docenteDe[id] ?? null, d.docentes);
    if (errorDocente) throw new Error(errorDocente);
    const docente = cambios.docenteId === null ? null : d.docentes.find((x) => x.id === cambios.docenteId)?.nombre ?? null;
    await repositorio.guardarOferta({ ...actual, cupo: cambios.cupo, docente, estado: estadoOferta(cambios.activa, docente !== null) });
  }

  async crear(nueva: NuevaOferta): Promise<string> {
    const d = await this.cargar();
    const n = revisarNueva(nueva, d);
    const docente = n.docenteId === null ? null : d.docentes.find((x) => x.id === n.docenteId)?.nombre ?? null;
    await repositorio.guardarOferta({
      id: 0, nombre: n.nombre, lineaFormacion: n.lineaFormacion, eje: n.eje, grados: n.grados,
      docente, cupo: n.cupo, estado: estadoOferta(n.activa, docente !== null),
    });
    return n.nombre;
  }
}

export const ofertas: RepositorioOferta = MODO_DEMO ? new OfertaSimulada() : new OfertaSupabase();
