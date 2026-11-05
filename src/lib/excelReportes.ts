// ESCRITURA de los reportes en Excel con ExcelJS.
// Recibe el modelo preparado por src/lib/reportes.ts; aquí solo se da formato.
// ExcelJS se carga solo cuando se necesita (import dinámico) para que la app abra rápido.

import type { HojaReporte, LibroReporte } from './reportes';
import { COLEGIO } from './textos';
import { descargarArchivo, TIPO_XLSX } from './descarga';

const ANCHO_MINIMO = 8;
const ANCHO_MAXIMO = 45;

/** Ancho de cada columna según su texto más largo (encabezado incluido). */
function anchos(hoja: HojaReporte): number[] {
  return hoja.columnas.map((titulo, i) => {
    const largo = Math.max(titulo.length, ...hoja.filas.map((f) => (f[i] ?? '').length));
    return Math.min(ANCHO_MAXIMO, Math.max(ANCHO_MINIMO, largo + 2));
  });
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
    anchos(hoja).forEach((ancho, i) => { ws.getColumn(i + 1).width = ancho; });

    // Fila 1: colegio · título · fecha · estado (celda combinada a lo ancho de la tabla).
    const titulo = ws.addRow([hoja.filaTitulo]);
    ws.mergeCells(1, 1, 1, n);
    titulo.font = { bold: true, size: 12 };
    titulo.alignment = { wrapText: true, vertical: 'middle' };
    titulo.height = 34;

    if (hoja.encabezado) {
      const fila = ws.addRow([hoja.encabezado]);
      ws.mergeCells(fila.number, 1, fila.number, n);
      fila.font = { bold: true };
      fila.alignment = { wrapText: true, vertical: 'middle' };
      fila.height = 30;
    }
    ws.addRow([]);

    const encabezados = ws.addRow(hoja.columnas);
    encabezados.font = { bold: true };
    encabezados.eachCell((celda) => {
      celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2EEE6' } };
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
