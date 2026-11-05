// Pruebas de la preparación de los reportes. Todos los datos son FICTICIOS.
import { describe, expect, it } from 'vitest';
import {
  compararPorApellidos, limpiarNombreHoja, nombresDeHoja, reporteCentrosConOpciones, reportePendientes,
  reportePorCentro, reportePorGrupo, type DatosReporte, type LibroReporte,
} from './reportes';
import type { AsignacionPropuesta, Estudiante, Oferta, Propuesta } from '../types';

const est = (codigo: string, apellidos: string, nombres: string, grado: Estudiante['grado'], grupo: string,
  jornada: Estudiante['jornada'] = 'MAÑANA'): Estudiante => ({ codigo, apellidos, nombres, grado, grupo, jornada });

const ESTUDIANTES: Estudiante[] = [
  est('C3', 'Álvarez Ficticio', 'Zoe', '6', '6A'),
  est('C1', 'alvarez ficticio', 'Ana', '6', '6A'),          // mismo apellido sin tilde ni mayúscula
  est('C2', 'Zapata Ficticio', 'Luis', '6', '6A', 'TARDE'),  // 6A también en la tarde
  est('C4', 'Benítez Ficticio', 'Eva', '7', '7A'),
  est('C5', 'Castro Ficticio', 'Iván', 'TRANSICION', 'TA'),
  est('C6', 'Duarte Ficticio', 'Sol', '6', '6B'),            // pendiente sin cupo
  est('C7', 'Escobar Ficticio', 'Rita', '7', '7A'),          // cargado después de generar la propuesta
];

const of = (id: number, nombre: string, grados: Oferta['grados'], estado: Oferta['estado'] = 'activo'): Oferta => ({
  id, nombre, grados, estado, cupo: 35, lineaFormacion: 'Línea', eje: 'Eje', docente: `Docente Ficticio ${id}`,
});

const OFERTA: Oferta[] = [
  of(1, 'Robótica', ['6', '7']),
  of(2, 'Arte/Música: taller de expresión [avanzado]*', ['6', '7']), // nombre largo y con caracteres prohibidos
  of(3, 'Carrusel de Fantasía', ['PREJARDIN', 'JARDIN', 'TRANSICION']),
  of(4, 'Ajedrez', ['6', '7']),                                     // activo y sin estudiantes
  of(5, 'Teatro', ['6', '7'], 'inactivo'),                          // inactivo y sin estudiantes
];

const asig = (codigo: string, ofertaId: number | null, origen: AsignacionPropuesta['origen'],
  ronda: AsignacionPropuesta['ronda'] = null): AsignacionPropuesta => ({
  codigo, ofertaId, origen, ronda, motivoPendiente: ofertaId === null ? 'sin_cupo' : null,
});

function propuesta(estado: Propuesta['estado']): Propuesta {
  return {
    estado, semilla: 1, proporcionalPorGrupo: true, generadaEn: '2026-11-05T15:00:00.000Z', generadaPor: 'Prueba',
    aprobadaEn: null, aprobadaPor: null, advertencias: [], sorteos: [],
    asignaciones: [
      asig('C3', 1, 'algoritmo', 1),
      asig('C1', 2, 'algoritmo', 2),
      asig('C2', 1, 'manual'),
      asig('C4', 2, 'algoritmo', 3),
      asig('C5', 3, 'preescolar'),
      asig('C6', null, null),
    ],
  };
}

const DATOS: DatosReporte = {
  estudiantes: ESTUDIANTES,
  oferta: OFERTA,
  preferencias: { C3: [1, 2, 4], C1: [1, 2], C2: [2, 4, 1], C4: [1, 4, 2], C6: [1, 2, 4], C7: [4] },
  propuesta: propuesta('borrador'),
  fecha: new Date('2026-11-06T03:30:00Z'), // en Colombia todavía es 5 de noviembre, 22:30
};

/** Códigos de todas las filas de un libro (la columna 0 es el código). */
const codigos = (libro: LibroReporte) => libro.hojas.flatMap((h) => h.filas.map((f) => f[0]));
const hoja = (libro: LibroReporte, nombre: string) => libro.hojas.find((h) => h.nombre === nombre)!;

