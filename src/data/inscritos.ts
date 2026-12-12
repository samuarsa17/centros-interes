// Capa de datos de "qué eligió cada estudiante" (pantalla Estudiantes, solo coordinación). SOLO LECTURA.
// Lee student_preferences y la propuesta más reciente del año activo (RLS exige coordinación con aal2).
// No usa asignacion.cargar() porque esa llamada guarda estado para la pantalla Asignación y trae los historiales.

import { obtenerSupabase } from '../lib/supabase';
import { armarInscritos, type Inscrito, type PropuestaResumida } from '../lib/inscritos';
import { leerAnoActivo } from './anoEscolar';
import { leerOfertaSupabase } from './oferta';
import { leerTodo } from './paginas';
import type { Preferencias } from '../types';

export type { Inscrito };

/** Con el filtro !inner por año, cada fila trae el código del estudiante. */
interface ConEstudiante {
  students: { institutional_code: string };
}

async function listarSupabase(): Promise<Map<string, Inscrito>> {
  const sb = obtenerSupabase();
  const ano = await leerAnoActivo();
  const [oferta, filas, corridas] = await Promise.all([
    leerOfertaSupabase(ano.id),
    leerTodo<ConEstudiante & { offering_id: number }>((d, h) => sb.from('student_preferences')
      .select('student_id, offering_id, preference_rank, students!inner(school_year_id, institutional_code)')
      .eq('students.school_year_id', ano.id)
      .order('student_id').order('preference_rank').range(d, h)
      .overrideTypes<(ConEstudiante & { offering_id: number })[], { merge: false }>(), 'las preferencias'),
    leerTodo<{ id: number; status: string }>((d, h) => sb.from('assignment_runs').select('id, status')
      .eq('school_year_id', ano.id).order('id').range(d, h), 'las propuestas'),
  ]);

  const preferencias: Record<string, Preferencias> = {};
  for (const f of filas) (preferencias[f.students.institutional_code] ??= []).push(f.offering_id);

  let propuesta: PropuestaResumida | null = null;
  const actual = corridas.at(-1); // la más reciente
  if (actual) {
    const asignaciones = await leerTodo<ConEstudiante & { offering_id: number | null }>((d, h) => sb.from('assignments')
      .select('offering_id, students!inner(institutional_code)')
      .eq('run_id', actual.id)
      .order('id').range(d, h)
      .overrideTypes<(ConEstudiante & { offering_id: number | null })[], { merge: false }>(), 'las asignaciones');
    propuesta = {
      estado: actual.status === 'approved' ? 'aprobada' : 'borrador',
      asignaciones: asignaciones.map((a) => ({ codigo: a.students.institutional_code, ofertaId: a.offering_id })),
    };
  }
  return armarInscritos(preferencias, oferta, propuesta);
}

/** Lo que la pantalla Estudiantes necesita leer (las pruebas le pasan una versión en memoria). */
export interface LecturaInscritos {
  listar(): ReturnType<typeof listarSupabase>;
}

export const inscritos: LecturaInscritos = { listar: listarSupabase };
