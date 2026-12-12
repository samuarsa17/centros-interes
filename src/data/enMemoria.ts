// Implementaciones EN MEMORIA de las interfaces de la capa de datos. Solo las usan las PRUEBAS de las pantallas
// (src/pages/*.test.tsx); la app publicada usa siempre las clases …Supabase.
//
// Por qué existen: cada pantalla depende de una INTERFAZ (RepositorioDocentes, RepositorioOferta, …), no de una clase
// concreta. Así, la misma pantalla funciona con dos implementaciones (polimorfismo): la de Supabase en la app y estas,
// con datos ficticios en memoria, en las pruebas automáticas. No se conectan a internet ni a ninguna base de datos.
//
// Aplican las MISMAS reglas puras de src/lib que las clases de Supabase repiten antes de enviar; lo que en la app
// decide al final la base de datos (RLS, triggers), aquí no existe.

import type { DatosOferta, DocenteParaElegir, RepositorioOferta } from './oferta';
import { contextoNuevaDe } from './oferta';
import type { RepositorioDocentes, CuentaDocente } from './docentes';
import { MENSAJE_CODIGO_REPETIDO, type RepositorioEstudiantes, type ResultadoGuardado } from './estudiantes';
import type { FechasCoordinacion, InscripcionEstudiante } from './inscripcion';
import type { LecturaInscritos } from './inscritos';
import type { DatosAsignacion, RepositorioAsignacion } from './asignacion';
import { claveSalon, esPreescolar } from './grados';
import {
  errorCambioOferta, errorDocenteElegido, errorNuevaOferta, estadoOferta, prepararNuevaOferta,
  type CambiosOferta, type NuevaOferta,
} from '../lib/oferta';
import {
  errorCorreoDocente, errorCrearCuenta, errorDesactivar, errorEliminar, errorNombreDocente, limpiarCorreo, limpiarNombre,
  type Docente,
} from '../lib/docentes';
import { estadoInscripcion, validarFechas, MENSAJE_GENERAL, type FechasInscripcion } from '../lib/inscripcion';
import { armarInscritos, type Inscrito } from '../lib/inscritos';
import { errorMotivo, validarAjuste } from '../lib/ajustes';
import type { ResultadoAsignacion } from '../lib/asignacion';
import { errorCentroSalon, salonesPreescolar } from '../lib/preescolar';
import type {
  CambioHistorial, Estudiante, EstudianteRegistrado, EventoPropuesta, Oferta, OfertaPublica, Preferencias, Propuesta,
  ResultadoCuenta, Salon,
} from '../types';

/** Contraseña fija de las cuentas "creadas" en memoria (ficticia; nunca llega a Supabase). */
export const CONTRASENA_DE_PRUEBA = 'Prueba2345';
/** Cuenta con la que "trabaja" coordinación en memoria (dominio reservado .invalid). */
export const USUARIO_DE_PRUEBA = 'coordinacion@colegio.invalid (tú)';

const copia = <T>(x: T): T => structuredClone(x);

// ── Inscripción del estudiante ───────────────────────────────────────────────

export class InscripcionEnMemoria implements InscripcionEstudiante {
  /** true = simula que no hay internet: todo falla con el mensaje general. */
  desconectado = false;

  private estudiante: Estudiante | null;
  private oferta: OfertaPublica[];
  private preferencias: Preferencias;
  fechas: FechasInscripcion;

  constructor(estudiante: Estudiante | null, oferta: OfertaPublica[], preferencias: Preferencias, fechas: FechasInscripcion) {
    this.estudiante = estudiante;
    this.oferta = oferta;
    this.preferencias = preferencias;
    this.fechas = fechas;
  }

  private revisarConexion() {
    if (this.desconectado) throw new Error(MENSAJE_GENERAL);
  }

  async miEstudiante() { this.revisarConexion(); return copia(this.estudiante); }
  async miOferta() { this.revisarConexion(); return copia(this.oferta); }
  async misPreferencias() { this.revisarConexion(); return [...this.preferencias]; }
  async misFechas() { this.revisarConexion(); return { ...this.fechas }; }

  /** Mismas condiciones que guardar_mis_preferencias() en la base de datos. */
  async guardarMisPreferencias(ids: Preferencias): Promise<void> {
    this.revisarConexion();
    if (estadoInscripcion(this.fechas) !== 'abierta') throw new Error('La inscripción no está abierta.');
    if (new Set(ids).size !== ids.length) throw new Error('No puedes repetir un Centro de Interés.');
    const esperadas = Math.min(3, this.oferta.length);
    if (ids.length !== esperadas) throw new Error(`Debes elegir ${esperadas} Centros de Interés.`);
    if (ids.some((id) => !this.oferta.some((o) => o.id === id))) throw new Error('Ese Centro de Interés no está disponible para tu grado.');
    this.preferencias = [...ids];
  }

