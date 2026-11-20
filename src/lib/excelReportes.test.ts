import { describe, expect, it } from 'vitest';
import ExcelJS from 'exceljs';
import { altoFilaCombinada, anchos, crearArchivoExcel } from './excelReportes';
import type { LibroReporte } from './reportes';

describe('ancho de las columnas', () => {
  it('el encabezado cabe completo: negrita + flecha del filtro', () => {
    const [codigo, opcion] = anchos({ columnas: ['Código', 'Opción obtenida'], filas: [['A1', '1.ª']] });
    expect(codigo).toBeGreaterThanOrEqual(Math.ceil('Código'.length * 1.2) + 4);
    expect(opcion).toBeGreaterThanOrEqual(Math.ceil('Opción obtenida'.length * 1.2) + 4);
  });
  it('un contenido largo ensancha la columna, con un máximo de 45', () => {
    expect(anchos({ columnas: ['Motivo'], filas: [['x'.repeat(30)]] })[0]).toBe(32);
    expect(anchos({ columnas: ['Motivo'], filas: [['x'.repeat(200)]] })[0]).toBe(45);
  });
  it('nunca menos de 8', () => {
    expect(anchos({ columnas: ['N'], filas: [] })[0]).toBe(8);
  });
});

describe('alto de las filas combinadas (título y encabezado)', () => {
  it('más líneas cuanto más angosta es la tabla', () => {
    const texto = 'I.E. San Francisco de Asís · Estudiantes pendientes — BORRADOR · Generado el 20/11/2026, 10:30 · Estado: Borrador';
    const ancha = altoFilaCombinada(texto, 200, 12, true);
    const angosta = altoFilaCombinada(texto, 40, 12, true);
    expect(ancha).toBeLessThan(angosta);
    expect(angosta).toBeGreaterThanOrEqual(3 * 12 * 1.35); // al menos 3 líneas
  });
});

describe('archivo Excel generado', () => {
  it('aplica los anchos y el alto del título', async () => {
    const titulo = 'I.E. San Francisco de Asís · Estudiantes pendientes · Generado el 20/11/2026, 10:30 · Estado: Aprobada';
    const libro: LibroReporte = {
      titulo: 'Prueba', nombreArchivo: 'prueba.xlsx',
      hojas: [{ nombre: 'Hoja', filaTitulo: titulo, encabezado: null, columnas: ['Código', 'Motivo'], filas: [['A1', 'Sin cupo en sus opciones']], notaVacia: null }],
    };
    const leido = new ExcelJS.Workbook();
    await leido.xlsx.load(await crearArchivoExcel(libro));
    const ws = leido.getWorksheet('Hoja')!;
    const esperados = anchos(libro.hojas[0]);
    expect(ws.getColumn(1).width).toBe(esperados[0]);
    expect(ws.getColumn(2).width).toBe(esperados[1]);
    expect(ws.getRow(1).height).toBe(altoFilaCombinada(titulo, esperados[0] + esperados[1], 12, true));
  });
});
