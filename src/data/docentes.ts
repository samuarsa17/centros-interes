// Capa de datos de los DOCENTES líderes (tabla teachers) y de sus CUENTAS. Solo coordinación.
// Las cuentas (entrar con el correo institucional, rol "docente") las crea, restablece y quita la Edge Function
// cuentas-docentes; las contraseñas nunca se guardan: solo se devuelven a la pantalla.
// Supabase solo deja trabajar a coordinación con aal2 (RLS). Solo se elimina a un docente INACTIVO que no esté
//   registrado en ningún centro (la base de datos tampoco lo permite: center_offerings apunta a teachers).
// Antes de enviar se repiten las reglas de src/lib/docentes.ts; la base de datos decide al final.
// Las pantallas nunca importan Supabase: usan `docentes`.

import { obtenerSupabase } from '../lib/supabase';
import { MENSAJE_SIN_PERMISO, mensajeErrorBD } from '../lib/inscripcion';
import {
  errorCorreoDocente, errorCrearCuenta, errorDesactivar, errorEliminar, errorNombreDocente, limpiarCorreo, limpiarNombre,
  type Docente,
} from '../lib/docentes';
import { mensajeDeFuncion } from './estudiantes';
import { leerAnoActivo } from './anoEscolar';
import { leerTodo } from './paginas';

export type { Docente };

/** Lo que devuelve la Edge Function al crear o restablecer (la contraseña, UNA sola vez). */
export interface CuentaDocente {
  id: number;
  nombre: string;
  correo: string;
  contrasena: string;
}

export interface RepositorioDocentes {
  /** Todos los docentes (activos e inactivos), con los centros que dirigen en el año activo. */
  listar(): Promise<Docente[]>;
  /** Registra un docente activo (el correo es opcional). Devuelve el nombre como quedó guardado. */
  crear(nombre: string, correo: string): Promise<string>;
  /** Corrige el nombre y el correo. Devuelve el nombre como quedó guardado. */
  editar(id: number, nombre: string, correo: string): Promise<string>;
  /** Activa o desactiva (no se puede desactivar a quien dirige un centro activo). */
  cambiarEstado(id: number, activo: boolean): Promise<void>;
  /** Elimina definitivamente a un docente inactivo que no está registrado en ningún centro. */
  eliminar(id: number): Promise<void>;
  /** Crea la cuenta (activo, con correo y sin cuenta). Devuelve la contraseña una sola vez. */
  crearCuenta(id: number): Promise<CuentaDocente>;
  /** Contraseña nueva para un docente con cuenta. Devuelve la contraseña una sola vez. */
  restablecerContrasena(id: number): Promise<CuentaDocente>;
  /** Borra la cuenta (el docente se conserva): para cambiar el correo o poder eliminarlo. */
  quitarCuenta(id: number): Promise<void>;
}

const MENSAJE_REPETIDO_BD = 'Ya existe un docente con ese nombre.';

function errorDeGuardado(error: { code?: string; message?: string }): Error {
  const correo = (error.message ?? '').includes('email');
  if (error.code === '23505') return new Error(correo ? 'Ya existe un docente con ese correo.' : MENSAJE_REPETIDO_BD);
  if (error.code === '23514' && correo) return new Error('El correo no tiene un formato válido.');
  return new Error(mensajeErrorBD(error));
}

/** Llama a la Edge Function cuentas-docentes. */
async function cuentaDocente(accion: 'crear' | 'restablecer' | 'quitar', id: number): Promise<CuentaDocente> {
  const { data, error } = await obtenerSupabase().functions.invoke('cuentas-docentes', { body: { accion, id } });
  if (error) throw new Error(await mensajeDeFuncion(error));
  return data as CuentaDocente;
}

// ── Supabase ─────────────────────────────────────────────────────────────────

interface FilaDocente { id: number; full_name: string; email: string | null; is_active: boolean; auth_user_id: string | null }
interface FilaCentro { id: number; teacher_id: number | null; is_active: boolean; interest_centers: { name: string } | null }