  /** Lo guardado (para revisar en las pruebas). */
  guardadas(): Preferencias { return [...this.preferencias]; }
}

// ── Fechas de inscripción (coordinación) ─────────────────────────────────────

export class FechasEnMemoria implements FechasCoordinacion {
  private fechas: FechasInscripcion;

  constructor(fechas: FechasInscripcion = { abre: null, cierra: null }) {
    this.fechas = fechas;
  }

  async leer() { return { ...this.fechas }; }

  async guardar(f: FechasInscripcion): Promise<FechasInscripcion> {
    const error = validarFechas(f);
    if (error) throw new Error(error);
    this.fechas = { ...f };
    return { ...this.fechas };
  }
}

// ── Oferta ───────────────────────────────────────────────────────────────────

export class OfertaEnMemoria implements RepositorioOferta {
  private datos: DatosOferta;
  private siguienteId: number;

  constructor(datos: DatosOferta) {
    this.datos = datos;
    this.siguienteId = Math.max(0, ...datos.oferta.map((o) => o.id)) + 1;
  }

  async cargar(): Promise<DatosOferta> { return copia(this.datos); }

  async actualizar(id: number, cambios: CambiosOferta): Promise<void> {
    const actual = this.datos.oferta.find((o) => o.id === id);
    if (!actual) throw new Error('Ese Centro de Interés no existe en el año escolar activo.');
    const ctx = { propuestaAprobada: this.datos.propuestaAprobada, ...(this.datos.conteos[id] ?? { asignados: 0, preferencias: 0 }) };
    const error = errorCambioOferta(actual, cambios, ctx)
      ?? errorDocenteElegido(cambios.docenteId, this.datos.docenteDe[id] ?? null, this.datos.docentes);
    if (error) throw new Error(error);
    actual.cupo = cambios.cupo;
    actual.docente = this.datos.docentes.find((d) => d.id === cambios.docenteId)?.nombre ?? null;
    actual.estado = estadoOferta(cambios.activa, cambios.docenteId !== null);
    this.datos.docenteDe[id] = cambios.docenteId;
  }

  async crear(nueva: NuevaOferta): Promise<string> {
    const n = prepararNuevaOferta(nueva, this.datos.oferta);
    const error = errorNuevaOferta(n, contextoNuevaDe(this.datos));
    if (error) throw new Error(error);
    const id = this.siguienteId++;
    this.datos.oferta.push({
      id, nombre: n.nombre, lineaFormacion: n.lineaFormacion, eje: n.eje, grados: [...n.grados], cupo: n.cupo,
      docente: this.datos.docentes.find((d) => d.id === n.docenteId)?.nombre ?? null,
      estado: estadoOferta(n.activa, n.docenteId !== null),
    });
    this.datos.docenteDe[id] = n.docenteId;
    return n.nombre;
  }
}

// ── Docentes ─────────────────────────────────────────────────────────────────

export class DocentesEnMemoria implements RepositorioDocentes {
  private lista: Docente[];
  private siguienteId: number;

  constructor(lista: Docente[]) {
    this.lista = lista;
    this.siguienteId = Math.max(0, ...lista.map((d) => d.id)) + 1;
  }

  private buscar(id: number): Docente {
    const d = this.lista.find((x) => x.id === id);
    if (!d) throw new Error('Ese docente no existe. Recarga la página.');
    return d;
  }

  async listar(): Promise<Docente[]> { return copia(this.lista); }

  async crear(nombre: string, correo: string): Promise<string> {
    const error = errorNombreDocente(nombre, this.lista) ?? errorCorreoDocente(correo, this.lista);
    if (error) throw new Error(error);
    const nuevo: Docente = {
      id: this.siguienteId++, nombre: limpiarNombre(nombre), activo: true, correo: limpiarCorreo(correo), conCuenta: false, centros: [],
    };
    this.lista.push(nuevo);
    return nuevo.nombre;
  }

  async editar(id: number, nombre: string, correo: string): Promise<string> {
    const d = this.buscar(id);
    const error = errorNombreDocente(nombre, this.lista, id) ?? errorCorreoDocente(correo, this.lista, id);
    if (error) throw new Error(error);
    d.nombre = limpiarNombre(nombre);
    d.correo = limpiarCorreo(correo);
    return d.nombre;
  }

  async cambiarEstado(id: number, activo: boolean): Promise<void> {
    const d = this.buscar(id);
    const error = activo ? null : errorDesactivar(d);
    if (error) throw new Error(error);
    d.activo = activo;
  }

  async eliminar(id: number): Promise<void> {
    const error = errorEliminar(this.buscar(id));
    if (error) throw new Error(error);
    this.lista = this.lista.filter((d) => d.id !== id);
  }

