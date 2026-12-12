// Datos 100 % FICTICIOS para las pruebas de las pantallas (nunca datos reales de estudiantes: Ley 1581 de 2012).
// Los usan las clases en memoria de src/data/enMemoria.ts.

import type { DatosOferta } from '../data/oferta';
import type { Docente } from '../lib/docentes';
import type { Estudiante, EstudianteRegistrado, Oferta } from '../types';

const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString();
export const INSCRIPCION_ABIERTA = { abre: hace(2), cierra: hace(-5) };
export const INSCRIPCION_CERRADA = { abre: hace(9), cierra: hace(2) };

export const OFERTA: Oferta[] = [
  { id: 1, nombre: 'Robótica', lineaFormacion: 'Científicos en Acción', eje: 'Ciencia, Tecnología e Innovación', docente: 'Docente Ficticia A', grados: ['4', '5'], cupo: 2, estado: 'activo' },
  { id: 2, nombre: 'Pintura', lineaFormacion: 'Expresión Franciscana', eje: 'Expresión Artística', docente: 'Docente Ficticio B', grados: ['4', '5'], cupo: 35, estado: 'activo' },
  { id: 3, nombre: 'Narrativas', lineaFormacion: 'Expresión Franciscana', eje: 'Expresión Literaria', docente: 'Docente Ficticia C', grados: ['4', '5'], cupo: 35, estado: 'activo' },
  { id: 4, nombre: 'Teatro', lineaFormacion: 'Expresión Franciscana', eje: 'Expresión Corporal', docente: null, grados: ['4', '5'], cupo: 35, estado: 'por_definir' },
];

export const DOCENTES: Docente[] = [
  { id: 1, nombre: 'Docente Ficticia A', activo: true, correo: 'a@colegio.invalid', conCuenta: false, centros: [{ id: 1, nombre: 'Robótica', activo: true }] },
  { id: 2, nombre: 'Docente Ficticio B', activo: true, correo: null, conCuenta: false, centros: [{ id: 2, nombre: 'Pintura', activo: true }] },
  { id: 3, nombre: 'Docente Ficticia C', activo: true, correo: null, conCuenta: false, centros: [{ id: 3, nombre: 'Narrativas', activo: true }] },
  { id: 4, nombre: 'Docente Ficticio D', activo: false, correo: null, conCuenta: false, centros: [] },
];

export function datosOferta(): DatosOferta {
  return {
    oferta: structuredClone(OFERTA),
    docentes: DOCENTES.map(({ id, nombre, activo }) => ({ id, nombre, activo })),
    docenteDe: { 1: 1, 2: 2, 3: 3, 4: null },
    propuestaAprobada: false,
    conteos: { 1: { asignados: 2, preferencias: 3 } },
  };
}

/** 4 estudiantes de 5.º A (ficticios). */
export const ESTUDIANTES: Estudiante[] = ['01', '02', '03', '04'].map((n) => ({
  codigo: `FIC-${n}`, apellidos: `Ficticio ${n}`, nombres: `Estudiante ${n}`, grado: '5', grupo: 'A', jornada: 'MAÑANA',
}));

export const REGISTRADOS: EstudianteRegistrado[] = [
  ...ESTUDIANTES.map((e, i) => ({ ...e, id: i + 1, activo: true, conCuenta: i === 0 })),
  { codigo: 'FIC-90', apellidos: 'Ficticia Noventa', nombres: 'Preescolar', grado: 'TRANSICION', grupo: 'A', jornada: 'MAÑANA', id: 90, activo: true, conCuenta: false },
];

/** Los cuatro quieren Robótica primero (cupo 2): hay sorteo y dos pasan a su 2.ª opción. */
export const PREFERENCIAS: Record<string, number[]> = Object.fromEntries(ESTUDIANTES.map((e) => [e.codigo, [1, 2, 3]]));
