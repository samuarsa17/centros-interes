// CAPA DE DATOS
// ------------
// Las pantallas NUNCA hablan directamente con la base de datos: llaman a estas funciones.
// Hoy la implementación es SIMULADA (datos en memoria, todo ficticio).
// Cuando la seguridad y la autenticación estén listas, se crea una implementación con Supabase
// que cumpla la misma interfaz `Repositorio`, y las pantallas no cambian.

import type {
  AsignacionGrupo, Estudiante, Oferta, OfertaPublica, Preferencias, Salon, Sesion,
} from '../types';
import { OFERTA_INICIAL } from './ofertaInicial';
import { claveSalon, compararSalones, esPreescolar } from './grados';

export interface Repositorio {
  iniciarSesion(usuario: string, contrasena: string): Promise<Sesion>;
  // Coordinación
  listarOferta(): Promise<Oferta[]>;
  guardarOferta(oferta: Oferta): Promise<Oferta>;
  listarEstudiantes(): Promise<Estudiante[]>;
  importarEstudiantes(nuevos: Estudiante[]): Promise<number>;
  /** Preferencias de todos los estudiantes, por código. */
  listarPreferencias(): Promise<Record<string, Preferencias>>;
  /** Un registro por cada salón de preescolar con estudiantes, con el centro asignado (o null). */
  listarAsignacionesPreescolar(): Promise<AsignacionGrupo[]>;
  /**
   * Asigna un centro a un salón de preescolar (null = quitar la asignación).
   * Rechaza el cambio si el centro no está activo, no está autorizado para el grado
   * o si con ese salón se supera el cupo.
   */
  guardarAsignacionPreescolar(salon: Salon, ofertaId: number | null): Promise<void>;
  /**
   * SOLO DEMOSTRACIÓN: da 3 preferencias aleatorias válidas (ficticias) a cada estudiante
   * que no tenga. Devuelve a cuántos. La versión con Supabase NO la tendrá.
   */
  generarPreferenciasPrueba?(): Promise<number>;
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
  /** Centro asignado a cada salón de preescolar, por claveSalon(). */
  private centroPorSalon = new Map<string, number>();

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

  async listarPreferencias() {
    await espera();
    return Object.fromEntries([...this.preferencias].map(([codigo, p]) => [codigo, [...p]]));
  }

  /** Salones de preescolar con su número de estudiantes (sin esperar la "red"). */
  private salonesPreescolar(): AsignacionGrupo[] {
    const salones = new Map<string, AsignacionGrupo>();
    for (const e of this.estudiantes) {
      if (!esPreescolar(e.grado)) continue;
      const clave = claveSalon(e);
      const actual = salones.get(clave);
      if (actual) actual.estudiantes++;
      else {
        salones.set(clave, {
          grado: e.grado, grupo: e.grupo, jornada: e.jornada,
          ofertaId: this.centroPorSalon.get(clave) ?? null, estudiantes: 1,
        });
      }
    }
    return [...salones.values()].sort(compararSalones);
  }

  async listarAsignacionesPreescolar() { await espera(); return this.salonesPreescolar(); }

  async guardarAsignacionPreescolar(salon: Salon, ofertaId: number | null) {
    await espera();
    const clave = claveSalon(salon);
    const salones = this.salonesPreescolar();
    const objetivo = salones.find((s) => claveSalon(s) === clave);
    if (!objetivo) throw new Error('Ese salón de preescolar no tiene estudiantes cargados.');
    if (ofertaId === null) { this.centroPorSalon.delete(clave); return; }

    const oferta = this.oferta.find((o) => o.id === ofertaId);
    if (!oferta || oferta.estado !== 'activo') throw new Error('El Centro de Interés no existe o no está activo.');
    if (!oferta.grados.includes(salon.grado)) throw new Error('El Centro de Interés no está autorizado para ese grado.');
    const ocupados = salones
      .filter((s) => s.ofertaId === ofertaId && claveSalon(s) !== clave)
      .reduce((suma, s) => suma + s.estudiantes, 0);
    if (ocupados + objetivo.estudiantes > oferta.cupo) {
      throw new Error(`No hay cupo suficiente en «${oferta.nombre}»: tiene ${oferta.cupo - ocupados} `
        + `cupos libres y el salón tiene ${objetivo.estudiantes} estudiantes.`);
    }
    this.centroPorSalon.set(clave, ofertaId);
  }

  async generarPreferenciasPrueba() {
    await espera();
    let generadas = 0;
    for (const e of this.estudiantes) {
      if (esPreescolar(e.grado) || (this.preferencias.get(e.codigo)?.length ?? 0) > 0) continue;
      // Mismas reglas que guardarPreferencias: activas, autorizadas para el grado, sin repetir.
      const permitidas = this.oferta.filter((o) => o.estado === 'activo' && o.grados.includes(e.grado)).map((o) => o.id);
      if (permitidas.length === 0) continue;
      for (let i = permitidas.length - 1; i > 0; i--) { // barajar (Fisher–Yates)
        const j = Math.floor(Math.random() * (i + 1));
        [permitidas[i], permitidas[j]] = [permitidas[j], permitidas[i]];
      }
      this.preferencias.set(e.codigo, permitidas.slice(0, 3));
      generadas++;
    }
    return generadas;
  }
}

export const repositorio: Repositorio = new RepositorioSimulado();
