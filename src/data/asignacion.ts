// Capa de datos de la ASIGNACIÓN (pantalla "Asignación" y sus reportes). Solo coordinación.
// - Modo real: Supabase. Lee del año activo y escribe SOLO con las funciones de la base de datos
//   guardar_propuesta, ajustar_asignacion, aprobar_propuesta y reabrir_propuesta (exigen aal2).
//   El historial de la propuesta (assignment_run_events) lo escribe un trigger: la app SOLO lo lee.
// - Modo demostración: delega en RepositorioSimulado (datos ficticios en memoria).
// Las pantallas nunca importan Supabase: usan `asignacion`.

import { MODO_DEMO, obtenerSupabase } from '../lib/supabase';
import { mensajeErrorBD } from '../lib/inscripcion';
import { validarAjuste } from '../lib/ajustes';
import type { ResultadoAsignacion } from '../lib/asignacion';
import { centrosDesdePropuesta, errorCentroSalon, salonesPreescolar } from '../lib/preescolar';
import {
  aJsonPropuesta, eventosDesdeFilas, historialDesdeFilas, propuestaDesdeFilas,
  type CuentaActual, type FilaAsignacion, type FilaCorrida, type FilaEvento, type FilaHistorial,
} from '../lib/propuesta';
import { leerAnoActivo } from './anoEscolar';
import { claveSalon } from './grados';
import { estudiantes as repoEstudiantes } from './estudiantes';
import { leerOfertaSupabase } from './oferta';
import { leerTodo } from './paginas';
import { repositorio } from './repositorio';
import type {
  DatosAsignacion, Estudiante, EventoPropuesta, Preferencias, Propuesta, Salon, TipoEventoPropuesta,
} from '../types';

export type { DatosAsignacion };

export interface RepositorioAsignacion {
  cargar(): Promise<DatosAsignacion>;
  /** Centro de un salón de preescolar (null = quitarlo). Se aplica al generar la propuesta. */
  elegirCentroSalon(salon: Salon, ofertaId: number | null): Promise<void>;
  /** Guarda el resultado del algoritmo como propuesta en BORRADOR (reemplaza la anterior). */
  guardarPropuesta(resultado: ResultadoAsignacion): Promise<void>;
  ajustar(codigo: string, ofertaId: number, motivo: string): Promise<void>;
  aprobar(): Promise<void>;
  reabrir(motivo: string): Promise<void>;
  /** Historial de la propuesta del año activo (generada, aprobada, reabierta), del más reciente al más antiguo. */
  listarEventosPropuesta(): Promise<EventoPropuesta[]>;
  /** SOLO DEMOSTRACIÓN: preferencias ficticias para quienes no tengan. */
  generarPreferenciasPrueba?(): Promise<number>;
}

// ── Supabase ─────────────────────────────────────────────────────────────────

const COLUMNAS_CORRIDA =
  'id, seed, proportional_by_group, status, created_by, created_at, approved_by, approved_at, reopened_by, reopened_at, reopen_reason';

/** Filas de assignment_run_events del año, de la más reciente a la más antigua (solo lectura; RLS exige aal2). */
function leerEventos(anoId: number): Promise<FilaEvento[]> {
  return leerTodo<FilaEvento>((d, h) => obtenerSupabase().from('assignment_run_events')
    .select('id, run_id, event, reason, created_by, created_at')
    .eq('school_year_id', anoId)
    .order('created_at', { ascending: false }).order('id', { ascending: false })
    .range(d, h), 'el historial de la propuesta');
}

/** La cuenta con sesión abierta (solo para mostrar quién hizo cada cambio; no decide permisos). */
async function leerCuentaActual(): Promise<CuentaActual | null> {
  const sb = obtenerSupabase();
  const usuario = (await sb.auth.getSession()).data.session?.user;
  if (!usuario) return null;
  // Si la lista falla, la pantalla sigue funcionando: las otras cuentas salen como "Coordinación".
  const { data, error } = await sb.rpc('cuentas_coordinacion');
  const filas = error ? [] : (data as { id: string; correo: string | null }[]);
  const correos = new Map<string, string>();
  for (const f of filas) if (f.correo) correos.set(f.id, f.correo);
  return { id: usuario.id, correo: usuario.email ?? '', correos };
}

class AsignacionSupabase implements RepositorioAsignacion {
  /** Lo último que se cargó: lo usan las validaciones previas y la conversión de códigos a ids. */
  private ultimo: DatosAsignacion | null = null;
  private idPorCodigo = new Map<string, number>();
  private corridaActual: number | null = null;
  /** Elección de preescolar en la memoria de la página (null = aún no se precargó desde la propuesta). */
  private centroPorSalon: Map<string, number> | null = null;
  /** Sorteos y advertencias de la última generación hecha en esta sesión (la BD no los guarda). */
  private ultimaGeneracion: { corrida: number; advertencias: string[]; sorteos: Propuesta['sorteos'] } | null = null;

