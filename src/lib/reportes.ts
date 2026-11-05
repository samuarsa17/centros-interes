// PREPARACIÓN DE LOS REPORTES (carta del colegio, punto 7).
//
// Funciones puras: reciben los datos y devuelven un "modelo de libro" (hojas, columnas
// y filas de texto). No usan ExcelJS ni pantallas; la escritura del archivo está en
// src/lib/excelReportes.ts. Así se pueden probar sin generar archivos.

import { claveSalon, compararSalones, esPreescolar, etiquetaGrado, resumenGrados } from '../data/grados';
import type { AsignacionPropuesta, Estudiante, Oferta, Preferencias, Propuesta } from '../types';
import { COLEGIO, MOTIVOS, NO_INCLUIDO, etiquetaJornada, fechaArchivo, fechaHoraTitulo } from './textos';

// ─── Modelo ──────────────────────────────────────────────────────────────────

export interface HojaReporte {
  /** Nombre válido para Excel (≤ 31 caracteres, sin / \ ? * [ ] :). */
  nombre: string;
  /** Primera fila: colegio, título, fecha y estado. */
  filaTitulo: string;
  /** Segunda fila opcional (datos del centro en los reportes por centro). */
  encabezado: string | null;
  columnas: string[];
  filas: string[][];
  /** Texto a mostrar si la hoja no tiene filas. */
  notaVacia: string | null;
}

export interface LibroReporte {
  titulo: string;
  nombreArchivo: string;
  hojas: HojaReporte[];
}

export interface DatosReporte {
  estudiantes: readonly Estudiante[];
  oferta: readonly Oferta[];
  preferencias: Readonly<Record<string, Preferencias>>;
  propuesta: Propuesta;
  /** Momento de generación (se recibe como dato para que las pruebas sean reproducibles). */
  fecha: Date;
}

export const TITULOS = {
  porGrupo: 'Estudiantes por grupo',
  porCentro: 'Estudiantes por Centro de Interés',
  centrosOpciones: 'Centros de Interés con 2.ª y 3.ª opción',
  pendientes: 'Estudiantes pendientes',
} as const;

const NO_APLICA = 'No aplica (preescolar)';
const SIN_OPCION = '—';

// ─── Nombres de hoja ─────────────────────────────────────────────────────────

const MAXIMO_HOJA = 31;
const PROHIBIDOS = /[\\/?*[\]:]/g;

/** Limpia un nombre para que Excel lo acepte (sin comprobar repetidos). */
export function limpiarNombreHoja(nombre: string): string {
  const limpio = nombre.replace(PROHIBIDOS, '-').replace(/\s+/g, ' ').trim().replace(/^'+|'+$/g, '');
  return (limpio || 'Hoja').slice(0, MAXIMO_HOJA).trim();
}

/** Limpia una lista de nombres y evita repetidos (Excel no distingue mayúsculas): "X", "X (2)"… */
export function nombresDeHoja(nombres: readonly string[]): string[] {
  const usados = new Set<string>(['history']); // "History" está reservado en Excel
  return nombres.map((original) => {
    const base = limpiarNombreHoja(original);
    let nombre = base;
    for (let n = 2; usados.has(nombre.toLowerCase()); n++) {
      const sufijo = ` (${n})`;
      nombre = base.slice(0, MAXIMO_HOJA - sufijo.length).trim() + sufijo;
    }
    usados.add(nombre.toLowerCase());
    return nombre;
  });
}

// ─── Ayudas ──────────────────────────────────────────────────────────────────

/** Orden por apellidos, luego nombres y código (español: sin distinguir mayúsculas ni tildes). */
export function compararPorApellidos(a: Estudiante, b: Estudiante): number {
  const opciones = { sensitivity: 'base' } as const;
  return a.apellidos.localeCompare(b.apellidos, 'es', opciones)
    || a.nombres.localeCompare(b.nombres, 'es', opciones)
    || (a.codigo < b.codigo ? -1 : a.codigo > b.codigo ? 1 : 0);
}

