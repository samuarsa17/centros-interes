// Oferta de Centros de Interés entregada por el colegio (tabla de la coordinación).
// Los centros "Opción por definir" quedan con estado 'por_definir' y sin docente.

import type { CodigoGrado, Oferta } from '../src/types';

const CIENTIFICOS = 'Científicos en Acción';
const EXPRESION = 'Expresión Franciscana';

const G = {
  preescolar: ['PREJARDIN', 'JARDIN', 'TRANSICION'],
  primero: ['1'],
  d2a3: ['2', '3'],
  d4a5: ['4', '5'],
  d6a8: ['6', '7', '8'],
  d9a11: ['9', '10', '11'],
  d6a11: ['6', '7', '8', '9', '10', '11'],
} satisfies Record<string, CodigoGrado[]>;

type Fila = [linea: string, eje: string, nombre: string, docente: string | null, grados: CodigoGrado[]];

const FILAS: Fila[] = [
  // 2° y 3°
  [CIENTIFICOS, 'Educación Ambiental', 'Biodiversidad y Medio Ambiente', 'Francy Liliana Duarte García', G.d2a3],
  [EXPRESION, 'Expresión Corporal', 'Danza Folclórica', 'Fabio Vargas Archila', G.d2a3],
  [EXPRESION, 'Expresión Literaria', 'Creaciones Literarias', 'María Fernanda Villegas Villar', G.d2a3],
  [CIENTIFICOS, 'Pensamiento Lógico Matemático', 'Matemáticas Recreativas', 'Fernando', G.d2a3],
  // 4° y 5°
  [EXPRESION, 'Expresión Corporal', 'Telón de los Sueños', 'Ángela Ibeth López Espriella', G.d4a5],
  [EXPRESION, 'Expresión Literaria', 'Narrativas', 'Yolima del Carmen Navarro Carvajalino', G.d4a5],
  [CIENTIFICOS, 'Ciencia, Tecnología e Innovación', 'Robótica', 'Mónica Patricia Julio Díaz', G.d4a5],
  [EXPRESION, 'Expresión Artística', 'Pintura', 'Claudia Patricia Peña Oviedo', G.d4a5],
  [EXPRESION, 'Expresión Corporal', 'Microfútbol', 'Gabriela Poveda Díaz', G.d4a5],
  // Preescolar
  [EXPRESION, 'Expresión Artística', 'Carrusel de Fantasía', 'Doris Alba Bermúdez Jaimes', G.preescolar],
  [EXPRESION, 'Expresión Artística', 'Atelier Infantil', 'Paula Andrea Chaparro Castañeda', G.preescolar],
  [EXPRESION, 'Expresión Corporal', 'Danzarte', 'Yudy Andrea Corzo Orozco', G.preescolar],
  [EXPRESION, 'Expresión Literaria', 'Un mundo de historias mágicas', 'Yormary', G.preescolar],
  // 1°
  [EXPRESION, 'Expresión Literaria', 'Leo, me divierto y aprendo', 'Erica Alexandra Bermúdez Jaimes', G.primero],
  [EXPRESION, 'Expresión Corporal', 'Danzarte', 'Karina', G.primero],
  [EXPRESION, 'Expresión Corporal', 'Telón de los Sueños', 'Luisa', G.primero],
  // 6° a 11°
  [CIENTIFICOS, 'Ciencia, Tecnología e Innovación', 'Tiktokiando', 'Alix Rocío Duarte Suescún', G.d6a11],
  [CIENTIFICOS, 'Ciencia, Tecnología e Innovación', 'Asisbot', 'Carlos Eduardo Claros Rozos', G.d6a11],
  [EXPRESION, 'Expresión Corporal', 'Microfútbol', 'Edwin', G.d6a11],
  [EXPRESION, 'Expresión Artística', 'Miradas que transforman', 'Rosalba', G.d6a11],
  // Por definir 6° a 8°
  [EXPRESION, 'Expresión Corporal', 'Teatro', null, G.d6a8],
  [EXPRESION, 'Expresión Literaria', 'Bilingüismo', null, G.d6a8],
  [CIENTIFICOS, 'Educación Ambiental', 'Ambiental', null, G.d6a8],
  [CIENTIFICOS, 'Pensamiento Lógico Matemático', 'Juegos Mentales', null, G.d6a8],
  // Por definir 9° a 11°
  [CIENTIFICOS, 'Ciencia, Tecnología e Innovación', 'Reparación y Mantenimiento de Equipos', null, G.d9a11],
  [CIENTIFICOS, 'Educación Ambiental o Pensamiento Lógico Matemático', 'Estadística, laboratorio, otros', null, G.d9a11],
];

export const OFERTA_INICIAL: Oferta[] = FILAS.map(([lineaFormacion, eje, nombre, docente, grados], i) => ({
  id: i + 1,
  lineaFormacion,
  eje,
  nombre,
  docente,
  grados: [...grados],
  cupo: 35, // cupo máximo inicial indicado en la carta
  estado: docente ? 'activo' : 'por_definir',
}));
