// Lectura y validación del Excel de estudiantes, y descarga de la plantilla.
// ExcelJS se carga solo cuando se necesita (import dinámico) para que la app abra rápido.

import type { Estudiante } from '../types';
import { normalizarGrado, normalizarJornada } from '../data/grados';
import { descargarArchivo, TIPO_XLSX } from './descarga';
import { motivoCodigoInvalido } from '../../supabase/functions/_shared/cuentas.ts';

export interface FilaConError {
  fila: number; // número de fila en el Excel
  errores: string[];
  datos: Record<string, string>;
}

export interface ResultadoImportacion {
  validos: Estudiante[];
  conError: FilaConError[];
  columnasFaltantes: string[];
}

/** Columnas requeridas y los nombres de encabezado que aceptamos para cada una. */
const COLUMNAS = {
  apellidos: ['apellidos', 'apellido'],
  nombres: ['nombres', 'nombre'],
  codigo: ['codigo institucional', 'codigo', 'cod', 'codigo estudiante'],
  grado: ['grado'],
  grupo: ['grupo', 'salon', 'curso'],
  jornada: ['jornada'],
} as const;

type Campo = keyof typeof COLUMNAS;

const ETIQUETAS: Record<Campo, string> = {
  apellidos: 'APELLIDOS', nombres: 'NOMBRES', codigo: 'CÓDIGO INSTITUCIONAL',
  grado: 'GRADO', grupo: 'GRUPO', jornada: 'JORNADA',
};

const simplificar = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Convierte el valor de una celda de ExcelJS a texto. */
function textoCelda(valor: unknown): string {
  if (valor == null) return '';
  if (typeof valor === 'object') {
    const v = valor as { text?: string; result?: unknown; richText?: { text: string }[] };
    if (v.richText) return v.richText.map((p) => p.text).join('').trim();
    if (v.text != null) return String(v.text).trim();
    if (v.result != null) return String(v.result).trim();
  }
  return String(valor).trim();
}

export async function leerExcelEstudiantes(
  archivo: File,
  codigosExistentes: Set<string>,
): Promise<ResultadoImportacion> {
  const { default: ExcelJS } = await import('exceljs');
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await archivo.arrayBuffer());
  const hoja = libro.worksheets[0];
  if (!hoja) throw new Error('El archivo no tiene hojas.');

  // 1. Buscar la fila de encabezados (entre las primeras 10 filas).
  let filaEncabezado = 0;
  const posicion: Partial<Record<Campo, number>> = {};
  for (let r = 1; r <= Math.min(10, hoja.rowCount) && !filaEncabezado; r++) {
    const encontrados: Partial<Record<Campo, number>> = {};
    hoja.getRow(r).eachCell((celda, col) => {
      const t = simplificar(textoCelda(celda.value));
      for (const campo of Object.keys(COLUMNAS) as Campo[]) {
        if ((COLUMNAS[campo] as readonly string[]).includes(t) && !encontrados[campo]) encontrados[campo] = col;
      }
    });
    if (Object.keys(encontrados).length >= 3) { filaEncabezado = r; Object.assign(posicion, encontrados); }
  }

  const columnasFaltantes = (Object.keys(COLUMNAS) as Campo[])
    .filter((c) => !posicion[c]).map((c) => ETIQUETAS[c]);
  if (!filaEncabezado || columnasFaltantes.length) {
    return { validos: [], conError: [], columnasFaltantes: filaEncabezado ? columnasFaltantes : Object.values(ETIQUETAS) };
  }

  // 2. Recorrer y validar cada fila.
  const validos: Estudiante[] = [];
  const conError: FilaConError[] = [];
  const vistosEnArchivo = new Map<string, number>();

  for (let r = filaEncabezado + 1; r <= hoja.rowCount; r++) {
    const fila = hoja.getRow(r);
    const datos = {} as Record<Campo, string>;
    for (const campo of Object.keys(COLUMNAS) as Campo[]) datos[campo] = textoCelda(fila.getCell(posicion[campo]!).value);
    if (Object.values(datos).every((v) => v === '')) continue; // fila vacía

    const errores: string[] = [];
    for (const campo of Object.keys(COLUMNAS) as Campo[]) {
      if (!datos[campo]) errores.push(`Falta ${ETIQUETAS[campo]}`);
    }
    const grado = normalizarGrado(datos.grado);
    if (datos.grado && !grado) errores.push(`Grado no reconocido: "${datos.grado}"`);
    const jornada = normalizarJornada(datos.jornada);
    if (datos.jornada && !jornada) errores.push(`Jornada no reconocida: "${datos.jornada}"`);

    const codigo = datos.codigo.toUpperCase();
    if (codigo) {
      // El código debe poder convertirse en cuenta (misma regla que la Edge Function crear-cuentas).
      const motivo = motivoCodigoInvalido(codigo);
      if (motivo) errores.push(`Código "${codigo}" no válido: ${motivo}`);
      if (vistosEnArchivo.has(codigo)) errores.push(`Código repetido (también en la fila ${vistosEnArchivo.get(codigo)})`);
      else vistosEnArchivo.set(codigo, r);
      if (codigosExistentes.has(codigo)) errores.push('Este código ya está cargado en el sistema');
    }

    if (errores.length) conError.push({ fila: r, errores, datos });
    else validos.push({
      codigo,
      apellidos: datos.apellidos.toUpperCase(),
      nombres: datos.nombres.toUpperCase(),
      grado: grado!,
      grupo: datos.grupo.toUpperCase(),
      jornada: jornada!,
    });
  }

  return { validos, conError, columnasFaltantes: [] };
}

/** Descarga una plantilla de Excel con los encabezados correctos y filas de ejemplo ficticias. */
export async function descargarPlantilla(): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Estudiantes');
  hoja.columns = [
    { header: 'APELLIDOS', key: 'a', width: 26 },
    { header: 'NOMBRES', key: 'n', width: 22 },
    { header: 'CÓDIGO INSTITUCIONAL', key: 'c', width: 22 },
    { header: 'GRADO', key: 'g', width: 12 },
    { header: 'GRUPO', key: 'gr', width: 10 },
    { header: 'JORNADA', key: 'j', width: 12 },
  ];
  hoja.getRow(1).font = { bold: true };
  hoja.addRows([
    { a: 'EJEMPLO PÉREZ', n: 'ANA', c: 'EJ-0001', g: '4°', gr: '4A', j: 'MAÑANA' },
    { a: 'EJEMPLO GÓMEZ', n: 'LUIS', c: 'EJ-0002', g: 'Transición', gr: 'TA', j: 'TARDE' },
  ]);
  const notas = libro.addWorksheet('Instrucciones');
  [
    'Borre las filas de ejemplo y pegue los estudiantes desde la fila 2.',
    'GRADO acepta: Prejardín, Jardín, Transición, 1 a 11 (también "4°" o "Cuarto").',
    'JORNADA acepta: MAÑANA, TARDE o ÚNICA.',
    'El CÓDIGO INSTITUCIONAL no puede repetirse.',
  ].forEach((t) => notas.addRow([t]));
  notas.getColumn(1).width = 80;

  descargarArchivo(await libro.xlsx.writeBuffer(), 'plantilla_estudiantes.xlsx', TIPO_XLSX);
}