  async crearCuenta(id: number): Promise<CuentaDocente> {
    const d = this.buscar(id);
    const error = errorCrearCuenta(d);
    if (error) throw new Error(error);
    d.conCuenta = true;
    return { id, nombre: d.nombre, correo: d.correo!, contrasena: CONTRASENA_DE_PRUEBA };
  }

  async restablecerContrasena(id: number): Promise<CuentaDocente> {
    const d = this.buscar(id);
    if (!d.conCuenta || !d.correo) throw new Error(`${d.nombre} no tiene cuenta.`);
    return { id, nombre: d.nombre, correo: d.correo, contrasena: CONTRASENA_DE_PRUEBA };
  }

  async quitarCuenta(id: number): Promise<void> {
    this.buscar(id).conCuenta = false;
  }
}

// ── Estudiantes y cuentas ────────────────────────────────────────────────────

export class EstudiantesEnMemoria implements RepositorioEstudiantes {
  private lista: EstudianteRegistrado[];
  private siguienteId: number;

  constructor(lista: EstudianteRegistrado[] = []) {
    this.lista = lista;
    this.siguienteId = Math.max(0, ...lista.map((e) => e.id)) + 1;
  }

  async listar(): Promise<EstudianteRegistrado[]> { return copia(this.lista); }

  async importar(validos: Estudiante[]): Promise<ResultadoGuardado> {
    const resultado: ResultadoGuardado = { insertados: 0, repetidos: [] };
    for (const e of validos) {
      if (this.lista.some((x) => x.codigo === e.codigo)) {
        resultado.repetidos.push({ codigo: e.codigo, motivo: MENSAJE_CODIGO_REPETIDO });
        continue;
      }
      this.lista.push({ ...e, id: this.siguienteId++, activo: true, conCuenta: false });
      resultado.insertados++;
    }
    return resultado;
  }

  /** Igual que la Edge Function crear-cuentas: solo activos, sin cuenta y que no sean de preescolar. */
  async crearCuentas(ids: number[]): Promise<ResultadoCuenta[]> {
    return ids.map((id): ResultadoCuenta => {
      const e = this.lista.find((x) => x.id === id);
      if (!e) return { id, codigo: null, apellidos: null, nombres: null, grupo: null, resultado: 'error', error: 'No existe.' };
      const base = { id, codigo: e.codigo, apellidos: e.apellidos, nombres: e.nombres, grupo: e.grupo };
      if (!e.activo || e.conCuenta || esPreescolar(e.grado)) return { ...base, resultado: 'omitida' };
      e.conCuenta = true;
      return { ...base, resultado: 'creada', contrasena: CONTRASENA_DE_PRUEBA };
    });
  }

  async restablecerContrasena(id: number): Promise<ResultadoCuenta> {
    const e = this.lista.find((x) => x.id === id);
    if (!e?.conCuenta) throw new Error('Ese estudiante no tiene cuenta.');
    return { id, codigo: e.codigo, apellidos: e.apellidos, nombres: e.nombres, grupo: e.grupo, resultado: 'creada', contrasena: CONTRASENA_DE_PRUEBA };
  }
}

/** Qué eligió cada estudiante (pantalla Estudiantes). */
export class InscritosEnMemoria implements LecturaInscritos {
  private preferencias: Record<string, Preferencias>;
  private oferta: Pick<Oferta, 'id' | 'nombre'>[];

  constructor(preferencias: Record<string, Preferencias> = {}, oferta: Pick<Oferta, 'id' | 'nombre'>[] = []) {
    this.preferencias = preferencias;
    this.oferta = oferta;
  }

  async listar(): Promise<Map<string, Inscrito>> {
    return armarInscritos(this.preferencias, this.oferta, null);
  }
}

// ── Asignación ───────────────────────────────────────────────────────────────

export class AsignacionEnMemoria implements RepositorioAsignacion {
  private propuesta: Propuesta | null = null;
  private historial: CambioHistorial[] = [];
  private eventos: EventoPropuesta[] = [];
  private centroPorSalon = new Map<string, number>();
  private siguienteEvento = 1;

  private estudiantes: Estudiante[];
  private oferta: Oferta[];
  private preferencias: Record<string, Preferencias>;

  constructor(estudiantes: Estudiante[], oferta: Oferta[], preferencias: Record<string, Preferencias>) {
    this.estudiantes = estudiantes;
    this.oferta = oferta;
    this.preferencias = preferencias;
  }

  async cargar(): Promise<DatosAsignacion> {
    return copia({
      estudiantes: this.estudiantes,
      oferta: this.oferta,
      preferencias: this.preferencias,
      salones: salonesPreescolar(this.estudiantes, this.centroPorSalon),
      propuesta: this.propuesta,
      historial: this.historial,
      eventos: this.eventos,
    });
  }

