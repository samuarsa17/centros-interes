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
export function compararEstudiantes(a: EstudianteDelCentro, b: EstudianteDelCentro): number {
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
