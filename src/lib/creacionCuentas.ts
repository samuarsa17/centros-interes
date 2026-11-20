// Reglas puras de la creación de cuentas (sin Supabase ni React): lotes, resumen,
// agrupación por salón y armado de las tarjetas imprimibles.

import { claveSalon, compararSalones, esPreescolar, etiquetaGrado } from '../data/grados';
import type { EstudianteRegistrado, Jornada, ResultadoCuenta, Salon } from '../types';

/** Dirección de la aplicación que va impresa en cada tarjeta. */
export const DIRECCION_APP = 'https://centros-interes-sfa.pages.dev';

/** Máximo de estudiantes por llamada a crear-cuentas (lo exige la Edge Function). */
export const TAMANO_LOTE = 200;

/** [1..450] con tamaño 200 → [[1..200], [201..400], [401..450]], en el mismo orden. */
export function dividirEnLotes<T>(elementos: readonly T[], tamano: number = TAMANO_LOTE): T[][] {
  if (!Number.isInteger(tamano) || tamano <= 0) throw new Error('El tamaño del lote debe ser un entero positivo.');
  const lotes: T[][] = [];
  for (let i = 0; i < elementos.length; i += tamano) lotes.push(elementos.slice(i, i + tamano));
  return lotes;
}

export interface ResultadoLotes {
  resultados: ResultadoCuenta[];
  /** Ids que no llegaron a procesarse porque un lote falló. */
  pendientes: number[];
  /** Mensaje del lote que falló (si alguno falló). */
  error?: string;
}

/**
 * Llama a `crear` lote por lote, uno tras otro. Si un lote falla, se detiene, pero CONSERVA
 * los resultados de los lotes anteriores (esas cuentas ya existen y sus contraseñas no se recuperan).
 */
export async function crearEnLotes(
  ids: readonly number[],
  crear: (lote: number[]) => Promise<ResultadoCuenta[]>,
  alAvanzar?: (loteActual: number, totalLotes: number) => void,
  tamano: number = TAMANO_LOTE,
): Promise<ResultadoLotes> {
  const lotes = dividirEnLotes(ids, tamano);
  const resultados: ResultadoCuenta[] = [];
  for (let i = 0; i < lotes.length; i++) {
    alAvanzar?.(i + 1, lotes.length);
    try {
      resultados.push(...(await crear(lotes[i])));
    } catch (err) {
      return { resultados, pendientes: lotes.slice(i).flat(), error: (err as Error).message };
    }
  }
  return { resultados, pendientes: [] };
}

export interface Resumen {
  creadas: number;
  omitidas: number;
  conError: number;
}

export function resumirResultados(resultados: readonly ResultadoCuenta[]): Resumen {
  const contar = (r: ResultadoCuenta['resultado']) => resultados.filter((x) => x.resultado === r).length;
  return { creadas: contar('creada'), omitidas: contar('omitida'), conError: contar('error') };
}

/** Puede recibir cuenta: activo, sin cuenta y no es de preescolar. */
export function necesitaCuenta(e: EstudianteRegistrado): boolean {
  return e.activo && !e.conCuenta && !esPreescolar(e.grado);
}

export interface GrupoSalon {
  clave: string;
  salon: Salon;
  estudiantes: EstudianteRegistrado[];
  /** Ids de los que necesitan cuenta (para el botón "Crear cuentas" del salón). */
  sinCuenta: number[];
}

function compararNombres(a: { apellidos: string; nombres: string }, b: { apellidos: string; nombres: string }) {
  return a.apellidos.localeCompare(b.apellidos, 'es') || a.nombres.localeCompare(b.nombres, 'es');
}

/** Agrupa por salón (grado + grupo + jornada), en el orden de siempre, con apellidos ordenados. */
export function agruparPorSalon(lista: readonly EstudianteRegistrado[]): GrupoSalon[] {
  const grupos = new Map<string, GrupoSalon>();
  for (const e of lista) {
    const salon: Salon = { grado: e.grado, grupo: e.grupo, jornada: e.jornada };
    const clave = claveSalon(salon);
    let g = grupos.get(clave);
    if (!g) { g = { clave, salon, estudiantes: [], sinCuenta: [] }; grupos.set(clave, g); }
    g.estudiantes.push(e);
  }
  const ordenados = [...grupos.values()].sort((a, b) => compararSalones(a.salon, b.salon));
  for (const g of ordenados) {
    g.estudiantes.sort(compararNombres);
    g.sinCuenta = g.estudiantes.filter(necesitaCuenta).map((e) => e.id);
  }
  return ordenados;
}

/** "4° · Grupo A · Mañana" */
export function descripcionSalon(s: Salon): string {
  return `${etiquetaGrado(s.grado)} · Grupo ${s.grupo} · ${jornadaLegible(s.jornada)}`;
}

function jornadaLegible(j: Jornada): string {
  return j.charAt(0) + j.slice(1).toLowerCase();
}

export interface Tarjeta {
  id: number;
  nombreCompleto: string;
  /** Grado, grupo y jornada, p. ej. "4° · Grupo A · Mañana". */
  salon: string;
  grupo: string;
  codigo: string;
  contrasena: string;
  direccion: string;
}

/**
 * Tarjetas recortables: solo cuentas CREADAS con contraseña, ordenadas por salón y apellidos.
 * Grado y jornada salen de la lista local (la Edge Function no los devuelve).
 */
export function armarTarjetas(
  resultados: readonly ResultadoCuenta[],
  estudiantesPorId: ReadonlyMap<number, EstudianteRegistrado>,
  direccion: string = DIRECCION_APP,
): Tarjeta[] {
  const conDatos = resultados
    .filter((r) => r.resultado === 'creada' && r.contrasena)
    .map((r) => {
      const e = estudiantesPorId.get(r.id);
      const apellidos = r.apellidos ?? e?.apellidos ?? '';
      const nombres = r.nombres ?? e?.nombres ?? '';
      const grupo = r.grupo ?? e?.grupo ?? '';
      const salon: Salon | null = e ? { grado: e.grado, grupo, jornada: e.jornada } : null;
      return {
        salonOrden: salon,
        apellidos,
        nombres,
        tarjeta: {
          id: r.id,
          nombreCompleto: `${nombres} ${apellidos}`.trim(),
          salon: salon ? descripcionSalon(salon) : `Grupo ${grupo}`,
          grupo,
          codigo: r.codigo ?? e?.codigo ?? '',
          contrasena: r.contrasena as string,
          direccion,
        },
      };
    });

  conDatos.sort((a, b) =>
    (a.salonOrden && b.salonOrden ? compararSalones(a.salonOrden, b.salonOrden) : 0) || compararNombres(a, b));
  return conDatos.map((x) => x.tarjeta);
}