function filaTitulo(titulo: string, propuesta: Propuesta, fecha: Date): string {
  const borrador = propuesta.estado === 'borrador';
  return `${COLEGIO} · ${titulo}${borrador ? ' — BORRADOR' : ''} · Generado el ${fechaHoraTitulo(fecha)}`
    + ` · Estado: ${borrador ? 'Borrador' : 'Aprobada'}`;
}

function nombreArchivo(base: string, d: DatosReporte): string {
  return `${base}_${fechaArchivo(d.fecha)}${d.propuesta.estado === 'borrador' ? '_BORRADOR' : ''}.xlsx`;
}

/** Lo que se necesita de cada estudiante para llenar las filas. */
function contexto(d: DatosReporte) {
  const nombreCentro = new Map(d.oferta.map((o) => [o.id, o.nombre]));
  const asignacion = new Map<string, AsignacionPropuesta>(d.propuesta.asignaciones.map((a) => [a.codigo, a]));

  /** Opción 1, 2 o 3 (posición 0, 1 o 2) como texto. */
  const opcion = (e: Estudiante, i: number): string => {
    if (esPreescolar(e.grado)) return NO_APLICA;
    const id = d.preferencias[e.codigo]?.[i];
    return id === undefined ? SIN_OPCION : nombreCentro.get(id) ?? `Centro ${id}`;
  };

  const asignada = (e: Estudiante): number | null => asignacion.get(e.codigo)?.ofertaId ?? null;

  const opcionObtenida = (e: Estudiante): string => {
    const a = asignacion.get(e.codigo);
    if (!a || a.ofertaId === null) return 'Pendiente';
    if (a.origen === 'manual') return 'Ajuste manual';
    if (a.origen === 'preescolar') return 'Preescolar';
    return `${a.ronda}.ª`;
  };

  const motivo = (e: Estudiante): string => {
    const m = asignacion.get(e.codigo)?.motivoPendiente;
    return m ? MOTIVOS[m] : NO_INCLUIDO;
  };

  return { nombreCentro, opcion, asignada, opcionObtenida, motivo };
}

// ─── Reporte 1: Estudiantes por grupo ────────────────────────────────────────

/** Una hoja por salón. Si un grupo existe en varias jornadas (o grados), se distinguen en el nombre. */
export function reportePorGrupo(d: DatosReporte): LibroReporte {
  const c = contexto(d);
  const porSalon = new Map<string, Estudiante[]>();
  for (const e of d.estudiantes) {
    const clave = claveSalon(e);
    if (!porSalon.has(clave)) porSalon.set(clave, []);
    porSalon.get(clave)!.push(e);
  }
  const salones = [...porSalon.values()].map((lista) => lista[0]).sort(compararSalones);

  const etiquetas = salones.map((s) => {
    const mismoGrupo = salones.filter((x) => x.grupo === s.grupo);
    let etiqueta = s.grupo;
    if (mismoGrupo.some((x) => x.grado !== s.grado)) etiqueta = `${etiquetaGrado(s.grado)} ${etiqueta}`;
    if (mismoGrupo.some((x) => x.jornada !== s.jornada)) etiqueta = `${etiqueta} ${etiquetaJornada(s.jornada)}`;
    return etiqueta;
  });
  const nombres = nombresDeHoja(etiquetas);
  const titulo = filaTitulo(TITULOS.porGrupo, d.propuesta, d.fecha);

  return {
    titulo: TITULOS.porGrupo,
    nombreArchivo: nombreArchivo('reporte_por_grupo', d),
    hojas: salones.map((s, i) => ({
      nombre: nombres[i],
      filaTitulo: titulo,
      encabezado: `Grupo ${s.grupo} · ${etiquetaGrado(s.grado)} · Jornada ${etiquetaJornada(s.jornada)}`,
      columnas: ['Código', 'Apellidos', 'Nombres', 'Opción 1', 'Opción 2', 'Opción 3', 'Centro asignado', 'Opción obtenida'],
      filas: [...porSalon.get(claveSalon(s))!].sort(compararPorApellidos).map((e) => {
        const id = c.asignada(e);
        return [
          e.codigo, e.apellidos, e.nombres, c.opcion(e, 0), c.opcion(e, 1), c.opcion(e, 2),
          id === null ? 'Pendiente' : c.nombreCentro.get(id) ?? `Centro ${id}`, c.opcionObtenida(e),
        ];
      }),
      notaVacia: null,
    })),
  };
}