describe('reportePorGrupo', () => {
  const libro = reportePorGrupo(DATOS);

  it('cada estudiante aparece exactamente una vez', () => {
    expect(codigos(libro).sort()).toEqual(ESTUDIANTES.map((e) => e.codigo).sort());
  });

  it('una hoja por salón, en orden de grado; el grupo repetido en dos jornadas se distingue', () => {
    expect(libro.hojas.map((h) => h.nombre)).toEqual(['TA', '6A Mañana', '6A Tarde', '6B', '7A']);
  });

  it('ordena por apellidos (sin distinguir tildes ni mayúsculas) y luego por nombres', () => {
    expect(hoja(libro, '6A Mañana').filas.map((f) => f[0])).toEqual(['C1', 'C3']); // Ana antes que Zoe
    expect(hoja(libro, '7A').filas.map((f) => f[0])).toEqual(['C4', 'C7']);        // Benítez antes que Escobar
  });

  it('muestra las opciones, el centro asignado y la opción obtenida', () => {
    const fila = (codigo: string) => libro.hojas.flatMap((h) => h.filas).find((f) => f[0] === codigo)!;
    expect(fila('C3').slice(3)).toEqual(['Robótica', 'Arte/Música: taller de expresión [avanzado]*', 'Ajedrez', 'Robótica', '1.ª']);
    expect(fila('C1').slice(6)).toEqual(['Arte/Música: taller de expresión [avanzado]*', '2.ª']);
    expect(fila('C1')[5]).toBe('—'); // solo registró 2 opciones
    expect(fila('C4')[7]).toBe('3.ª');
    expect(fila('C2')[7]).toBe('Ajuste manual');
    expect(fila('C5').slice(3)).toEqual(['No aplica (preescolar)', 'No aplica (preescolar)', 'No aplica (preescolar)', 'Carrusel de Fantasía', 'Preescolar']);
    expect(fila('C6').slice(6)).toEqual(['Pendiente', 'Pendiente']);
    expect(fila('C7').slice(6)).toEqual(['Pendiente', 'Pendiente']);
  });

  it('las columnas son las pedidas', () => {
    expect(libro.hojas[0].columnas).toEqual(
      ['Código', 'Apellidos', 'Nombres', 'Opción 1', 'Opción 2', 'Opción 3', 'Centro asignado', 'Opción obtenida']);
  });
});

describe('reportes por Centro de Interés', () => {
  const porCentro = reportePorCentro(DATOS);
  const conOpciones = reporteCentrosConOpciones(DATOS);

  it('los pendientes no aparecen, y cada asignado aparece una sola vez', () => {
    for (const libro of [porCentro, conOpciones]) {
      const lista = codigos(libro);
      expect(lista).not.toContain('C6');
      expect(lista).not.toContain('C7');
      expect(lista.sort()).toEqual(['C1', 'C2', 'C3', 'C4', 'C5']);
    }
  });

  it('una hoja por centro activo (incluso vacío) y ninguna para el inactivo vacío', () => {
    expect(porCentro.hojas.map((h) => h.nombre)).toEqual([
      'Ajedrez', 'Arte-Música- taller de expresió', 'Carrusel de Fantasía', 'Robótica',
    ]);
    const ajedrez = hoja(porCentro, 'Ajedrez');
    expect(ajedrez.filas).toEqual([]);
    expect(ajedrez.notaVacia).toBe('Sin estudiantes asignados.');
  });

  it('el encabezado tiene centro, docente, grados y ocupados/cupo', () => {
    expect(hoja(porCentro, 'Robótica').encabezado)
      .toBe('Robótica · Docente líder: Docente Ficticio 1 · Grados: 6° y 7° · Ocupados/cupo: 2/35');
  });

  it('ordena por apellidos', () => {
    expect(hoja(porCentro, 'Robótica').filas.map((f) => f[1])).toEqual(['Álvarez Ficticio', 'Zapata Ficticio']);
  });

  it('el reporte simple solo tiene las 6 columnas pedidas', () => {
    expect(porCentro.hojas[0].columnas).toEqual(['Código', 'Apellidos', 'Nombres', 'Grado', 'Grupo', 'Jornada']);
    expect(hoja(porCentro, 'Robótica').filas[1]).toEqual(['C2', 'Zapata Ficticio', 'Luis', '6°', '6A', 'Tarde']);
  });

  it('el reporte con opciones agrega la 2.ª y la 3.ª opción', () => {
    const arte = hoja(conOpciones, 'Arte-Música- taller de expresió');
    expect(arte.columnas.slice(-2)).toEqual(['Opción 2', 'Opción 3']);
    const c4 = arte.filas.find((f) => f[0] === 'C4')!;
    expect(c4.slice(-2)).toEqual(['Ajedrez', 'Arte/Música: taller de expresión [avanzado]*']);
  });
});

