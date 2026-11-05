// Textos y formatos compartidos por las pantallas y los reportes.

import type { MotivoPendiente } from './asignacion';

export const COLEGIO = 'I.E. San Francisco de Asís';

export const MOTIVOS: Record<MotivoPendiente, string> = {
  sin_cupo: 'Sin cupo en sus opciones',
  sin_preferencias: 'No registró preferencias',
  sin_opciones_validas: 'Sus opciones no son válidas (centro inactivo o no autorizado)',
  preescolar_sin_asignar: 'Preescolar: falta asignar centro a su salón',
};

/** Texto para un estudiante que no estaba cargado cuando se generó la propuesta. */
export const NO_INCLUIDO = 'No estaba cargado cuando se generó la propuesta';

const JORNADAS: Record<string, string> = { 'MAÑANA': 'Mañana', TARDE: 'Tarde', 'ÚNICA': 'Única' };
export const etiquetaJornada = (j: string) => JORNADAS[j] ?? j;

const ZONA = 'America/Bogota';

/** Fecha y hora de Colombia con segundos, p. ej. "4/11/26, 3:05:12 p. m." (pantallas). */
export function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { timeZone: ZONA, dateStyle: 'short', timeStyle: 'medium' });
}

/** Fecha y hora de Colombia para títulos, p. ej. "05/11/2026, 10:30". */
export function fechaHoraTitulo(fecha: Date): string {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(fecha);
}

/** Fecha de Colombia para nombres de archivo: "2026-11-05". */
export function fechaArchivo(fecha: Date): string {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(fecha);
  const valor = (tipo: string) => partes.find((p) => p.type === tipo)!.value;
  return `${valor('year')}-${valor('month')}-${valor('day')}`;
}
