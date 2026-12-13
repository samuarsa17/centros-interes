// Reglas puras de la pantalla del DOCENTE ("Mis Centros de Interés"): agrupar a los estudiantes asignados por
// centro, ordenarlos y armar el libro de Excel. Sin Supabase ni React, para poder probarlas.
// Los datos vienen de mis_centros_docente() y mis_estudiantes_docente(): el docente nunca ve el código del
// estudiante ni sus preferencias, y solo ve estudiantes cuando la propuesta está APROBADA.

import { compararSalones, etiquetaGrado, resumenGrados } from '../data/grados';
import type { CodigoGrado, Jornada } from '../types';
import type { HojaReporte, LibroReporte } from './reportes';
import { nombresDeHoja } from './reportes';
import { COLEGIO, etiquetaJornada, fechaArchivo, fechaHoraTitulo } from './textos';

export type EstadoPropuestaDocente = 'sin_propuesta' | 'borrador' | 'aprobada';

export interface CentroDocente {
  id: number;
  nombre: string;
  lineaFormacion: string;
  eje: string;
  grados: CodigoGrado[];
  activa: boolean;
}

export interface EstudianteDelCentro {
  apellidos: string;
  nombres: string;
  grado: CodigoGrado;
  grupo: string;
  jornada: Jornada;
}

export interface CentroConEstudiantes extends CentroDocente {
  estudiantes: EstudianteDelCentro[];
}

export interface DatosDocente {
  /** false = la cuenta no está unida a un docente activo (desactivado o sin vínculo). */
  activo: boolean;
  estadoPropuesta: EstadoPropuestaDocente;
  centros: CentroConEstudiantes[];
}

export const MENSAJE_DOCENTE_INACTIVO = 'Tu cuenta de docente no está activa. Comunícate con coordinación.';

export const AVISO_ESTADO: Record<EstadoPropuestaDocente, string | null> = {
  sin_propuesta: 'La asignación de estudiantes todavía no se ha hecho. Cuando coordinación la apruebe, aquí verás tus estudiantes.',
  borrador: 'La asignación todavía no está aprobada. Cuando coordinación la apruebe, aquí verás tus estudiantes.',
  aprobada: null,
};

/** Por salón (grado, grupo, jornada) y luego por apellidos y nombres, en español. */
function compararEstudiantes(a: EstudianteDelCentro, b: EstudianteDelCentro): number {
  const opciones = { sensitivity: 'base' } as const;
  return compararSalones(a, b)
    || a.apellidos.localeCompare(b.apellidos, 'es', opciones)
    || a.nombres.localeCompare(b.nombres, 'es', opciones);
}

/** Une los centros con sus estudiantes (por id de oferta) y los ordena. */
export function agruparPorCentro(
  centros: readonly CentroDocente[],
  estudiantes: readonly (EstudianteDelCentro & { ofertaId: number })[],
): CentroConEstudiantes[] {
  const porOferta = new Map<number, EstudianteDelCentro[]>();
  for (const { ofertaId, ...e } of estudiantes) {
    const lista = porOferta.get(ofertaId) ?? [];
    lista.push(e);
    porOferta.set(ofertaId, lista);
  }
  return [...centros]
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }))
    .map((c) => ({ ...c, estudiantes: (porOferta.get(c.id) ?? []).sort(compararEstudiantes) }));
}

export const COLUMNAS_LISTADO = ['N°', 'Apellidos', 'Nombres', 'Grado', 'Grupo', 'Jornada'];

/** Libro de Excel con una hoja por centro (los que se pidan), con la lista numerada. */
export function libroDocente(centros: readonly CentroConEstudiantes[], fecha: Date): LibroReporte {
  const titulo = 'Estudiantes de mis Centros de Interés';
  const nombres = nombresDeHoja(centros.map((c) => c.nombre));
  const hojas: HojaReporte[] = centros.map((c, i) => ({
    nombre: nombres[i],
    filaTitulo: `${COLEGIO} · ${titulo} · Generado el ${fechaHoraTitulo(fecha)}`,
    encabezado: `${c.nombre} · ${c.lineaFormacion} · ${c.eje} · Grados: ${resumenGrados(c.grados)} · `
      + `${c.estudiantes.length} estudiante${c.estudiantes.length === 1 ? '' : 's'}`,
    columnas: COLUMNAS_LISTADO,
    filas: c.estudiantes.map((e, n) => [
      String(n + 1), e.apellidos, e.nombres, etiquetaGrado(e.grado), e.grupo, etiquetaJornada(e.jornada),
    ]),
    notaVacia: 'No hay estudiantes asignados a este centro.',
  }));
  const base = centros.length === 1 ? `Estudiantes_${centros[0].nombre}` : 'Estudiantes_mis_centros';
  return {
    titulo,
    nombreArchivo: `${base.replace(/[\\/?*[\]:"<>|]/g, '-').replace(/\s+/g, '_')}_${fechaArchivo(fecha)}.xlsx`,
    hojas,
  };
}