// ─── Reportes 2 y 3: por Centro de Interés ───────────────────────────────────

function reporteCentros(d: DatosReporte, conOpciones: boolean): LibroReporte {
  const c = contexto(d);
  const porCentro = new Map<number, Estudiante[]>();
  for (const e of d.estudiantes) {
    const id = c.asignada(e);
    if (id === null) continue; // los pendientes NO van en los reportes por centro
    if (!porCentro.has(id)) porCentro.set(id, []);
    porCentro.get(id)!.push(e);
  }
  // Centros activos (aunque estén vacíos) y cualquier otro que tenga estudiantes.
  const centros = d.oferta
    .filter((o) => o.estado === 'activo' || porCentro.has(o.id))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  const nombres = nombresDeHoja(centros.map((o) => o.nombre));
  const tituloReporte = conOpciones ? TITULOS.centrosOpciones : TITULOS.porCentro;
  const titulo = filaTitulo(tituloReporte, d.propuesta, d.fecha);

  return {
    titulo: tituloReporte,
    nombreArchivo: nombreArchivo(conOpciones ? 'reporte_centros_opciones_2_3' : 'reporte_por_centro', d),
    hojas: centros.map((o, i) => {
      const estudiantes = [...(porCentro.get(o.id) ?? [])].sort(compararPorApellidos);
      return {
        nombre: nombres[i],
        filaTitulo: titulo,
        encabezado: `${o.nombre} · Docente líder: ${o.docente ?? 'Sin asignar'} · Grados: ${resumenGrados(o.grados)}`
          + ` · Ocupados/cupo: ${estudiantes.length}/${o.cupo}`,
        columnas: ['Código', 'Apellidos', 'Nombres', 'Grado', 'Grupo', 'Jornada',
          ...(conOpciones ? ['Opción 2', 'Opción 3'] : [])],
        filas: estudiantes.map((e) => [
          e.codigo, e.apellidos, e.nombres, etiquetaGrado(e.grado), e.grupo, etiquetaJornada(e.jornada),
          ...(conOpciones ? [c.opcion(e, 1), c.opcion(e, 2)] : []),
        ]),
        notaVacia: 'Sin estudiantes asignados.',
      };
    }),
  };
}

export const reportePorCentro = (d: DatosReporte) => reporteCentros(d, false);
export const reporteCentrosConOpciones = (d: DatosReporte) => reporteCentros(d, true);

// ─── Reporte 4: Estudiantes pendientes ───────────────────────────────────────

export function reportePendientes(d: DatosReporte): LibroReporte {
  const c = contexto(d);
  const pendientes = d.estudiantes.filter((e) => c.asignada(e) === null).sort(compararPorApellidos);
  return {
    titulo: TITULOS.pendientes,
    nombreArchivo: nombreArchivo('reporte_pendientes', d),
    hojas: [{
      nombre: 'Pendientes',
      filaTitulo: filaTitulo(TITULOS.pendientes, d.propuesta, d.fecha),
      encabezado: null,
      columnas: ['Código', 'Apellidos', 'Nombres', 'Grado', 'Grupo', 'Jornada', 'Opción 1', 'Opción 2', 'Opción 3', 'Motivo'],
      filas: pendientes.map((e) => [
        e.codigo, e.apellidos, e.nombres, etiquetaGrado(e.grado), e.grupo, etiquetaJornada(e.jornada),
        c.opcion(e, 0), c.opcion(e, 1), c.opcion(e, 2), c.motivo(e),
      ]),
      notaVacia: 'No hay estudiantes pendientes.',
    }],
  };
}
