// El año escolar activo (school_years.is_active = true). Debe haber exactamente uno.
// Lo usan las capas de datos de estudiantes y de inscripción.

import { obtenerSupabase } from '../lib/supabase';

export interface AnoActivo {
  id: number;
  abre: string | null;
  cierra: string | null;
}

export async function leerAnoActivo(): Promise<AnoActivo> {
  const { data, error } = await obtenerSupabase()
    .from('school_years')
    .select('id, enrollment_opens_at, enrollment_closes_at')
    .eq('is_active', true);
  if (error) throw new Error('No se pudo leer el año escolar.');
  if (data.length !== 1) {
    throw new Error(data.length === 0
      ? 'No hay un año escolar activo. Actívalo en Supabase (school_years.is_active).'
      : 'Hay más de un año escolar activo. Deja solo uno activo en Supabase.');
  }
  const f = data[0];
  return { id: f.id, abre: f.enrollment_opens_at, cierra: f.enrollment_closes_at };
}
