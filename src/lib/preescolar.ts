// Preescolar por salón: el centro lo eligen sus docentes titulares para todo el salón.
// Reglas puras compartidas por la demo (RepositorioSimulado) y el modo real (src/data/asignacion.ts).

import { claveSalon, compararSalones, esPreescolar } from '../data/grados';
import type { AsignacionGrupo, Estudiante, Oferta, Propuesta, Salon } from '../types';

/** Un registro por cada salón de preescolar con estudiantes, con el centro elegido (o null). */
export function salonesPreescolar(
  estudiantes: readonly Estudiante[],
  centroPorSalon: ReadonlyMap<string, number>,
): AsignacionGrupo[] {
  const salones = new Map<string, AsignacionGrupo>();
  for (const e of estudiantes) {
    if (!esPreescolar(e.grado)) continue;
    const clave = claveSalon(e);
    const actual = salones.get(clave);
    if (actual) actual.estudiantes++;
    else {
      salones.set(clave, {
        grado: e.grado, grupo: e.grupo, jornada: e.jornada,
        ofertaId: centroPorSalon.get(clave) ?? null, estudiantes: 1,
      });
    }
  }
  return [...salones.values()].sort(compararSalones);
}

/**
 * Por qué no se puede elegir ese centro para el salón (null = se puede).
 * Revisa que el salón exista, que el centro esté activo y autorizado para el grado,
 * y que con ese salón no se supere el cupo (contando los demás salones de preescolar).
 */
export function errorCentroSalon(
  salon: Salon,
  ofertaId: number,
  salones: readonly AsignacionGrupo[],
  oferta: readonly Pick<Oferta, 'id' | 'nombre' | 'cupo' | 'grados' | 'estado'>[],
): string | null {
  const clave = claveSalon(salon);
  const objetivo = salones.find((s) => claveSalon(s) === clave);
  if (!objetivo) return 'Ese salón de preescolar no tiene estudiantes cargados.';
  const o = oferta.find((x) => x.id === ofertaId);
  if (!o || o.estado !== 'activo') return 'El Centro de Interés no existe o no está activo.';
  if (!o.grados.includes(salon.grado)) return 'El Centro de Interés no está autorizado para ese grado.';
  const ocupados = salones
    .filter((s) => s.ofertaId === ofertaId && claveSalon(s) !== clave)
    .reduce((suma, s) => suma + s.estudiantes, 0);
  if (ocupados + objetivo.estudiantes > o.cupo) {
    return `No hay cupo suficiente en «${o.nombre}»: tiene ${o.cupo - ocupados} `
      + `cupos libres y el salón tiene ${objetivo.estudiantes} estudiantes.`;
  }
  return null;
}

/**
 * Centro de cada salón de preescolar según la propuesta guardada (origen "preescolar").
 * Sirve para precargar lo que se eligió antes. Si un salón tuviera varios centros, se toma el más frecuente.
 */
export function centrosDesdePropuesta(
  estudiantes: readonly Estudiante[],
  propuesta: Pick<Propuesta, 'asignaciones'> | null,
): Map<string, number> {
  const resultado = new Map<string, number>();
  if (!propuesta) return resultado;
  const porCodigo = new Map(estudiantes.map((e) => [e.codigo, e]));
  const conteo = new Map<string, Map<number, number>>();
  for (const a of propuesta.asignaciones) {
    const e = porCodigo.get(a.codigo);
    if (!e || !esPreescolar(e.grado) || a.origen !== 'preescolar' || a.ofertaId === null) continue;
    const clave = claveSalon(e);
    const porCentro = conteo.get(clave) ?? new Map<number, number>();
    porCentro.set(a.ofertaId, (porCentro.get(a.ofertaId) ?? 0) + 1);
    conteo.set(clave, porCentro);
  }
  for (const [clave, porCentro] of conteo) {
    const [masFrecuente] = [...porCentro].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0];
    resultado.set(clave, masFrecuente);
  }
  return resultado;
}
