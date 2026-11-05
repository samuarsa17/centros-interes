// CAPA DE DATOS
// ------------
// Las pantallas NUNCA hablan directamente con la base de datos: llaman a estas funciones.
// Hoy la implementación es SIMULADA (datos en memoria, todo ficticio).
// Cuando la seguridad y la autenticación estén listas, se crea una implementación con Supabase
// que cumpla la misma interfaz `Repositorio`, y las pantallas no cambian.

import type {
  AsignacionGrupo, AsignacionPropuesta, CambioHistorial, Estudiante, Oferta, OfertaPublica,
  Preferencias, Propuesta, Salon, Sesion,
} from '../types';
import type { ResultadoAsignacion } from '../lib/asignacion';
import { errorMotivo, validarAjuste } from '../lib/ajustes';
import { OFERTA_INICIAL } from './ofertaInicial';
import { claveSalon, compararSalones, esPreescolar } from './grados';

export interface Repositorio {
  iniciarSesion(usuario: string, contrasena: string): Promise<Sesion>;
  cerrarSesion(): Promise<void>;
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
   * Rechaza el cambio si el centro no está activo, no está autorizado para el grado,
   * si con ese salón se supera el cupo o si la propuesta está aprobada.
   */
  guardarAsignacionPreescolar(salon: Salon, ofertaId: number | null): Promise<void>;
  /**
   * SOLO DEMOSTRACIÓN: da 3 preferencias aleatorias válidas (ficticias) a cada estudiante
   * que no tenga. Devuelve a cuántos. La versión con Supabase NO la tendrá.
   */
  generarPreferenciasPrueba?(): Promise<number>;

  // Propuesta de asignación (solo coordinación). Quién y cuándo los pone la capa de datos.
  /** La propuesta actual, o null si aún no se ha generado ninguna. */
  obtenerPropuesta(): Promise<Propuesta | null>;
  /** Guarda lo que generó el algoritmo como BORRADOR (reemplaza el borrador anterior). */
  guardarPropuesta(resultado: ResultadoAsignacion): Promise<Propuesta>;
  /** Ajuste manual: valida cupo, grado y oferta activa, y lo registra en el historial. */
  ajustarAsignacion(codigo: string, ofertaId: number, motivo: string): Promise<Propuesta>;
  aprobarPropuesta(): Promise<Propuesta>;
  /** Vuelve a borrador una propuesta aprobada. Exige motivo. */
  reabrirPropuesta(motivo: string): Promise<Propuesta>;
  /** Historial de cambios, del más reciente al más antiguo. */
  listarHistorial(): Promise<CambioHistorial[]>;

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

const MENSAJE_APROBADA = 'La propuesta está aprobada. Para hacer cambios, primero reábrela.';

export class RepositorioSimulado implements Repositorio {
  private oferta: Oferta[] = structuredClone(OFERTA_INICIAL);
  private estudiantes: Estudiante[];
  private preferencias = new Map<string, Preferencias>();
  /** Centro asignado a cada salón de preescolar, por claveSalon(). */
  private centroPorSalon = new Map<string, number>();
  private sesion: Sesion | null = null;
  private propuesta: Propuesta | null = null;
  private historial: CambioHistorial[] = [];
  private readonly latenciaMs: number;

  /**
   * @param latenciaMs espera falsa de "red" en cada llamada (las pruebas usan 0).
   * @param estudiantesIniciales por defecto, los 5 estudiantes DEMO (la simulación arranca sin ellos).
   */
  constructor(latenciaMs = 150, estudiantesIniciales: readonly Estudiante[] = ESTUDIANTES_DEMO) {
    this.latenciaMs = latenciaMs;
    this.estudiantes = [...estudiantesIniciales];
  }

  private espera() {
    return this.latenciaMs === 0 ? Promise.resolve() : new Promise((r) => setTimeout(r, this.latenciaMs));
  }

  /** Nombre de quien está conectado como coordinación; si no, rechaza la operación. */
  private usuarioCoordinacion(): string {
    if (this.sesion?.rol !== 'coordinacion') throw new Error('Solo coordinación puede hacer este cambio.');
    return this.sesion.nombre;
  }