class DocentesSupabase implements RepositorioDocentes {
  async listar(): Promise<Docente[]> {
    const sb = obtenerSupabase();
    const ano = await leerAnoActivo();
    const [filas, centros] = await Promise.all([
      leerTodo<FilaDocente>((d, h) => sb.from('teachers').select('id, full_name, email, is_active, auth_user_id').order('id').range(d, h), 'los docentes'),
      leerTodo<FilaCentro>((d, h) => sb.from('center_offerings')
        .select('id, teacher_id, is_active, interest_centers(name)')
        .eq('school_year_id', ano.id).not('teacher_id', 'is', null)
        .order('id').range(d, h), 'la oferta'),
    ]);
    return filas.map((f) => ({
      id: f.id,
      nombre: f.full_name,
      activo: f.is_active,
      correo: limpiarCorreo(f.email),
      conCuenta: f.auth_user_id !== null,
      centros: centros
        .filter((c) => c.teacher_id === f.id)
        .map((c) => ({ id: c.id, nombre: c.interest_centers?.name ?? `Centro ${c.id}`, activo: c.is_active })),
    }));
  }

  async crear(nombre: string, correo: string): Promise<string> {
    const lista = await this.listar();
    const error = errorNombreDocente(nombre, lista) ?? errorCorreoDocente(correo, lista);
    if (error) throw new Error(error);
    const { data, error: errorBD } = await obtenerSupabase()
      .from('teachers').insert({ full_name: limpiarNombre(nombre), email: limpiarCorreo(correo), is_active: true })
      .select('full_name');
    if (errorBD) throw errorDeGuardado(errorBD);
    if (data.length !== 1) throw new Error(MENSAJE_SIN_PERMISO);
    return data[0].full_name;
  }

  async editar(id: number, nombre: string, correo: string): Promise<string> {
    const lista = await this.listar();
    if (!lista.some((d) => d.id === id)) throw new Error('Ese docente no existe. Recarga la página.');
    const error = errorNombreDocente(nombre, lista, id) ?? errorCorreoDocente(correo, lista, id);
    if (error) throw new Error(error);
    const { data, error: errorBD } = await obtenerSupabase()
      .from('teachers').update({ full_name: limpiarNombre(nombre), email: limpiarCorreo(correo) }).eq('id', id)
      .select('full_name');
    if (errorBD) throw errorDeGuardado(errorBD);
    if (data.length !== 1) throw new Error(MENSAJE_SIN_PERMISO);
    return data[0].full_name;
  }

  async cambiarEstado(id: number, activo: boolean): Promise<void> {
    const docente = (await this.listar()).find((d) => d.id === id);
    if (!docente) throw new Error('Ese docente no existe. Recarga la página.');
    if (!activo) {
      const error = errorDesactivar(docente);
      if (error) throw new Error(error);
    }
    const { data, error: errorBD } = await obtenerSupabase()
      .from('teachers').update({ is_active: activo }).eq('id', id).select('id');
    if (errorBD) throw new Error(mensajeErrorBD(errorBD));
    if (data.length !== 1) throw new Error(MENSAJE_SIN_PERMISO);
  }

  async eliminar(id: number): Promise<void> {
    const sb = obtenerSupabase();
    const docente = (await this.listar()).find((d) => d.id === id);
    if (!docente) throw new Error('Ese docente no existe. Recarga la página.');
    const error = errorEliminar(docente);
    if (error) throw new Error(error);
    // listar() solo trae los centros del año activo: aquí se revisan TODOS los años.
    const otros = await sb.from('center_offerings').select('id', { count: 'exact', head: true }).eq('teacher_id', id);
    if (otros.error) throw new Error('No se pudo revisar si el docente está registrado en algún centro.');
    if ((otros.count ?? 0) > 0) {
      throw new Error(`No puedes eliminar a ${docente.nombre}: sigue registrado como docente de un centro de otro año escolar.`);
    }
    const { data, error: errorBD } = await sb.from('teachers').delete().eq('id', id).select('id');
    if (errorBD) {
      // 23503: algún centro todavía apunta a este docente.
      if (errorBD.code === '23503') throw new Error(`No puedes eliminar a ${docente.nombre}: sigue registrado en un Centro de Interés.`);
      throw new Error(mensajeErrorBD(errorBD));
    }
    if (data.length !== 1) throw new Error(MENSAJE_SIN_PERMISO);
  }

  async crearCuenta(id: number): Promise<CuentaDocente> {
    const docente = (await this.listar()).find((d) => d.id === id);
    if (!docente) throw new Error('Ese docente no existe. Recarga la página.');
    const error = errorCrearCuenta(docente); // la Edge Function lo revisa otra vez
    if (error) throw new Error(error);
    return cuentaDocente('crear', id);
  }

  restablecerContrasena(id: number): Promise<CuentaDocente> {
    return cuentaDocente('restablecer', id);
  }

  async quitarCuenta(id: number): Promise<void> {
    await cuentaDocente('quitar', id);
  }
}

export const docentes: RepositorioDocentes = new DocentesSupabase();