// --- Pestaña «Estudiantes por grado» (13 dic 2026) ---
// Cualquier docente líder activo puede consultar un grado: todos sus estudiantes con el centro asignado.
// Viene de estudiantes_por_grado_docente(): sin código ni preferencias, y solo con la propuesta APROBADA.

export const PENDIENTE = 'Pendiente';

export interface EstudianteDeGrado extends EstudianteDelCentro {
  /** Nombre del centro asignado; null = pendiente (sin cupo, sin opciones o cargado después de generar). */
  centro: string | null;
}

export interface SalonDeGrado {
  grado: CodigoGrado;
  grupo: string;
  jornada: Jornada;
  estudiantes: EstudianteDeGrado[];
}

/** Texto del salón: «7° A · Mañana» (sin grupo o sin jornada, se omiten). */
export function nombreSalon(s: { grado: CodigoGrado; grupo: string; jornada: Jornada }): string {
  const jornada = s.jornada ? etiquetaJornada(s.jornada) : '';
  return [`${etiquetaGrado(s.grado)}${s.grupo ? ` ${s.grupo}` : ''}`, jornada].filter(Boolean).join(' · ');
}

/** Agrupa por salón (grado, grupo, jornada), en orden, con los estudiantes por apellidos y nombres. */
export function agruparPorSalon(estudiantes: readonly EstudianteDeGrado[]): SalonDeGrado[] {
  const salones = new Map<string, SalonDeGrado>();
  for (const e of [...estudiantes].sort(compararEstudiantes)) {
    const clave = `${e.grado}|${e.grupo}|${e.jornada}`;
    const salon = salones.get(clave) ?? { grado: e.grado, grupo: e.grupo, jornada: e.jornada, estudiantes: [] };
    salon.estudiantes.push(e);
    salones.set(clave, salon);
  }
  return [...salones.values()];
}

export const COLUMNAS_GRADO = ['N°', 'Apellidos', 'Nombres', 'Grupo', 'Jornada', 'Centro de interés'];

/** Libro de Excel de un grado: una hoja por salón, con el centro asignado a cada estudiante. */
export function libroGrado(grado: CodigoGrado, estudiantes: readonly EstudianteDeGrado[], fecha: Date): LibroReporte {
  const titulo = `Estudiantes de ${etiquetaGrado(grado)} y su Centro de Interés`;
  const salones = agruparPorSalon(estudiantes);
  const nombres = nombresDeHoja(salones.map(nombreSalon));
  const hojas: HojaReporte[] = salones.length === 0
    ? [{
      nombre: nombresDeHoja([etiquetaGrado(grado)])[0],
      filaTitulo: `${COLEGIO} · ${titulo} · Generado el ${fechaHoraTitulo(fecha)}`,
      encabezado: null,
      columnas: COLUMNAS_GRADO,
      filas: [],
      notaVacia: 'No hay estudiantes cargados en este grado.',
    }]
    : salones.map((s, i) => {
      const pendientes = s.estudiantes.filter((e) => e.centro === null).length;
      return {
        nombre: nombres[i],
        filaTitulo: `${COLEGIO} · ${titulo} · Generado el ${fechaHoraTitulo(fecha)}`,
        encabezado: `Salón ${nombreSalon(s)} · ${s.estudiantes.length} estudiante${s.estudiantes.length === 1 ? '' : 's'}`
          + (pendientes ? ` · ${pendientes} pendiente${pendientes === 1 ? '' : 's'}` : ''),
        columnas: COLUMNAS_GRADO,
        filas: s.estudiantes.map((e, n) => [
          String(n + 1), e.apellidos, e.nombres, e.grupo, etiquetaJornada(e.jornada), e.centro ?? PENDIENTE,
        ]),
        notaVacia: null,
      };
    });
  const base = `Estudiantes_${etiquetaGrado(grado)}_centros`;
  return {
    titulo,
    nombreArchivo: `${base.replace(/[\\/?*[\]:"<>|°]/g, '').replace(/\s+/g, '_')}_${fechaArchivo(fecha)}.xlsx`,
    hojas,
  };
}
