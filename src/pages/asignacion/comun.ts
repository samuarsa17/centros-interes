// Datos y ayudas compartidas por las partes de la pantalla "Asignación".

// Sin imports de la capa de datos de Supabase: la simulación (scripts/simulacion_2027.ts) usa este archivo.
import { claveSalon, esPreescolar } from '../../data/grados';
import type { EntradaAsignacion } from '../../lib/asignacion';
import { MOTIVOS, NO_INCLUIDO, etiquetaJornada, fechaHora } from '../../lib/textos';
import type { AsignacionPropuesta, DatosAsignacion, Estudiante, Oferta } from '../../types';

export type Datos = DatosAsignacion;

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

export { MOTIVOS, NO_INCLUIDO, etiquetaJornada, fechaHora };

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

/** Minúsculas y sin tildes, para buscar "Muñoz" escribiendo "munoz". */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}
