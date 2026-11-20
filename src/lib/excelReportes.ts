// ESCRITURA de los reportes en Excel con ExcelJS.
// Recibe el modelo preparado por src/lib/reportes.ts; aquí solo se da formato.
// ExcelJS se carga solo cuando se necesita (import dinámico) para que la app abra rápido.

import type { HojaReporte, LibroReporte } from './reportes';
import { COLEGIO } from './textos';
import { descargarArchivo, TIPO_XLSX } from './descarga';

/** Fondo del encabezado de las tablas: verde muy claro de la paleta del escudo (#E8F5EE). */
const COLOR_ENCABEZADO = 'FFE8F5EE';

const ANCHO_MINIMO = 8;
const ANCHO_MAXIMO = 45;
/** La negrita ocupa más que el texto normal. */
const FACTOR_NEGRITA = 1.2;
/** Espacio de la flecha del filtro automático, que va dentro de la celda del encabezado. */
const ESPACIO_FILTRO = 4;

/**
 * Ancho de cada columna (en caracteres de Excel): el mayor entre el encabezado (en negrita y con la flecha
 * del filtro) y el texto más largo de la columna. El encabezado nunca se corta, aunque pase del máximo.
 */
export function anchos(hoja: Pick<HojaReporte, 'columnas' | 'filas'>): number[] {
  return hoja.columnas.map((titulo, i) => {
    const encabezado = Math.ceil(titulo.length * FACTOR_NEGRITA) + ESPACIO_FILTRO;
    const contenido = Math.min(ANCHO_MAXIMO, Math.max(0, ...hoja.filas.map((f) => (f[i] ?? '').length)) + 2);
    return Math.max(ANCHO_MINIMO, encabezado, contenido);
  });
}

/**
 * Alto (en puntos) de una fila combinada a lo ancho de la tabla, para que su texto se vea completo.
 * Calcula cuántas líneas ocupa el texto en el ancho total de las columnas.
 */
export function altoFilaCombinada(texto: string, anchoTotal: number, tamanoLetra: number, negrita: boolean): number {
  const caracteresPorLinea = Math.max(1, Math.floor((anchoTotal * 11) / tamanoLetra / (negrita ? FACTOR_NEGRITA : 1)));
  const lineas = Math.max(1, Math.ceil(texto.length / caracteresPorLinea));
  return Math.ceil(lineas * tamanoLetra * 1.35) + 6;
}

/** Crea el archivo .xlsx en memoria. */
export async function crearArchivoExcel(libro: LibroReporte): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import('exceljs');
  const archivo = new ExcelJS.Workbook();
  archivo.creator = COLEGIO;
  archivo.title = libro.titulo;

  for (const hoja of libro.hojas) {
    const ws = archivo.addWorksheet(hoja.nombre, {
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    });
    const n = Math.max(1, hoja.columnas.length);
    const anchosColumnas = anchos(hoja);
    anchosColumnas.forEach((ancho, i) => { ws.getColumn(i + 1).width = ancho; });
    const anchoTotal = anchosColumnas.reduce((a, b) => a + b, 0);

    // Fila 1: colegio · título · fecha · estado (celda combinada a lo ancho de la tabla, con el alto necesario).
    const titulo = ws.addRow([hoja.filaTitulo]);
    ws.mergeCells(1, 1, 1, n);
    titulo.font = { bold: true, size: 12 };
    titulo.alignment = { wrapText: true, vertical: 'middle' };
    titulo.height = altoFilaCombinada(hoja.filaTitulo, anchoTotal, 12, true);

    if (hoja.encabezado) {
      const fila = ws.addRow([hoja.encabezado]);
      ws.mergeCells(fila.number, 1, fila.number, n);
      fila.font = { bold: true };
      fila.alignment = { wrapText: true, vertical: 'middle' };
      fila.height = altoFilaCombinada(hoja.encabezado, anchoTotal, 11, true);
    }
    ws.addRow([]);

    const encabezados = ws.addRow(hoja.columnas);
    encabezados.font = { bold: true };
    encabezados.eachCell((celda) => {
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_ENCABEZADO } };
      celda.border = { bottom: { style: 'thin' } };
    });
    // Al bajar por la hoja, los títulos de las columnas quedan visibles.
    ws.views = [{ state: 'frozen', ySplit: encabezados.number }];

    if (hoja.filas.length > 0) {
      ws.addRows(hoja.filas);
      ws.autoFilter = {
        from: { row: encabezados.number, column: 1 },
        to: { row: encabezados.number + hoja.filas.length, column: hoja.columnas.length },
      };
    } else if (hoja.notaVacia) {
      ws.addRow([hoja.notaVacia]).font = { italic: true };
    }
  }

  return archivo.xlsx.writeBuffer() as Promise<ArrayBuffer>;
}

/** Crea el archivo y lo descarga en el navegador (no se envía a ningún servidor). */
export async function descargarReporte(libro: LibroReporte): Promise<void> {
  descargarArchivo(await crearArchivoExcel(libro), libro.nombreArchivo, TIPO_XLSX);
}
