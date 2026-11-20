// Capa de datos de ESTUDIANTES y sus CUENTAS. La pantalla "Estudiantes" solo usa `estudiantes`.
// - Modo real: tabla students del año escolar activo + Edge Functions crear-cuentas / restablecer-contrasena.
// - Modo demostración (VITE_MODO_DEMO=1): datos simulados en memoria; las cuentas también se simulan.
// Las contraseñas nunca se guardan: solo se devuelven a la pantalla.

import { FunctionsHttpError } from '@supabase/supabase-js';
import { MODO_DEMO, obtenerSupabase } from '../lib/supabase';
import { esPreescolar, normalizarGrado, normalizarJornada } from './grados';
import { repositorio } from './repositorio';
import { generarContrasena, motivoCodigoInvalido } from '../../supabase/functions/_shared/cuentas.ts';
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

/** Mensaje del error de una Edge Function (su cuerpo trae { error: "..." }). */
async function mensajeDeFuncion(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    try {
      const cuerpo = await (error.context as Response).json();
      if (typeof cuerpo?.error === 'string') return cuerpo.error;
    } catch { /* cuerpo no JSON */ }
    return `La operación falló (código ${(error.context as Response).status}).`;
  }
  return 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.';
}

class EstudiantesSupabase implements RepositorioEstudiantes {
  private async anoActivo(): Promise<number> {
    const { data, error } = await obtenerSupabase().from('school_years').select('id, year').eq('is_active', true);
    if (error) throw new Error('No se pudo leer el año escolar.');
    if (data.length !== 1) {
      throw new Error(data.length === 0
        ? 'No hay un año escolar activo. Actívalo en Supabase (school_years.is_active).'
        : 'Hay más de un año escolar activo. Deja solo uno activo en Supabase.');
    }
    return data[0].id;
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

// ── Demostración (datos simulados) ───────────────────────────────────────────

class EstudiantesSimulados implements RepositorioEstudiantes {
  private ids = new Map<string, number>();
  private conCuenta = new Set<number>();
  private siguienteId = 1;

  private idDe(codigo: string): number {
    let id = this.ids.get(codigo);
    if (id === undefined) { id = this.siguienteId++; this.ids.set(codigo, id); }
    return id;
  }

  async listar(): Promise<EstudianteRegistrado[]> {
    const lista = await repositorio.listarEstudiantes();
    return lista.map((e) => {
      const id = this.idDe(e.codigo);
      return { ...e, id, activo: true, conCuenta: this.conCuenta.has(id) };
    });
  }

  async importar(validos: Estudiante[]): Promise<ResultadoGuardado> {
    const insertados = await repositorio.importarEstudiantes(validos);
    return { insertados, repetidos: [] };
  }

  async crearCuentas(ids: number[]): Promise<ResultadoCuenta[]> {
    if (ids.length > 200) throw new Error('Máximo 200 estudiantes por llamada.');
    const porId = new Map((await this.listar()).map((e) => [e.id, e]));
    return ids.map((id): ResultadoCuenta => {
      const e = porId.get(id);
      if (!e) return { id, codigo: null, apellidos: null, nombres: null, grupo: null, resultado: 'omitida', error: 'El estudiante no existe.' };
      const base = { id, codigo: e.codigo, apellidos: e.apellidos, nombres: e.nombres, grupo: e.grupo };
      if (e.conCuenta) return { ...base, resultado: 'omitida', error: 'El estudiante ya tiene cuenta.' };
      if (esPreescolar(e.grado)) return { ...base, resultado: 'omitida', error: 'Preescolar no necesita cuenta: su docente asigna el centro.' };
      const motivo = motivoCodigoInvalido(e.codigo);
      if (motivo) return { ...base, resultado: 'error', error: motivo };
      this.conCuenta.add(id);
      return { ...base, resultado: 'creada', contrasena: generarContrasena() };
    });
  }

  async restablecerContrasena(id: number): Promise<ResultadoCuenta> {
    const e = (await this.listar()).find((x) => x.id === id);
    if (!e) throw new Error('El estudiante no existe.');
    if (!e.conCuenta) throw new Error('El estudiante no tiene cuenta.');
    return { id, codigo: e.codigo, apellidos: e.apellidos, nombres: e.nombres, grupo: e.grupo, resultado: 'creada', contrasena: generarContrasena() };
  }
}

export const estudiantes: RepositorioEstudiantes = MODO_DEMO ? new EstudiantesSimulados() : new EstudiantesSupabase();