describe('reportePendientes', () => {
  it('una sola hoja con los pendientes, sus opciones y el motivo, ordenada por apellidos', () => {
    const libro = reportePendientes(DATOS);
    expect(libro.hojas).toHaveLength(1);
    expect(libro.hojas[0].filas).toEqual([
      ['C6', 'Duarte Ficticio', 'Sol', '6°', '6B', 'Mañana', 'Robótica', 'Arte/Música: taller de expresión [avanzado]*', 'Ajedrez', 'Sin cupo en sus opciones'],
      ['C7', 'Escobar Ficticio', 'Rita', '7°', '7A', 'Mañana', 'Ajedrez', '—', '—', 'No estaba cargado cuando se generó la propuesta'],
    ]);
  });
});

describe('título, estado y nombre de archivo', () => {
  it('en borrador: el título dice BORRADOR y el archivo lleva _BORRADOR, con la fecha de Colombia', () => {
    const libro = reportePorGrupo(DATOS);
    expect(libro.nombreArchivo).toBe('reporte_por_grupo_2026-11-05_BORRADOR.xlsx');
    expect(libro.hojas[0].filaTitulo).toMatch(/^I\.E\. San Francisco de Asís · Estudiantes por grupo — BORRADOR · Generado el 05\/11\/2026.*22:30 · Estado: Borrador$/);
  });

  it('aprobada: sin BORRADOR', () => {
    const d = { ...DATOS, propuesta: propuesta('aprobada') };
    expect(reportePendientes(d).nombreArchivo).toBe('reporte_pendientes_2026-11-05.xlsx');
    expect(reporteCentrosConOpciones(d).nombreArchivo).toBe('reporte_centros_opciones_2_3_2026-11-05.xlsx');
    const titulo = reportePorCentro(d).hojas[0].filaTitulo;
    expect(titulo).not.toContain('BORRADOR');
    expect(titulo).toContain('Estudiantes por Centro de Interés');
    expect(titulo).toContain('Estado: Aprobada');
  });
});

describe('nombres de hoja', () => {
  it('quita caracteres prohibidos y recorta a 31', () => {
    expect(limpiarNombreHoja('a/b\\c?d*e[f]g:h')).toBe('a-b-c-d-e-f-g-h');
    expect(limpiarNombreHoja('x'.repeat(40))).toHaveLength(31);
    expect(limpiarNombreHoja("'Hoja'")).toBe('Hoja');
    expect(limpiarNombreHoja(' / ')).toBe('-');
  });

  it('evita repetidos sin distinguir mayúsculas, sin pasar de 31 caracteres', () => {
    const largo = 'Centro con un nombre larguísimo número';
    const nombres = nombresDeHoja(['Robótica', 'robótica', 'ROBÓTICA', largo, largo, 'History']);
    expect(nombres.slice(0, 3)).toEqual(['Robótica', 'robótica (2)', 'ROBÓTICA (3)']);
    expect(nombres[4]).toMatch(/ \(2\)$/);
    expect(nombres[5]).toBe('History (2)');
    for (const n of nombres) {
      expect(n.length).toBeLessThanOrEqual(31);
      expect(n).not.toMatch(/[\\/?*[\]:]/);
    }
    expect(new Set(nombres.map((n) => n.toLowerCase())).size).toBe(nombres.length);
  });

  it('todos los libros tienen nombres de hoja válidos y únicos', () => {
    for (const crear of [reportePorGrupo, reportePorCentro, reporteCentrosConOpciones, reportePendientes]) {
      const nombres = crear(DATOS).hojas.map((h) => h.nombre);
      expect(new Set(nombres.map((n) => n.toLowerCase())).size).toBe(nombres.length);
      for (const n of nombres) expect(n.length).toBeLessThanOrEqual(31);
    }
  });
});

describe('compararPorApellidos', () => {
  it('ordena en español: tildes y mayúsculas no cambian el orden', () => {
    const lista = [
      est('1', 'Ñúñez', 'A', '6', '6A'), est('2', 'nuñez', 'B', '6', '6A'),
      est('3', 'Muñoz', 'A', '6', '6A'), est('4', 'Ortiz', 'A', '6', '6A'), est('5', 'álvarez', 'A', '6', '6A'),
    ];
    expect([...lista].sort(compararPorApellidos).map((e) => e.apellidos))
      .toEqual(['álvarez', 'Muñoz', 'nuñez', 'Ñúñez', 'Ortiz']);
  });
});