  private exigirNoAprobada() {
    if (this.propuesta?.estado === 'aprobada') throw new Error(MENSAJE_APROBADA);
  }

  private registrar(usuario: string, cambio: Omit<CambioHistorial, 'id' | 'fecha' | 'usuario'>) {
    this.historial.push({ id: this.historial.length + 1, fecha: new Date().toISOString(), usuario, ...cambio });
  }

  async iniciarSesion(usuario: string, contrasena: string): Promise<Sesion> {
    await this.espera();
    if (contrasena !== CONTRASENA_DEMO) throw new Error('Código o contraseña incorrectos.');
    if (usuario.trim().toLowerCase() === 'coordinacion') {
      this.sesion = { rol: 'coordinacion', nombre: 'Coordinación (demo)' };
      return structuredClone(this.sesion);
    }
    const est = this.estudiantes.find((e) => e.codigo.toLowerCase() === usuario.trim().toLowerCase());
    if (!est) throw new Error('Código o contraseña incorrectos.'); // mismo mensaje: no revela si el código existe
    this.sesion = { rol: 'estudiante', estudiante: est };
    return structuredClone(this.sesion);
  }

  async cerrarSesion() { await this.espera(); this.sesion = null; }

  async listarOferta() { await this.espera(); return structuredClone(this.oferta); }

  async guardarOferta(oferta: Oferta) {
    await this.espera();
    if (oferta.id === 0) {
      const nueva = { ...oferta, id: Math.max(0, ...this.oferta.map((o) => o.id)) + 1 };
      this.oferta.push(nueva);
      return structuredClone(nueva);
    }
    this.oferta = this.oferta.map((o) => (o.id === oferta.id ? oferta : o));
    return structuredClone(oferta);
  }

  async listarEstudiantes() { await this.espera(); return [...this.estudiantes]; }

  async importarEstudiantes(nuevos: Estudiante[]) {
    await this.espera();
    const existentes = new Set(this.estudiantes.map((e) => e.codigo));
    const aAgregar = nuevos.filter((e) => !existentes.has(e.codigo));
    this.estudiantes.push(...aAgregar);
    return aAgregar.length;
  }

  async ofertaParaEstudiante(codigo: string): Promise<OfertaPublica[]> {
    await this.espera();
    const est = this.estudiantes.find((e) => e.codigo === codigo);
    if (!est) return [];
    // Solo ofertas activas, autorizadas para su grado, y SIN docente ni cupo.
    return this.oferta
      .filter((o) => o.estado === 'activo' && o.grados.includes(est.grado))
      .map(({ id, lineaFormacion, eje, nombre }) => ({ id, lineaFormacion, eje, nombre }));
  }

  async obtenerPreferencias(codigo: string) { await this.espera(); return [...(this.preferencias.get(codigo) ?? [])]; }

