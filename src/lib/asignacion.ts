// Algoritmo de asignación de estudiantes a Centros de Interés.
//
// Es una FUNCIÓN PURA: no lee la base de datos ni toca pantallas, y no modifica
// los datos que recibe. Con la misma entrada y la misma semilla devuelve siempre
// el mismo resultado, para que el sorteo se pueda auditar.
//
// Reglas (carta del colegio, 27 oct 2026):
// 1. Las asignaciones fijadas (p. ej. preescolar) se respetan y ocupan cupo.
// 2. Ronda 1: primeras opciones de todos. Si una oferta tiene igual o menos
//    solicitudes que cupos libres, entran todos; si tiene más, se sortean.
//    Ronda 2 y 3: igual, con la 2.ª y 3.ª opción de quienes no han quedado.
//    Cada ronda se resuelve COMPLETA antes de pasar a la siguiente.
// 3. Quien no queda en ninguna ronda queda "pendiente" con el motivo.
// 4. Nunca se excede el cupo de una oferta.

import { esPreescolar } from '../data/grados';
import type { Estudiante, Oferta, Preferencias } from '../types';

// ─── Tipos de entrada ────────────────────────────────────────────────────────

export type EstudianteAsignacion = Pick<Estudiante, 'codigo' | 'grado' | 'grupo'>;

export interface OfertaAsignacion extends Pick<Oferta, 'id' | 'cupo' | 'grados'> {
  /** true si la oferta recibe estudiantes (en la app: estado === 'activo'). */
  activa: boolean;
}

/** Asignación decidida de antemano (p. ej. por el docente titular de preescolar). */
export interface AsignacionFijada {
  codigo: string;
  ofertaId: number;
}

export interface EntradaAsignacion {
  estudiantes: readonly EstudianteAsignacion[];
  ofertas: readonly OfertaAsignacion[];
  /** Preferencias por código de estudiante: ids de oferta en orden (posición 0 = 1.ª opción). */
  preferencias: Readonly<Record<string, Preferencias>>;
  fijadas?: readonly AsignacionFijada[];
  /** Entero entre 0 y 4 294 967 295. Si no se indica, se genera una al azar. */
  semilla?: number;
  /** Si es true, en cada sorteo los cupos se reparten entre salones (grado + grupo). */
  proporcionalPorGrupo?: boolean;
}

// ─── Tipos de salida ─────────────────────────────────────────────────────────

export type Ronda = 1 | 2 | 3;

export interface Asignacion {
  codigo: string;
  ofertaId: number;
  /** Ronda en la que obtuvo el cupo, o 'fijada' si venía decidida. */
  ronda: Ronda | 'fijada';
  /** 'directa': había cupo para todos; 'sorteo': ganó el sorteo; 'fijada': venía decidida. */
  via: 'directa' | 'sorteo' | 'fijada';
}

export type MotivoPendiente =
  | 'sin_preferencias'        // no registró ninguna opción
  | 'preescolar_sin_asignar'  // preescolar y el docente aún no le asignó centro
  | 'sin_opciones_validas'    // todas sus opciones eran inactivas o no autorizadas para su grado
  | 'sin_cupo';               // participó, pero no obtuvo cupo en ninguna ronda

export interface Pendiente {
  codigo: string;
  motivo: MotivoPendiente;
}

export interface OcupacionOferta {
  ofertaId: number;
  cupo: number;
  ocupados: number;
  libres: number;
}

export interface RepartoGrupo {
  /** Salón: grado + grupo, p. ej. "4-A". */
  grupo: string;
  solicitudes: number;
  cupos: number;
}

/** Registro de un sorteo, para auditoría. */
export interface RegistroSorteo {
  ronda: Ronda;
  ofertaId: number;
  solicitudes: number;
  cupos: number;
  /** Solo si el sorteo fue proporcional por grupo. */
  reparto?: RepartoGrupo[];
  /** Códigos de quienes ganaron, ordenados. */
  ganadores: string[];
}

export interface ResumenAsignacion {
  total: number;
  fijadas: number;
  primeraOpcion: number;
  segundaOpcion: number;
  terceraOpcion: number;
  pendientes: number;
}

