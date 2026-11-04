// Catálogo cerrado de grados y paquetes.
// Tener una lista cerrada evita que "4", "4°" y "Cuarto" se traten como grados distintos.

import type { CodigoGrado, Jornada, Salon } from '../types';

export const GRADOS: { codigo: CodigoGrado; etiqueta: string }[] = [
  { codigo: 'PREJARDIN', etiqueta: 'Prejardín' },
  { codigo: 'JARDIN', etiqueta: 'Jardín' },
  { codigo: 'TRANSICION', etiqueta: 'Transición' },
  { codigo: '1', etiqueta: '1°' },
  { codigo: '2', etiqueta: '2°' },
  { codigo: '3', etiqueta: '3°' },
  { codigo: '4', etiqueta: '4°' },
  { codigo: '5', etiqueta: '5°' },
  { codigo: '6', etiqueta: '6°' },
  { codigo: '7', etiqueta: '7°' },
  { codigo: '8', etiqueta: '8°' },
  { codigo: '9', etiqueta: '9°' },
  { codigo: '10', etiqueta: '10°' },
  { codigo: '11', etiqueta: '11°' },
];

export const PREESCOLAR: CodigoGrado[] = ['PREJARDIN', 'JARDIN', 'TRANSICION'];

/** Paquetes de grados, usados para filtrar y agrupar la oferta. */
export const PAQUETES: { id: string; nombre: string; grados: CodigoGrado[] }[] = [
  { id: 'preescolar', nombre: 'Preescolar', grados: PREESCOLAR },
  { id: 'primero', nombre: '1°', grados: ['1'] },
  { id: '2-3', nombre: '2° y 3°', grados: ['2', '3'] },
  { id: '4-5', nombre: '4° y 5°', grados: ['4', '5'] },
  { id: '6-8', nombre: '6° a 8°', grados: ['6', '7', '8'] },
  { id: '9-11', nombre: '9° a 11°', grados: ['9', '10', '11'] },
];

export function etiquetaGrado(codigo: CodigoGrado): string {
  return GRADOS.find((g) => g.codigo === codigo)?.etiqueta ?? codigo;
}

export function esPreescolar(codigo: CodigoGrado): boolean {
  return PREESCOLAR.includes(codigo);
}

/** Identificador único de un salón (grado + grupo + jornada), p. ej. "PREJARDIN|PJA|MAÑANA". */
export function claveSalon(s: Salon): string {
  return `${s.grado}|${s.grupo}|${s.jornada}`;
}

/** Ordena salones por grado (según el catálogo), luego grupo y jornada. */
export function compararSalones(a: Salon, b: Salon): number {
  const orden = (g: CodigoGrado) => GRADOS.findIndex((x) => x.codigo === g);
  return orden(a.grado) - orden(b.grado)
    || a.grupo.localeCompare(b.grupo, 'es')
    || a.jornada.localeCompare(b.jornada, 'es');
}

/** Resume una lista de grados: ['6','7','8','9'] → "6° a 9°". */
export function resumenGrados(grados: CodigoGrado[]): string {
  if (grados.length === 0) return 'Sin grados';
  const orden = GRADOS.map((g) => g.codigo);
  const indices = [...grados].map((g) => orden.indexOf(g)).sort((a, b) => a - b);
  const tramos: string[] = [];
  let inicio = indices[0];
  let previo = indices[0];
  for (const i of [...indices.slice(1), -99]) {
    if (i === previo + 1) { previo = i; continue; }
    const a = etiquetaGrado(orden[inicio]);
    const b = etiquetaGrado(orden[previo]);
    tramos.push(inicio === previo ? a : previo === inicio + 1 ? `${a} y ${b}` : `${a} a ${b}`);
    inicio = i; previo = i;
  }
  return tramos.join(', ');
}

// ---------- Normalización de lo que venga escrito en el Excel ----------

function limpiar(texto: string): string {
  return texto
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // quita tildes
    .toLowerCase()
    .replace(/[°º]/g, '')
    .replace(/\bgrado\b/g, '')
    .replace(/[-_.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PALABRAS: Record<string, CodigoGrado> = {
  prejardin: 'PREJARDIN', 'pre jardin': 'PREJARDIN', jardin: 'JARDIN',
  transicion: 'TRANSICION', '0': 'TRANSICION',
  primero: '1', segundo: '2', tercero: '3', cuarto: '4', quinto: '5', sexto: '6',
  septimo: '7', octavo: '8', noveno: '9', decimo: '10', once: '11', undecimo: '11',
};

/** Convierte "4°", "Cuarto", "grado 4" → '4'. Devuelve null si no lo reconoce. */
export function normalizarGrado(valor: unknown): CodigoGrado | null {
  const t = limpiar(String(valor ?? ''));
  if (!t) return null;
  if (PALABRAS[t]) return PALABRAS[t];
  const n = Number(t);
  if (Number.isInteger(n) && n >= 1 && n <= 11) return String(n) as CodigoGrado;
  return null;
}

/** Convierte "mañana", "M", "JM" → 'MAÑANA', etc. */
export function normalizarJornada(valor: unknown): Jornada | null {
  const t = limpiar(String(valor ?? ''));
  if (['manana', 'm', 'jm', 'jornada manana'].includes(t)) return 'MAÑANA';
  if (['tarde', 't', 'jt', 'jornada tarde'].includes(t)) return 'TARDE';
  if (['unica', 'u', 'ju', 'jornada unica', 'completa'].includes(t)) return 'ÚNICA';
  return null;
}
