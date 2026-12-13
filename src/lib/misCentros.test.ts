import { describe, expect, it } from 'vitest';
import {
  AVISO_ESTADO, COLUMNAS_GRADO, COLUMNAS_LISTADO, agruparPorCentro, agruparPorSalon, libroDocente, libroGrado, nombreSalon,
  type CentroDocente, type EstudianteDeGrado,
} from './misCentros';

// Datos ficticios.
const centros: CentroDocente[] = [
  { id: 20, nombre: 'Pintura', lineaFormacion: 'Expresión', eje: 'Arte', grados: ['4', '5'], activa: true },
  { id: 10, nombre: 'Ajedrez', lineaFormacion: 'Científicos', eje: 'Juegos', grados: ['6'], activa: false },
];
const estudiantes = [
  { ofertaId: 20, apellidos: 'Zapata', nombres: 'Ana', grado: '4' as const, grupo: 'A', jornada: 'MAÑANA' as const },
  { ofertaId: 20, apellidos: 'Álvarez', nombres: 'Beto', grado: '5' as const, grupo: 'A', jornada: 'MAÑANA' as const },
  { ofertaId: 20, apellidos: 'Pérez', nombres: 'Caro', grado: '4' as const, grupo: 'A', jornada: 'MAÑANA' as const },
  { ofertaId: 20, apellidos: 'Gómez', nombres: 'Dani', grado: '4' as const, grupo: 'A', jornada: 'TARDE' as const },
  { ofertaId: 99, apellidos: 'Otro', nombres: 'Centro', grado: '4' as const, grupo: 'A', jornada: 'MAÑANA' as const },
];

describe('agruparPorCentro', () => {
  const grupos = agruparPorCentro(centros, estudiantes);
  it('ordena los centros por nombre y deja vacío al que no tiene estudiantes', () => {
    expect(grupos.map((c) => c.nombre)).toEqual(['Ajedrez', 'Pintura']);
    expect(grupos[0].estudiantes).toEqual([]);
  });
  it('ordena por salón (grado, grupo, jornada) y luego por apellidos, sin importar tildes', () => {
    expect(grupos[1].estudiantes.map((e) => e.apellidos)).toEqual(['Pérez', 'Zapata', 'Gómez', 'Álvarez']);
  });
  it('ignora estudiantes de ofertas que no son del docente', () => {
    expect(grupos.flatMap((c) => c.estudiantes).some((e) => e.apellidos === 'Otro')).toBe(false);
  });
});

describe('libroDocente', () => {
  const fecha = new Date('2027-02-01T15:30:00Z');
  const grupos = agruparPorCentro(centros, estudiantes);
  it('una hoja por centro, con la lista numerada y sin código del estudiante', () => {
    const libro = libroDocente(grupos, fecha);
    expect(libro.hojas.map((h) => h.nombre)).toEqual(['Ajedrez', 'Pintura']);
    const pintura = libro.hojas[1];
    expect(pintura.columnas).toEqual(COLUMNAS_LISTADO);
    expect(pintura.filas[0]).toEqual(['1', 'Pérez', 'Caro', '4°', 'A', 'Mañana']);
    expect(pintura.filas).toHaveLength(4);
    expect(pintura.encabezado).toMatch(/Pintura · Expresión · Arte · Grados: .* · 4 estudiantes/);
    expect(libro.hojas[0].notaVacia).toMatch(/No hay estudiantes/);
    expect(libro.nombreArchivo).toMatch(/^Estudiantes_mis_centros_.*\.xlsx$/);
  });
  it('con un solo centro, el archivo lleva su nombre', () => {
    expect(libroDocente([grupos[1]], fecha).nombreArchivo).toMatch(/^Estudiantes_Pintura_.*\.xlsx$/);
  });
});

describe('avisos según la propuesta', () => {
  it('solo con la propuesta aprobada no hay aviso', () => {
    expect(AVISO_ESTADO.aprobada).toBeNull();
    expect(AVISO_ESTADO.borrador).toMatch(/no está aprobada/);
    expect(AVISO_ESTADO.sin_propuesta).toMatch(/todavía no se ha hecho/);
  });
});

// Pestaña «Estudiantes por grado». Datos ficticios.
const deGrado: EstudianteDeGrado[] = [
  { apellidos: 'Zapata', nombres: 'Ana', grado: '7', grupo: 'B', jornada: 'MAÑANA', centro: 'Danzas' },
  { apellidos: 'Álvarez', nombres: 'Beto', grado: '7', grupo: 'A', jornada: 'TARDE', centro: null },
  { apellidos: 'Pérez', nombres: 'Caro', grado: '7', grupo: 'A', jornada: 'MAÑANA', centro: 'Robótica' },
  { apellidos: 'Gómez', nombres: 'Dani', grado: '7', grupo: 'A', jornada: 'MAÑANA', centro: null },
];

describe('agruparPorSalon', () => {
  it('agrupa por grupo y jornada, en orden, y ordena por apellidos sin importar tildes', () => {
    const salones = agruparPorSalon(deGrado);
    expect(salones.map(nombreSalon)).toEqual(['7° A · Mañana', '7° A · Tarde', '7° B · Mañana']);
    expect(salones[0].estudiantes.map((e) => e.apellidos)).toEqual(['Gómez', 'Pérez']);
  });
});

describe('libroGrado', () => {
  const fecha = new Date('2027-02-10T15:00:00Z');
  const libro = libroGrado('7', deGrado, fecha);
  it('una hoja por salón, con el centro asignado o «Pendiente», sin código', () => {
    expect(libro.hojas).toHaveLength(3);
    expect(libro.hojas[0].columnas).toEqual(COLUMNAS_GRADO);
    expect(libro.hojas[0].filas).toEqual([
      ['1', 'Gómez', 'Dani', 'A', 'Mañana', 'Pendiente'],
      ['2', 'Pérez', 'Caro', 'A', 'Mañana', 'Robótica'],
    ]);
    expect(libro.hojas[0].encabezado).toBe('Salón 7° A · Mañana · 2 estudiantes · 1 pendiente');
    expect(libro.hojas[2].encabezado).toBe('Salón 7° B · Mañana · 1 estudiante');
  });
  it('título y nombre de archivo del grado', () => {
    expect(libro.titulo).toBe('Estudiantes de 7° y su Centro de Interés');
    expect(libro.nombreArchivo).toMatch(/^Estudiantes_7_centros_.*\.xlsx$/);
  });
  it('sin estudiantes: una hoja con nota', () => {
    const vacio = libroGrado('PREJARDIN', [], fecha);
    expect(vacio.hojas).toHaveLength(1);
    expect(vacio.hojas[0].notaVacia).toBe('No hay estudiantes cargados en este grado.');
  });
});
