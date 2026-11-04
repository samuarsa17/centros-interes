// Datos y ayudas compartidas por las partes de la pantalla "Asignación".

import { repositorio } from '../../data/repositorio';
import { claveSalon, esPreescolar } from '../../data/grados';
import type { EntradaAsignacion, MotivoPendiente } from '../../lib/asignacion';
import type {
  AsignacionGrupo, AsignacionPropuesta, CambioHistorial, Estudiante, Oferta, Preferencias, Propuesta,
} from '../../types';

export interface Datos {
  estudiantes: Estudiante[];
  oferta: Oferta[];
  preferencias: Record<string, Preferencias>;
  salones: AsignacionGrupo[];
  propuesta: Propuesta | null;
  historial: CambioHistorial[];
}

export async function cargarDatos(): Promise<Datos> {
  const [estudiantes, oferta, preferencias, salones, propuesta, historial] = await Promise.all([
    repositorio.listarEstudiantes(),
    repositorio.listarOferta(),
    repositorio.listarPreferencias(),
    repositorio.listarAsignacionesPreescolar(),
    repositorio.obtenerPropuesta(),
    repositorio.listarHistorial(),
  ]);
  return { estudiantes, oferta, preferencias, salones, propuesta, historial };
}

/**
 * Convierte los datos de la app en la entrada del algoritmo.
 * El "grupo" que recibe el algoritmo incluye la jornada: así el 4A de la mañana y el 4A
 * de la tarde cuentan como salones distintos en el reparto proporcional.
 */
export function prepararEntrada(d: Datos, proporcionalPorGrupo: boolean, semilla?: number): EntradaAsignacion {
  const centroPorSalon = new Map(d.salones.filter((s) => s.ofertaId !== null).map((s) => [claveSalon(s), s.ofertaId!]));
  return {
    estudiantes: d.estudiantes.map((e) => ({ codigo: e.codigo, grado: e.grado, grupo: `${e.grupo} · ${e.jornada}` })),
    ofertas: d.oferta.map((o) => ({ id: o.id, cupo: o.cupo, grados: o.grados, activa: o.estado === 'activo' })),
    preferencias: d.preferencias,
    fijadas: d.estudiantes
      .filter((e) => esPreescolar(e.grado) && centroPorSalon.has(claveSalon(e)))
      .map((e) => ({ codigo: e.codigo, ofertaId: centroPorSalon.get(claveSalon(e))! })),
    proporcionalPorGrupo,
    semilla,
  };
}

export const MOTIVOS: Record<MotivoPendiente, string> = {
  sin_cupo: 'Sin cupo en sus opciones',
  sin_preferencias: 'No registró preferencias',
  sin_opciones_validas: 'Sus opciones no son válidas (centro inactivo o no autorizado)',
  preescolar_sin_asignar: 'Preescolar: falta asignar centro a su salón',
};

/** Texto para un estudiante que no estaba cargado cuando se generó la propuesta. */
export const NO_INCLUIDO = 'No estaba cargado cuando se generó la propuesta';

/** Pendientes: sin centro en la propuesta o cargados después de generarla. */
export function listarPendientes(datos: Datos): { estudiante: Estudiante; motivo: string }[] {
  if (!datos.propuesta) return [];
  const asignacionPor = new Map(datos.propuesta.asignaciones.map((a) => [a.codigo, a]));
  return datos.estudiantes
    .filter((e) => (asignacionPor.get(e.codigo)?.ofertaId ?? null) === null)
    .sort((a, b) => (a.codigo < b.codigo ? -1 : 1))
    .map((e) => {
      const a = asignacionPor.get(e.codigo);
      return { estudiante: e, motivo: a?.motivoPendiente ? MOTIVOS[a.motivoPendiente] : NO_INCLUIDO };
    });
}

const JORNADAS: Record<string, string> = { 'MAÑANA': 'Mañana', TARDE: 'Tarde', 'ÚNICA': 'Única' };
export const etiquetaJornada = (j: string) => JORNADAS[j] ?? j;

/** Nombre del centro; null = pendiente. */
export function nombreCentro(oferta: readonly Oferta[], id: number | null): string {
  if (id === null) return 'Pendiente';
  return oferta.find((o) => o.id === id)?.nombre ?? `Centro ${id} (ya no existe)`;
}

export function etiquetaOrigen(a: AsignacionPropuesta): string {
  if (a.origen === 'manual') return 'Ajuste manual';
  if (a.origen === 'preescolar') return 'Preescolar (por salón)';
  if (a.origen === 'algoritmo') return `Algoritmo · ${a.ronda}.ª opción`;
  return 'Pendiente';
}

/** Fecha y hora de Colombia, p. ej. "4/11/26, 3:05:12 p. m." */
export function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short', timeStyle: 'medium' });
}

/** Minúsculas y sin tildes, para buscar "Muñoz" escribiendo "munoz". */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}
