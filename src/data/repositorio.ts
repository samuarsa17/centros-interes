// CAPA DE DATOS
// ------------
// Las pantallas NUNCA hablan directamente con la base de datos: llaman a estas funciones.
// Hoy la implementación es SIMULADA (datos en memoria, todo ficticio).
// Cuando la seguridad y la autenticación estén listas, se crea una implementación con Supabase
// que cumpla la misma interfaz `Repositorio`, y las pantallas no cambian.

import type { Estudiante, Oferta, OfertaPublica, Preferencias, Sesion } from '../types';
import { OFERTA_INICIAL } from './ofertaInicial';

export interface Repositorio {
  iniciarSesion(usuario: string, contrasena: string): Promise<Sesion>;
  // Coordinación
  listarOferta(): Promise<Oferta[]>;
  guardarOferta(oferta: Oferta): Promise<Oferta>;
  listarEstudiantes(): Promise<Estudiante[]>;
  importarEstudiantes(nuevos: Estudiante[]): Promise<number>;
  // Estudiante
  ofertaParaEstudiante(codigo: string): Promise<OfertaPublica[]>;
  obtenerPreferencias(codigo: string): Promise<Preferencias>;
  guardarPreferencias(codigo: string, preferencias: Preferencias): Promise<void>;
}

// ---------------- Implementación simulada ----------------

/** Contraseña única de la DEMOSTRACIÓN. No se usará en el sistema real. */
export const CONTRASENA_DEMO = 'demo2027';

const ESTUDIANTES_DEMO: Estudiante[] = [
  { codigo: 'DEMO-01', apellidos: 'Prueba Uno', nombres: 'Alex', grado: '4', grupo: '4A', jornada: 'MAÑANA' },
  { codigo: 'DEMO-02', apellidos: 'Prueba Dos', nombres: 'Sam', grado: '1', grupo: '1B', jornada: 'MAÑANA' },
  { codigo: 'DEMO-03', apellidos: 'Prueba Tres', nombres: 'Dani', grado: '7', grupo: '7A', jornada: 'TARDE' },
  { codigo: 'DEMO-04', apellidos: 'Prueba Cuatro', nombres: 'Luz', grado: 'TRANSICION', grupo: 'TA', jornada: 'MAÑANA' },
  { codigo: 'DEMO-05', apellidos: 'Prueba Cinco', nombres: 'Toni', grado: '10', grupo: '10A', jornada: 'MAÑANA' },
];

const espera = () => new Promise((r) => setTimeout(r, 150)); // simula la red

class RepositorioSimulado implements Repositorio {
  private oferta: Oferta[] = structuredClone(OFERTA_INICIAL);
  private estudiantes: Estudiante[] = [...ESTUDIANTES_DEMO];
  private preferencias = new Map<string, Preferencias>();

  async iniciarSesion(usuario: string, contrasena: string): Promise<Sesion> {
    await espera();
    if (contrasena !== CONTRASENA_DEMO) throw new Error('Código o contraseña incorrectos.');
    if (usuario.trim().toLowerCase() === 'coordinacion') {
      return { rol: 'coordinacion', nombre: 'Coordinación (demo)' };
    }
    const est = this.estudiantes.find((e) => e.codigo.toLowerCase() === usuario.trim().toLowerCase());
    if (!est) throw new Error('Código o contraseña incorrectos.'); // mismo mensaje: no revela si el código existe
    return { rol: 'estudiante', estudiante: est };
  }

  async listarOferta() { await espera(); return structuredClone(this.oferta); }

  async guardarOferta(oferta: Oferta) {
    await espera();
    if (oferta.id === 0) {
      const nueva = { ...oferta, id: Math.max(0, ...this.oferta.map((o) => o.id)) + 1 };
      this.oferta.push(nueva);
      return structuredClone(nueva);
    }
    this.oferta = this.oferta.map((o) => (o.id === oferta.id ? oferta : o));
    return structuredClone(oferta);
  }

  async listarEstudiantes() { await espera(); return [...this.estudiantes]; }

  async importarEstudiantes(nuevos: Estudiante[]) {
    await espera();
    const existentes = new Set(this.estudiantes.map((e) => e.codigo));
    const aAgregar = nuevos.filter((e) => !existentes.has(e.codigo));
    this.estudiantes.push(...aAgregar);
    return aAgregar.length;
  }

  async ofertaParaEstudiante(codigo: string): Promise<OfertaPublica[]> {
    await espera();
    const est = this.estudiantes.find((e) => e.codigo === codigo);
    if (!est) return [];
    // Solo ofertas activas, autorizadas para su grado, y SIN docente ni cupo.
    return this.oferta
      .filter((o) => o.estado === 'activo' && o.grados.includes(est.grado))
      .map(({ id, lineaFormacion, eje, nombre }) => ({ id, lineaFormacion, eje, nombre }));
  }

  async obtenerPreferencias(codigo: string) { await espera(); return [...(this.preferencias.get(codigo) ?? [])]; }

  async guardarPreferencias(codigo: string, preferencias: Preferencias) {
    await espera();
    // Las mismas reglas que valida el trigger de la base de datos:
    const permitidas = new Set((await this.ofertaParaEstudiante(codigo)).map((o) => o.id));
    if (preferencias.length !== Math.min(3, permitidas.size)) throw new Error('Debes elegir tres opciones.');
    if (new Set(preferencias).size !== preferencias.length) throw new Error('No puedes repetir un Centro de Interés.');
    if (preferencias.some((id) => !permitidas.has(id))) {
      throw new Error('El Centro de Interés no está autorizado para tu grado.');
    }
    this.preferencias.set(codigo, [...preferencias]);
  }
}

export const repositorio: Repositorio = new RepositorioSimulado();