  async guardarPreferencias(codigo: string, preferencias: Preferencias) {
    await this.espera();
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
    await this.espera();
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

  async listarAsignacionesPreescolar() { await this.espera(); return this.salonesPreescolar(); }

  async guardarAsignacionPreescolar(salon: Salon, ofertaId: number | null) {
    await this.espera();
    this.exigirNoAprobada();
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
    await this.espera();
    this.exigirNoAprobada();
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

  // ─── Propuesta de asignación ───────────────────────────────────────────────

  async obtenerPropuesta() { await this.espera(); return structuredClone(this.propuesta); }

  async guardarPropuesta(resultado: ResultadoAsignacion) {
    await this.espera();
    const usuario = this.usuarioCoordinacion();
    this.exigirNoAprobada();
    const descartados = this.propuesta?.asignaciones.filter((a) => a.origen === 'manual').length ?? 0;

    const asignaciones: AsignacionPropuesta[] = [
      ...resultado.asignaciones.map((a): AsignacionPropuesta => ({
        codigo: a.codigo,
        ofertaId: a.ofertaId,
        origen: a.via === 'fijada' ? 'preescolar' : 'algoritmo',
        ronda: a.ronda === 'fijada' ? null : a.ronda,
        motivoPendiente: null,
      })),
      ...resultado.pendientes.map((p): AsignacionPropuesta => ({
        codigo: p.codigo, ofertaId: null, origen: null, ronda: null, motivoPendiente: p.motivo,
      })),
    ].sort((a, b) => (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0));

    this.propuesta = {
      estado: 'borrador',
      semilla: resultado.semilla,
      proporcionalPorGrupo: resultado.proporcionalPorGrupo,
      generadaEn: new Date().toISOString(),
      generadaPor: usuario,
      aprobadaEn: null,
      aprobadaPor: null,
      asignaciones,
      advertencias: [...resultado.advertencias],
      sorteos: structuredClone(resultado.sorteos),
    };
    this.registrar(usuario, {
      tipo: 'generacion', codigo: null, ofertaAnteriorId: null, ofertaNuevaId: null, motivo: null,
      detalle: `Semilla ${resultado.semilla} · reparto proporcional: ${resultado.proporcionalPorGrupo ? 'sí' : 'no'}`
        + ` · ${resultado.resumen.pendientes} pendientes`
        + (descartados > 0 ? ` · se descartaron ${descartados} ajustes manuales del borrador anterior` : ''),
    });
    return structuredClone(this.propuesta);
  }

  async ajustarAsignacion(codigo: string, ofertaId: number, motivo: string) {
    await this.espera();
    const usuario = this.usuarioCoordinacion();
    if (!this.propuesta) throw new Error('Primero genera una propuesta.');
    const estudiante = this.estudiantes.find((e) => e.codigo === codigo);
    if (!estudiante) throw new Error('El estudiante no existe.');

    // Se vuelve a validar aquí aunque la pantalla ya lo haya hecho.
    const validacion = validarAjuste({
      estadoPropuesta: this.propuesta.estado, estudiante, ofertaNuevaId: ofertaId, motivo,
      ofertas: this.oferta, asignaciones: this.propuesta.asignaciones,
    });
    if (!validacion.ok) throw new Error(validacion.error);

    const nueva: AsignacionPropuesta = { codigo, ofertaId, origen: 'manual', ronda: null, motivoPendiente: null };
    const actual = this.propuesta.asignaciones.find((a) => a.codigo === codigo);
    const anterior = actual?.ofertaId ?? null;
    if (actual) Object.assign(actual, nueva);
    else this.propuesta.asignaciones.push(nueva); // estudiante cargado después de generar la propuesta

    this.registrar(usuario, {
      tipo: 'ajuste', codigo, ofertaAnteriorId: anterior, ofertaNuevaId: ofertaId, motivo: motivo.trim(), detalle: null,
    });
    return structuredClone(this.propuesta);
  }

  async aprobarPropuesta() {
    await this.espera();
    const usuario = this.usuarioCoordinacion();
    if (!this.propuesta) throw new Error('No hay propuesta para aprobar.');
    if (this.propuesta.estado === 'aprobada') throw new Error('La propuesta ya está aprobada.');
    const pendientes = this.propuesta.asignaciones.filter((a) => a.ofertaId === null).length;
    this.propuesta.estado = 'aprobada';
    this.propuesta.aprobadaEn = new Date().toISOString();
    this.propuesta.aprobadaPor = usuario;
    this.registrar(usuario, {
      tipo: 'aprobacion', codigo: null, ofertaAnteriorId: null, ofertaNuevaId: null, motivo: null,
      detalle: `Aprobada con ${pendientes} pendientes`,
    });
    return structuredClone(this.propuesta);
  }

  async reabrirPropuesta(motivo: string) {
    await this.espera();
    const usuario = this.usuarioCoordinacion();
    if (this.propuesta?.estado !== 'aprobada') throw new Error('Solo se puede reabrir una propuesta aprobada.');
    const error = errorMotivo(motivo);
    if (error) throw new Error(error);
    this.propuesta.estado = 'borrador';
    this.propuesta.aprobadaEn = null;
    this.propuesta.aprobadaPor = null;
    this.registrar(usuario, {
      tipo: 'reapertura', codigo: null, ofertaAnteriorId: null, ofertaNuevaId: null, motivo: motivo.trim(), detalle: null,
    });
    return structuredClone(this.propuesta);
  }

  async listarHistorial() { await this.espera(); return structuredClone(this.historial).reverse(); }
}

export const repositorio: Repositorio = new RepositorioSimulado();