export interface ResultadoAsignacion {
  semilla: number;
  proporcionalPorGrupo: boolean;
  asignaciones: Asignacion[];
  pendientes: Pendiente[];
  ocupacion: OcupacionOferta[];
  sorteos: RegistroSorteo[];
  /** Situaciones que coordinación debe revisar (no detienen el proceso). */
  advertencias: string[];
  resumen: ResumenAsignacion;
}

// ─── Generador aleatorio con semilla ─────────────────────────────────────────

const SEMILLA_MAXIMA = 0xffffffff;

/**
 * Generador mulberry32: con la misma semilla produce siempre la misma secuencia
 * de números entre 0 (incluido) y 1 (excluido). Sirve para sorteos auditables;
 * NO sirve para criptografía.
 */
export function crearGenerador(semilla: number): () => number {
  let estado = semilla >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Genera una semilla al azar (usa el generador seguro del navegador o de Node). */
export function generarSemilla(): number {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
}

/** Devuelve una copia barajada (algoritmo Fisher–Yates). */
export function barajar<T>(lista: readonly T[], aleatorio: () => number): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

// ─── Reparto proporcional (método del mayor residuo) ─────────────────────────

/**
 * Reparte `cupos` entre grupos en proporción a sus solicitudes.
 * Cada grupo recibe la parte entera de cupos × solicitudes / total; los cupos
 * que sobran van a los grupos con mayor residuo (empates: al azar con la semilla).
 * Usa solo enteros, así no hay errores de redondeo.
 */
export function repartirMayorResiduo(
  cupos: number,
  grupos: readonly { clave: string; solicitudes: number }[],
  aleatorio: () => number,
): Map<string, number> {
  const total = grupos.reduce((suma, g) => suma + g.solicitudes, 0);
  const resultado = new Map<string, number>();
  if (cupos >= total) {
    for (const g of grupos) resultado.set(g.clave, g.solicitudes);
    return resultado;
  }

  let asignados = 0;
  const residuos: { clave: string; residuo: number }[] = [];
  for (const g of grupos) {
    const base = Math.floor((cupos * g.solicitudes) / total);
    resultado.set(g.clave, base);
    asignados += base;
    residuos.push({ clave: g.clave, residuo: (cupos * g.solicitudes) % total });
  }

  let sobrantes = cupos - asignados;
  if (sobrantes > 0) {
    // Barajar primero y luego ordenar (el orden es estable) = desempate al azar.
    const orden = barajar(residuos, aleatorio).sort((a, b) => b.residuo - a.residuo);
    for (const { clave } of orden) {
      if (sobrantes === 0) break;
      resultado.set(clave, resultado.get(clave)! + 1);
      sobrantes--;
    }
  }
  return resultado;
}

// ─── Algoritmo principal ─────────────────────────────────────────────────────

const RONDAS: Ronda[] = [1, 2, 3];

/** Comparación de textos independiente del idioma del equipo (resultado reproducible). */
function compararTexto(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function claveGrupo(e: EstudianteAsignacion): string {
  return `${e.grado}-${e.grupo}`;
}

function validarEntrada(entrada: EntradaAsignacion, semilla: number): void {
  if (!Number.isInteger(semilla) || semilla < 0 || semilla > SEMILLA_MAXIMA) {
    throw new Error(`La semilla debe ser un número entero entre 0 y ${SEMILLA_MAXIMA}.`);
  }
  const ids = new Set<number>();
  for (const o of entrada.ofertas) {
    if (ids.has(o.id)) throw new Error(`La oferta ${o.id} está repetida.`);
    if (!Number.isInteger(o.cupo) || o.cupo < 0) {
      throw new Error(`El cupo de la oferta ${o.id} debe ser un número entero mayor o igual a 0.`);
    }
    ids.add(o.id);
  }
  const codigos = new Set<string>();
  for (const e of entrada.estudiantes) {
    if (codigos.has(e.codigo)) throw new Error(`El estudiante ${e.codigo} está repetido.`);
    codigos.add(e.codigo);
  }
}

export function asignar(entrada: EntradaAsignacion): ResultadoAsignacion {
  const semilla = entrada.semilla ?? generarSemilla();
  const proporcionalPorGrupo = entrada.proporcionalPorGrupo ?? false;
  validarEntrada(entrada, semilla);

  const aleatorio = crearGenerador(semilla);
  const advertencias: string[] = [];
  const asignaciones = new Map<string, Asignacion>();
  const pendientes: Pendiente[] = [];
  const sorteos: RegistroSorteo[] = [];

  // Se ordena todo para que el resultado no dependa del orden en que llegan los datos.
  const ofertas = [...entrada.ofertas].sort((a, b) => a.id - b.id);
  const estudiantes = [...entrada.estudiantes].sort((a, b) => compararTexto(a.codigo, b.codigo));
  const ofertaPorId = new Map(ofertas.map((o) => [o.id, o]));
  const estudiantePorCodigo = new Map(estudiantes.map((e) => [e.codigo, e]));
  const ocupados = new Map(ofertas.map((o) => [o.id, 0]));
  const libres = (id: number) => Math.max(0, ofertaPorId.get(id)!.cupo - ocupados.get(id)!);

  // 1. Asignaciones fijadas: se respetan y ocupan cupo.
  const fijadas = [...(entrada.fijadas ?? [])].sort((a, b) => compararTexto(a.codigo, b.codigo));
  for (const f of fijadas) {
    const estudiante = estudiantePorCodigo.get(f.codigo);
    const oferta = ofertaPorId.get(f.ofertaId);
    if (!estudiante) {
      advertencias.push(`Asignación fijada ignorada: el estudiante ${f.codigo} no está en la lista.`);
      continue;
    }
    if (!oferta) {
      advertencias.push(`Asignación fijada ignorada: la oferta ${f.ofertaId} (estudiante ${f.codigo}) no existe.`);
      continue;
    }
    if (asignaciones.has(f.codigo)) {
      advertencias.push(`Asignación fijada repetida para ${f.codigo}: se conserva la primera.`);
      continue;
    }
    if (!oferta.grados.includes(estudiante.grado)) {
      advertencias.push(`La oferta ${oferta.id} no está autorizada para el grado de ${f.codigo}, pero se respeta la asignación fijada.`);
    }
    asignaciones.set(f.codigo, { codigo: f.codigo, ofertaId: oferta.id, ronda: 'fijada', via: 'fijada' });
    ocupados.set(oferta.id, ocupados.get(oferta.id)! + 1);
  }
  for (const o of ofertas) {
    if (ocupados.get(o.id)! > o.cupo) {
      advertencias.push(`La oferta ${o.id} tiene ${ocupados.get(o.id)} asignaciones fijadas y solo ${o.cupo} cupos.`);
    }
  }

  // 2. Opciones válidas de cada estudiante que participa en las rondas.
  //    opciones[0] = 1.ª opción, etc.; null = opción ausente o inválida.
  //    Cada opción compite en la ronda de SU posición (no se corren hacia adelante).
  const opcionesPorCodigo = new Map<string, (number | null)[]>();
  for (const e of estudiantes) {
    if (asignaciones.has(e.codigo)) continue;
    if (esPreescolar(e.grado)) {
      pendientes.push({ codigo: e.codigo, motivo: 'preescolar_sin_asignar' });
      continue;
    }
    const prefs = Object.hasOwn(entrada.preferencias, e.codigo) ? entrada.preferencias[e.codigo] : [];
    if (prefs.length === 0) {
      pendientes.push({ codigo: e.codigo, motivo: 'sin_preferencias' });
      continue;
    }
    const opciones = RONDAS.map((_, i) => {
      const id = prefs[i];
      const oferta = ofertaPorId.get(id);
      const valida = oferta !== undefined
        && oferta.activa
        && oferta.grados.includes(e.grado)
        && !prefs.slice(0, i).includes(id); // repetida → se ignora
      return valida ? id : null;
    });
    if (opciones.every((o) => o === null)) {
      pendientes.push({ codigo: e.codigo, motivo: 'sin_opciones_validas' });
      continue;
    }
    opcionesPorCodigo.set(e.codigo, opciones);
  }

  // 3. Rondas. Cada ronda se resuelve completa antes de la siguiente.
  for (const ronda of RONDAS) {
    // Solicitudes de esta ronda, agrupadas por oferta (estudiantes ya en orden de código).
    const solicitudes = new Map<number, EstudianteAsignacion[]>();
    for (const e of estudiantes) {
      const opciones = opcionesPorCodigo.get(e.codigo);
      if (!opciones || asignaciones.has(e.codigo)) continue;
      const id = opciones[ronda - 1];
      if (id === null) continue;
      if (!solicitudes.has(id)) solicitudes.set(id, []);
      solicitudes.get(id)!.push(e);
    }

    for (const oferta of ofertas) {
      const aspirantes = solicitudes.get(oferta.id);
      if (!aspirantes) continue;
      const disponibles = libres(oferta.id);

      let ganadores: EstudianteAsignacion[];
      let via: Asignacion['via'];
      if (aspirantes.length <= disponibles) {
        ganadores = aspirantes;
        via = 'directa';
      } else if (disponibles === 0) {
        ganadores = [];
        via = 'directa';
      } else {
        via = 'sorteo';
        const registro: RegistroSorteo = {
          ronda, ofertaId: oferta.id, solicitudes: aspirantes.length, cupos: disponibles, ganadores: [],
        };
        if (proporcionalPorGrupo) {
          const porGrupo = new Map<string, EstudianteAsignacion[]>();
          for (const a of aspirantes) {
            const clave = claveGrupo(a);
            if (!porGrupo.has(clave)) porGrupo.set(clave, []);
            porGrupo.get(clave)!.push(a);
          }
          const claves = [...porGrupo.keys()].sort(compararTexto);
          const cuotas = repartirMayorResiduo(
            disponibles,
            claves.map((clave) => ({ clave, solicitudes: porGrupo.get(clave)!.length })),
            aleatorio,
          );
          registro.reparto = claves.map((clave) => ({
            grupo: clave, solicitudes: porGrupo.get(clave)!.length, cupos: cuotas.get(clave)!,
          }));
          ganadores = claves.flatMap((clave) =>
            barajar(porGrupo.get(clave)!, aleatorio).slice(0, cuotas.get(clave)!));
        } else {
          ganadores = barajar(aspirantes, aleatorio).slice(0, disponibles);
        }
        registro.ganadores = ganadores.map((g) => g.codigo).sort(compararTexto);
        sorteos.push(registro);
      }

      for (const g of ganadores) {
        asignaciones.set(g.codigo, { codigo: g.codigo, ofertaId: oferta.id, ronda, via });
      }
      ocupados.set(oferta.id, ocupados.get(oferta.id)! + ganadores.length);
    }
  }

  // 4. Quienes participaron y no obtuvieron cupo.
  for (const codigo of opcionesPorCodigo.keys()) {
    if (!asignaciones.has(codigo)) pendientes.push({ codigo, motivo: 'sin_cupo' });
  }

  const listaAsignaciones = [...asignaciones.values()].sort((a, b) => compararTexto(a.codigo, b.codigo));
  const contar = (ronda: Asignacion['ronda']) => listaAsignaciones.filter((a) => a.ronda === ronda).length;
  pendientes.sort((a, b) => compararTexto(a.codigo, b.codigo));

  return {
    semilla,
    proporcionalPorGrupo,
    asignaciones: listaAsignaciones,
    pendientes,
    ocupacion: ofertas.map((o) => ({
      ofertaId: o.id, cupo: o.cupo, ocupados: ocupados.get(o.id)!, libres: libres(o.id),
    })),
    sorteos,
    advertencias,
    resumen: {
      total: estudiantes.length,
      fijadas: contar('fijada'),
      primeraOpcion: contar(1),
      segundaOpcion: contar(2),
      terceraOpcion: contar(3),
      pendientes: pendientes.length,
    },
  };
}