  async elegirCentroSalon(salon: Salon, ofertaId: number | null): Promise<void> {
    if (this.propuesta?.estado === 'aprobada') throw new Error('La propuesta está aprobada. Para hacer cambios, primero reábrela.');
    if (ofertaId === null) { this.centroPorSalon.delete(claveSalon(salon)); return; }
    const error = errorCentroSalon(salon, ofertaId, salonesPreescolar(this.estudiantes, this.centroPorSalon), this.oferta);
    if (error) throw new Error(error);
    this.centroPorSalon.set(claveSalon(salon), ofertaId);
  }

  /** Igual que guardar_propuesta(): reemplaza la anterior y queda en BORRADOR. */
  async guardarPropuesta(r: ResultadoAsignacion): Promise<void> {
    if (this.propuesta?.estado === 'aprobada') throw new Error('La propuesta está aprobada. Para generar de nuevo, primero reábrela.');
    this.propuesta = {
      estado: 'borrador',
      semilla: r.semilla,
      proporcionalPorGrupo: r.proporcionalPorGrupo,
      generadaEn: new Date().toISOString(),
      generadaPor: USUARIO_DE_PRUEBA,
      aprobadaEn: null,
      aprobadaPor: null,
      asignaciones: [
        ...r.asignaciones.map((a) => ({
          codigo: a.codigo, ofertaId: a.ofertaId, motivoPendiente: null,
          origen: a.ronda === 'fijada' ? 'preescolar' as const : 'algoritmo' as const,
          ronda: a.ronda === 'fijada' ? null : a.ronda,
        })),
        ...r.pendientes.map((p) => ({ codigo: p.codigo, ofertaId: null, origen: null, ronda: null, motivoPendiente: p.motivo })),
      ].sort((a, b) => a.codigo.localeCompare(b.codigo)),
      advertencias: [...r.advertencias],
      sorteos: r.sorteos,
    };
    this.registrar('generada', null, `Semilla ${r.semilla}`);
  }

  async ajustar(codigo: string, ofertaId: number, motivo: string): Promise<void> {
    const p = this.propuesta;
    const estudiante = this.estudiantes.find((e) => e.codigo === codigo);
    const fila = p?.asignaciones.find((a) => a.codigo === codigo);
    if (!p || !estudiante || !fila) throw new Error('Este estudiante no estaba en la propuesta. Genera la propuesta de nuevo para incluirlo.');
    const v = validarAjuste({
      estadoPropuesta: p.estado, estudiante, ofertaNuevaId: ofertaId, motivo, ofertas: this.oferta, asignaciones: p.asignaciones,
    });
    if (!v.ok) throw new Error(v.error);
    this.historial.unshift({
      id: this.historial.length + 1, fecha: new Date().toISOString(), usuario: USUARIO_DE_PRUEBA, tipo: 'ajuste', codigo,
      ofertaAnteriorId: fila.ofertaId, ofertaNuevaId: ofertaId, motivo: motivo.trim(), detalle: null,
    });
    Object.assign(fila, { ofertaId, origen: 'manual', ronda: null, motivoPendiente: null });
  }

  async aprobar(): Promise<void> {
    if (!this.propuesta) throw new Error('No hay propuesta para aprobar.');
    if (this.propuesta.estado === 'aprobada') throw new Error('La propuesta ya está aprobada.');
    Object.assign(this.propuesta, { estado: 'aprobada', aprobadaEn: new Date().toISOString(), aprobadaPor: USUARIO_DE_PRUEBA });
    this.registrar('aprobada', null, null);
  }

  async reabrir(motivo: string): Promise<void> {
    if (this.propuesta?.estado !== 'aprobada') throw new Error('Solo se puede reabrir una propuesta aprobada.');
    const error = errorMotivo(motivo);
    if (error) throw new Error(error);
    Object.assign(this.propuesta, { estado: 'borrador', aprobadaEn: null, aprobadaPor: null });
    this.registrar('reabierta', motivo.trim(), null);
  }

  async listarEventosPropuesta(): Promise<EventoPropuesta[]> { return copia(this.eventos); }

  private registrar(evento: EventoPropuesta['evento'], motivo: string | null, detalle: string | null) {
    this.eventos.unshift({
      id: this.siguienteEvento++, corrida: 1, evento, motivo, detalle, usuario: USUARIO_DE_PRUEBA, fecha: new Date().toISOString(),
    });
  }
}

/** Docentes para elegir a partir de una lista de Docente (atajo para armar DatosOferta en las pruebas). */
export function paraElegir(lista: readonly Docente[]): DocenteParaElegir[] {
  return lista.map(({ id, nombre, activo }) => ({ id, nombre, activo }));
}
