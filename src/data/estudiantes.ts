// Capa de datos de ESTUDIANTES y sus CUENTAS. La pantalla "Estudiantes" solo usa `estudiantes`.
// - Modo real: tabla students del año escolar activo + Edge Functions crear-cuentas / restablecer-contrasena.
// Las contraseñas nunca se guardan: solo se devuelven a la pantalla.

import { FunctionsHttpError } from '@supabase/supabase-js';
import { obtenerSupabase } from '../lib/supabase';
import { leerAnoActivo } from './anoEscolar';
import { normalizarGrado, normalizarJornada } from './grados';
import type { CodigoGrado, Estudiante, EstudianteRegistrado, Jornada, ResultadoCuenta } from '../types';

/** Mismo texto que usa la revisión del Excel (src/lib/excel.ts) para un código ya cargado. */
export const MENSAJE_CODIGO_REPETIDO = 'Este código ya está cargado en el sistema';

export interface ResultadoGuardado {
  insertados: number;
  /** Códigos que ya existían en el año (detectados al guardar, p. ej. por otra importación simultánea). */
  repetidos: { codigo: string; motivo: string }[];
}

export interface RepositorioEstudiantes {
  /** Estudiantes del año escolar activo. */
  listar(): Promise<EstudianteRegistrado[]>;
  /** Guarda los estudiantes válidos del Excel en el año activo. Los repetidos no se insertan. */
  importar(validos: Estudiante[]): Promise<ResultadoGuardado>;
  /** Crea las cuentas (máximo 200 ids por llamada). */
  crearCuentas(ids: number[]): Promise<ResultadoCuenta[]>;
  /** Contraseña nueva para un estudiante con cuenta (se devuelve una sola vez). */
  restablecerContrasena(id: number): Promise<ResultadoCuenta>;
}

// ── Supabase ─────────────────────────────────────────────────────────────────

const COLUMNAS = 'id, institutional_code, last_names, first_names, grade, school_group, school_shift, is_active, auth_user_id';
const TAMANO_PAGINA = 1000; // Supabase devuelve como máximo 1000 filas por consulta
const TAMANO_INSERCION = 500;

interface FilaStudents {
  id: number;
  institutional_code: string;
  last_names: string;
  first_names: string;
  grade: string;
  school_group: string | null;
  school_shift: string | null;
  is_active: boolean;
  auth_user_id: string | null;
}

function aRegistrado(f: FilaStudents): EstudianteRegistrado {
  return {
    id: f.id,
    codigo: f.institutional_code,
    apellidos: f.last_names,
    nombres: f.first_names,
    grado: (normalizarGrado(f.grade) ?? f.grade) as CodigoGrado,
    grupo: f.school_group ?? '',
    jornada: (normalizarJornada(f.school_shift) ?? f.school_shift ?? '') as Jornada,
    activo: f.is_active,
    conCuenta: f.auth_user_id !== null,
  };
}

/** Mensaje del error de una Edge Function (su cuerpo trae { error: "..." }). También lo usa docentes.ts. */
export async function mensajeDeFuncion(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const cuerpo = await (error.context as Response).json();
      if (typeof cuerpo?.error === 'string') return cuerpo.error;
    } catch { /* cuerpo no JSON */ }
    return `La operación falló (código ${(error.context as Response).status}).`;
  }
  // Sin respuesta: no hay internet o el navegador bloqueó la llamada porque la app se abrió desde una dirección no
  // autorizada (por ejemplo una vista previa de Cloudflare; ver ORIGENES_PERMITIDOS).
  return 'No se pudo comunicar con el servidor. Revisa tu internet. Si abriste la app desde otra dirección (por ejemplo '
    + 'una vista previa), usa el sitio oficial https://centros-interes-sfa.pages.dev o tu computador (localhost:5173).';
}

class EstudiantesSupabase implements RepositorioEstudiantes {
  private async anoActivo(): Promise<number> {
    return (await leerAnoActivo()).id;
  }

  async listar(): Promise<EstudianteRegistrado[]> {
    const ano = await this.anoActivo();
    const filas: FilaStudents[] = [];
    for (let desde = 0; ; desde += TAMANO_PAGINA) {
      const { data, error } = await obtenerSupabase()
        .from('students').select(COLUMNAS).eq('school_year_id', ano)
        .order('id').range(desde, desde + TAMANO_PAGINA - 1);
      if (error) throw new Error('No se pudo leer la lista de estudiantes.');
      filas.push(...(data as FilaStudents[]));
      if (data.length < TAMANO_PAGINA) break;
    }
    return filas.map(aRegistrado);
  }

  async importar(validos: Estudiante[]): Promise<ResultadoGuardado> {
    const ano = await this.anoActivo();
    const aFila = (e: Estudiante) => ({
      school_year_id: ano,
      institutional_code: e.codigo,
      last_names: e.apellidos,
      first_names: e.nombres,
      grade: e.grado,
      school_group: e.grupo,
      school_shift: e.jornada,
    });

    const resultado: ResultadoGuardado = { insertados: 0, repetidos: [] };
    for (let i = 0; i < validos.length; i += TAMANO_INSERCION) {
      const bloque = validos.slice(i, i + TAMANO_INSERCION);
      const { error } = await obtenerSupabase().from('students').insert(bloque.map(aFila));
      if (!error) { resultado.insertados += bloque.length; continue; }
      if (error.code !== '23505') throw new Error(`No se pudieron guardar los estudiantes (${error.code ?? 'sin código'}).`);

      // 23505 = código repetido en el año (restricción UNIQUE). El bloque entero se rechazó:
      // se reintenta uno por uno para guardar los demás y saber cuáles estaban repetidos.
      for (const e of bloque) {
        const uno = await obtenerSupabase().from('students').insert(aFila(e));
        if (!uno.error) resultado.insertados++;
        else if (uno.error.code === '23505') resultado.repetidos.push({ codigo: e.codigo, motivo: MENSAJE_CODIGO_REPETIDO });
        else throw new Error(`No se pudo guardar el estudiante ${e.codigo} (${uno.error.code ?? 'sin código'}).`);
      }
    }
    return resultado;
  }

  async crearCuentas(ids: number[]): Promise<ResultadoCuenta[]> {
    const { data, error } = await obtenerSupabase().functions.invoke('crear-cuentas', { body: { ids } });
    if (error) throw new Error(await mensajeDeFuncion(error));
    return (data as { resultados: ResultadoCuenta[] }).resultados;
  }

  async restablecerContrasena(id: number): Promise<ResultadoCuenta> {
    const { data, error } = await obtenerSupabase().functions.invoke('restablecer-contrasena', { body: { id } });
    if (error) throw new Error(await mensajeDeFuncion(error));
    const r = data as Omit<ResultadoCuenta, 'resultado'>;
    return { ...r, resultado: 'creada' };
  }
}

export const estudiantes: RepositorioEstudiantes = new EstudiantesSupabase();