  async cargar(): Promise<DatosAsignacion> {
    const sb = obtenerSupabase();
    const ano = await leerAnoActivo();
    const [registrados, oferta, yo] = await Promise.all([
      repoEstudiantes.listar(),
      leerOfertaSupabase(ano.id),
      leerCuentaActual(),
    ]);

    // Todos los del año (también inactivos) para traducir ids; en la pantalla, solo los activos.
    const codigoPorId = new Map(registrados.map((e) => [e.id, e.codigo]));
    this.idPorCodigo = new Map(registrados.map((e) => [e.codigo, e.id]));
    const activos: Estudiante[] = registrados
      .filter((e) => e.activo)
      .map(({ codigo, apellidos, nombres, grado, grupo, jornada }) => ({ codigo, apellidos, nombres, grado, grupo, jornada }));

    const [filasPreferencias, corridas, filasAsignaciones, filasHistorial, filasEventos] = await Promise.all([
      leerTodo<{ student_id: number; offering_id: number }>((d, h) => sb.from('student_preferences')
        .select('student_id, offering_id, preference_rank, students!inner(school_year_id)')
        .eq('students.school_year_id', ano.id)
        .order('student_id').order('preference_rank').range(d, h), 'las preferencias'),
      leerTodo<FilaCorrida>((d, h) => sb.from('assignment_runs').select(COLUMNAS_CORRIDA)
        .eq('school_year_id', ano.id).order('id').range(d, h), 'las propuestas'),
      leerTodo<FilaAsignacion & { run_id: number | null }>((d, h) => sb.from('assignments')
        .select('student_id, offering_id, preference_rank, origin, notes, run_id, students!inner(school_year_id)')
        .eq('students.school_year_id', ano.id)
        .order('id').range(d, h), 'las asignaciones'),
      leerTodo<FilaHistorial>((d, h) => sb.from('assignment_history')
        .select('id, student_id, previous_offering_id, new_offering_id, change_reason, changed_at, changed_by, students!inner(school_year_id)')
        .eq('students.school_year_id', ano.id)
        .order('id').range(d, h), 'el historial'),
      leerEventos(ano.id),
    ]);

    const preferencias: Record<string, Preferencias> = {};
    for (const p of filasPreferencias) {
      const codigo = codigoPorId.get(p.student_id);
      if (codigo !== undefined) (preferencias[codigo] ??= []).push(p.offering_id);
    }

    const actual = corridas.at(-1) ?? null; // la más reciente
    this.corridaActual = actual?.id ?? null;
    let propuesta: Propuesta | null = null;
    if (actual) {
      propuesta = propuestaDesdeFilas(actual, filasAsignaciones.filter((f) => f.run_id === actual.id), codigoPorId, yo);
      if (this.ultimaGeneracion?.corrida === actual.id) {
        propuesta.advertencias = this.ultimaGeneracion.advertencias;
        propuesta.sorteos = this.ultimaGeneracion.sorteos;
      }
    }

    // Preescolar: la primera vez se precarga lo que se eligió en la propuesta guardada.
    this.centroPorSalon ??= centrosDesdePropuesta(activos, propuesta);

    this.ultimo = {
      estudiantes: activos,
      oferta,
      preferencias,
      salones: salonesPreescolar(activos, this.centroPorSalon),
      propuesta,
      historial: historialDesdeFilas(filasHistorial, codigoPorId, yo),
      eventos: eventosDesdeFilas(filasEventos, corridas, yo),
    };
    return this.ultimo;
  }

  async elegirCentroSalon(salon: Salon, ofertaId: number | null): Promise<void> {
    const d = this.ultimo;
    if (!d || !this.centroPorSalon) throw new Error('Recarga la página e inténtalo de nuevo.');
    if (d.propuesta?.estado === 'aprobada') throw new Error('La propuesta está aprobada. Para hacer cambios, primero reábrela.');
    const clave = claveSalon(salon);
    if (ofertaId === null) { this.centroPorSalon.delete(clave); return; }
    const error = errorCentroSalon(salon, ofertaId, d.salones, d.oferta);
    if (error) throw new Error(error);
    this.centroPorSalon.set(clave, ofertaId);
  }

  async guardarPropuesta(resultado: ResultadoAsignacion): Promise<void> {
    const elementos = aJsonPropuesta(resultado, this.idPorCodigo);
    const { data, error } = await obtenerSupabase().rpc('guardar_propuesta', {
      p_semilla: resultado.semilla,
      p_proporcional: resultado.proporcionalPorGrupo,
      p_asignaciones: elementos,
    });
    if (error) throw new Error(mensajeErrorBD(error));
    this.ultimaGeneracion = { corrida: Number(data), advertencias: [...resultado.advertencias], sorteos: resultado.sorteos };
  }

