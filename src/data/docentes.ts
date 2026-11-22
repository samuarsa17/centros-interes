// Capa de datos de los DOCENTES líderes (tabla teachers). Solo coordinación.
// - Modo real: Supabase (RLS "Solo coordinación" con aal2). Solo se elimina a un docente INACTIVO que no esté
//   registrado en ningún centro (la base de datos tampoco lo permite: center_offerings apunta a teachers).
// - Modo demostración: lista en memoria que empieza con los docentes de la oferta ficticia.
// Antes de enviar se repiten las reglas de src/lib/docentes.ts; la base de datos decide al final.
// Las pantallas nunca importan Supabase: usan `docentes`.

import { MODO_DEMO, obtenerSupabase } from '../lib/supabase';
import { MENSAJE_SIN_PERMISO, mensajeErrorBD } from '../lib/inscripcion';
import { errorDesactivar, errorEliminar, errorNombreDocente, limpiarNombre, type Docente } from '../lib/docentes';
import { leerAnoActivo } from './anoEscolar';
import { leerTodo } from './paginas';
import { repositorio } from './repositorio';

export type { Docente };

export interface RepositorioDocentes {
  /** Todos los docentes (activos e inactivos), con los centros que dirigen en el año activo. */
  listar(): Promise<Docente[]>;
  /** Registra un docente activo. Devuelve el nombre como quedó guardado. */
  crear(nombre: string): Promise<string>;
  /** Corrige el nombre. Devuelve el nombre como quedó guardado. */
  editar(id: number, nombre: string): Promise<string>;
  /** Activa o desactiva (no se puede desactivar a quien dirige un centro activo). */
  cambiarEstado(id: number, activo: boolean): Promise<void>;
  /** Elimina definitivamente a un docente inactivo que no está registrado en ningún centro. */
  eliminar(id: number): Promise<void>;
}

const MENSAJE_REPETIDO_BD = 'Ya existe un docente con ese nombre.';

function errorDeGuardado(error: { code?: string; message?: string }): Error {
  return new Error(error.code === '23505' ? MENSAJE_REPETIDO_BD : mensajeErrorBD(error));
}

// ── Supabase ─────────────────────────────────────────────────────────────────

interface FilaDocente { id: number; full_name: string; is_active: boolean }
interface FilaCentro { id: number; teacher_id: number | null; is_active: boolean; interest_centers: { name: string } | null }

class DocentesSupabase implements RepositorioDocentes {
  async listar(): Promise<Docente[]> {
    const sb = obtenerSupabase();
    const ano = await leerAnoActivo();
    const [filas, centros] = await Promise.all([
      leerTodo<FilaDocente>((d, h) => sb.from('teachers').select('id, full_name, is_active').order('id').range(d, h), 'los docentes'),
      leerTodo<FilaCentro>((d, h) => sb.from('center_offerings')
        .select('id, teacher_id, is_active, interest_centers(name)')
        .eq('school_year_id', ano.id).not('teacher_id', 'is', null)
        .order('id').range(d, h), 'la oferta'),
    ]);
    return filas.map((f) => ({
      id: f.id,
      nombre: f.full_name,
      activo: f.is_active,
      centros: centros
        .filter((c) => c.teacher_id === f.id)
        .map((c) => ({ id: c.id, nombre: c.interest_centers?.name ?? `Centro ${c.id}`, activo: c.is_active })),
    }));
  }

  async crear(nombre: string): Promise<string> {
    const error = errorNombreDocente(nombre, await this.listar());
    if (error) throw new Error(error);
    const { data, error: errorBD } = await obtenerSupabase()
      .from('teachers').insert({ full_name: limpiarNombre(nombre), is_active: true }).select('full_name');
    if (errorBD) throw errorDeGuardado(errorBD);
    if (data.length !== 1) throw new Error(MENSAJE_SIN_PERMISO);
    return data[0].full_name;
  }

  async editar(id: number, nombre: string): Promise<string> {
    const lista = await this.listar();
    if (!lista.some((d) => d.id === id)) throw new Error('Ese docente no existe. Recarga la página.');
    const error = errorNombreDocente(nombre, lista, id);
    if (error) throw new Error(error);
    const { data, error: errorBD } = await obtenerSupabase()
      .from('teachers').update({ full_name: limpiarNombre(nombre) }).eq('id', id).select('full_name');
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
}

// ── Demostración (datos simulados) ───────────────────────────────────────────

interface DocenteDemo { id: number; nombre: string; activo: boolean }
let docentesDemo: DocenteDemo[] | null = null;

/** Docentes de la demo (la primera vez, los de la oferta ficticia). También los usa la Oferta de la demo. */
export async function listaDocentesDemo(): Promise<DocenteDemo[]> {
  if (!docentesDemo) {
    const oferta = await repositorio.listarOferta();
    const nombres = [...new Set(oferta.map((o) => o.docente).filter((d): d is string => d !== null))]
      .sort((a, b) => a.localeCompare(b, 'es'));
    docentesDemo = nombres.map((nombre, i) => ({ id: i + 1, nombre, activo: true }));
  }
  return docentesDemo;
}

class DocentesSimulados implements RepositorioDocentes {
  async listar(): Promise<Docente[]> {
    const [lista, oferta] = await Promise.all([listaDocentesDemo(), repositorio.listarOferta()]);
    return lista.map((d) => ({
      ...d,
      centros: oferta.filter((o) => o.docente === d.nombre).map((o) => ({ id: o.id, nombre: o.nombre, activo: o.estado === 'activo' })),
    }));
  }

  async crear(nombre: string): Promise<string> {
    const lista = await listaDocentesDemo();
    const error = errorNombreDocente(nombre, lista);
    if (error) throw new Error(error);
    const nuevo = { id: Math.max(0, ...lista.map((d) => d.id)) + 1, nombre: limpiarNombre(nombre), activo: true };
    lista.push(nuevo);
    return nuevo.nombre;
  }

  async editar(id: number, nombre: string): Promise<string> {
    const lista = await listaDocentesDemo();
    const d = lista.find((x) => x.id === id);
    if (!d) throw new Error('Ese docente no existe. Recarga la página.');
    const error = errorNombreDocente(nombre, lista, id);
    if (error) throw new Error(error);
    const anterior = d.nombre;
    d.nombre = limpiarNombre(nombre);
    // En la demo, la oferta guarda el nombre del docente: se actualiza en sus centros.
    for (const o of await repositorio.listarOferta()) {
      if (o.docente === anterior) await repositorio.guardarOferta({ ...o, docente: d.nombre });
    }
    return d.nombre;
  }

  async cambiarEstado(id: number, activo: boolean): Promise<void> {
    const docente = (await this.listar()).find((d) => d.id === id);
    if (!docente) throw new Error('Ese docente no existe. Recarga la página.');
    if (!activo) {
      const error = errorDesactivar(docente);
      if (error) throw new Error(error);
    }
    const d = (await listaDocentesDemo()).find((x) => x.id === id)!;
    d.activo = activo;
  }

  async eliminar(id: number): Promise<void> {
    const docente = (await this.listar()).find((d) => d.id === id);
    if (!docente) throw new Error('Ese docente no existe. Recarga la página.');
    const error = errorEliminar(docente);
    if (error) throw new Error(error);
    const lista = await listaDocentesDemo();
    lista.splice(lista.findIndex((x) => x.id === id), 1);
  }
}

export const docentes: RepositorioDocentes = MODO_DEMO ? new DocentesSimulados() : new DocentesSupabase();