  async ajustar(codigo: string, ofertaId: number, motivo: string): Promise<void> {
    const d = this.ultimo;
    const id = this.idPorCodigo.get(codigo);
    const estudiante = d?.estudiantes.find((e) => e.codigo === codigo);
    if (!d || !d.propuesta || id === undefined || !estudiante) throw new Error('Recarga la página e inténtalo de nuevo.');
    if (!d.propuesta.asignaciones.some((a) => a.codigo === codigo)) {
      throw new Error('Este estudiante no estaba en la propuesta. Genera la propuesta de nuevo para incluirlo.');
    }
    // Las mismas reglas que avisan en la pantalla; después decide la base de datos.
    const v = validarAjuste({
      estadoPropuesta: d.propuesta.estado, estudiante, ofertaNuevaId: ofertaId, motivo,
      ofertas: d.oferta, asignaciones: d.propuesta.asignaciones,
    });
    if (!v.ok) throw new Error(v.error);
    const { error } = await obtenerSupabase().rpc('ajustar_asignacion', {
      p_estudiante: id, p_oferta: ofertaId, p_motivo: motivo.trim(),
    });
    if (error) throw new Error(mensajeErrorBD(error));
  }

  async listarEventosPropuesta(): Promise<EventoPropuesta[]> {
    const sb = obtenerSupabase();
    const ano = await leerAnoActivo();
    const [filas, corridas, yo] = await Promise.all([
      leerEventos(ano.id),
      leerTodo<FilaCorrida>((d, h) => sb.from('assignment_runs').select(COLUMNAS_CORRIDA)
        .eq('school_year_id', ano.id).order('id').range(d, h), 'las propuestas'),
      leerCuentaActual(),
    ]);
    return eventosDesdeFilas(filas, corridas, yo);
  }

  async aprobar(): Promise<void> {
    if (this.corridaActual === null) throw new Error('No hay propuesta para aprobar.');
    const { error } = await obtenerSupabase().rpc('aprobar_propuesta', { p_corrida: this.corridaActual });
    if (error) throw new Error(mensajeErrorBD(error));
  }

  async reabrir(motivo: string): Promise<void> {
    if (this.corridaActual === null) throw new Error('No hay propuesta para reabrir.');
    const { error } = await obtenerSupabase().rpc('reabrir_propuesta', { p_corrida: this.corridaActual, p_motivo: motivo.trim() });
    if (error) throw new Error(mensajeErrorBD(error));
  }
}

// ── Demostración (datos simulados) ───────────────────────────────────────────

/** En la demo, el historial simulado trae juntos los ajustes y lo de la propuesta. */
const EVENTO_DEMO: Partial<Record<string, TipoEventoPropuesta>> = {
  generacion: 'generada', aprobacion: 'aprobada', reapertura: 'reabierta',
};

class AsignacionSimulada implements RepositorioAsignacion {
  async cargar(): Promise<DatosAsignacion> {
    const [estudiantes, oferta, preferencias, salones, propuesta, historial, eventos] = await Promise.all([
      repositorio.listarEstudiantes(),
      repositorio.listarOferta(),
      repositorio.listarPreferencias(),
      repositorio.listarAsignacionesPreescolar(),
      repositorio.obtenerPropuesta(),
      repositorio.listarHistorial(),
      this.listarEventosPropuesta(),
    ]);
    return {
      estudiantes, oferta, preferencias, salones, propuesta, eventos,
      historial: historial.filter((c) => c.tipo === 'ajuste'),
    };
  }
  async listarEventosPropuesta(): Promise<EventoPropuesta[]> {
    const historial = await repositorio.listarHistorial(); // ya viene del más reciente al más antiguo
    return historial.flatMap((c): EventoPropuesta[] => {
      const evento = EVENTO_DEMO[c.tipo];
      if (!evento) return [];
      return [{
        id: c.id, corrida: null, evento, usuario: c.usuario, fecha: c.fecha,
        motivo: evento === 'reabierta' ? c.motivo : null,
        detalle: evento === 'generada' ? c.detalle : null,
      }];
    });
  }
  elegirCentroSalon(salon: Salon, ofertaId: number | null) { return repositorio.guardarAsignacionPreescolar(salon, ofertaId); }
  async guardarPropuesta(resultado: ResultadoAsignacion) { await repositorio.guardarPropuesta(resultado); }
  async ajustar(codigo: string, ofertaId: number, motivo: string) {
    const propuesta = await repositorio.obtenerPropuesta();
    if (propuesta && !propuesta.asignaciones.some((a) => a.codigo === codigo)) {
      throw new Error('Este estudiante no estaba en la propuesta. Genera la propuesta de nuevo para incluirlo.');
    }
    await repositorio.ajustarAsignacion(codigo, ofertaId, motivo);
  }
  async aprobar() { await repositorio.aprobarPropuesta(); }
  async reabrir(motivo: string) { await repositorio.reabrirPropuesta(motivo); }
  async generarPreferenciasPrueba() { return (await repositorio.generarPreferenciasPrueba?.()) ?? 0; }
}

export const asignacion: RepositorioAsignacion = MODO_DEMO ? new AsignacionSimulada() : new AsignacionSupabase();
