import { describe, expect, it } from 'vitest';
import { centrosDesdePropuesta, errorCentroSalon, salonesPreescolar } from './preescolar';
import type { AsignacionPropuesta, Estudiante, Oferta } from '../types';

const est = (codigo: string, grado: Estudiante['grado'], grupo: string, jornada: Estudiante['jornada'] = 'MAÑANA'): Estudiante =>
  ({ codigo, apellidos: 'X', nombres: 'Y', grado, grupo, jornada });

const estudiantes = [
  est('T1', 'TRANSICION', 'TA'), est('T2', 'TRANSICION', 'TA'), est('T3', 'TRANSICION', 'TA', 'TARDE'),
  est('J1', 'JARDIN', 'JA'), est('C1', '4', '4A'),
];
const oferta: Oferta[] = [
  { id: 20, nombre: 'Juegos', lineaFormacion: '', eje: '', docente: 'D', grados: ['TRANSICION', 'JARDIN'], cupo: 3, estado: 'activo' },
  { id: 21, nombre: 'Cocina', lineaFormacion: '', eje: '', docente: null, grados: ['TRANSICION'], cupo: 30, estado: 'por_definir' },
  { id: 22, nombre: 'Robótica', lineaFormacion: '', eje: '', docente: 'R', grados: ['4'], cupo: 30, estado: 'activo' },
];

describe('preescolar por salón', () => {
  it('agrupa solo preescolar por grado + grupo + jornada', () => {
    const s = salonesPreescolar(estudiantes, new Map([['TRANSICION|TA|MAÑANA', 20]]));
    expect(s.map((x) => [x.grado, x.grupo, x.jornada, x.estudiantes, x.ofertaId])).toEqual([
      ['JARDIN', 'JA', 'MAÑANA', 1, null],
      ['TRANSICION', 'TA', 'MAÑANA', 2, 20],
      ['TRANSICION', 'TA', 'TARDE', 1, null],
    ]);
  });

  it('valida centro activo, grado autorizado y cupo', () => {
    const salones = salonesPreescolar(estudiantes, new Map([['TRANSICION|TA|MAÑANA', 20]]));
    const tarde = { grado: 'TRANSICION', grupo: 'TA', jornada: 'TARDE' } as const;
    const jardin = { grado: 'JARDIN', grupo: 'JA', jornada: 'MAÑANA' } as const;
    expect(errorCentroSalon(tarde, 20, salones, oferta)).toBeNull(); // 2 + 1 = 3 = cupo
    expect(errorCentroSalon(tarde, 21, salones, oferta)).toMatch(/no está activo/);
    expect(errorCentroSalon(tarde, 22, salones, oferta)).toMatch(/no está autorizado/);
    const llenos = salonesPreescolar(estudiantes, new Map([['TRANSICION|TA|MAÑANA', 20], ['TRANSICION|TA|TARDE', 20]]));
    expect(errorCentroSalon(jardin, 20, llenos, oferta)).toMatch(/No hay cupo suficiente en «Juegos»: tiene 0 cupos libres/);
    expect(errorCentroSalon({ grado: 'PREJARDIN', grupo: 'PX', jornada: 'MAÑANA' }, 20, salones, oferta)).toMatch(/no tiene estudiantes/);
  });

  it('precarga el centro de cada salón desde la propuesta guardada (solo origen preescolar)', () => {
    const a = (codigo: string, ofertaId: number | null, origen: AsignacionPropuesta['origen']): AsignacionPropuesta =>
      ({ codigo, ofertaId, origen, ronda: null, motivoPendiente: null });
    const mapa = centrosDesdePropuesta(estudiantes, {
      asignaciones: [a('T1', 20, 'preescolar'), a('T2', 20, 'manual'), a('T3', null, null), a('J1', 20, 'preescolar'), a('C1', 22, 'algoritmo')],
    });
    expect([...mapa]).toEqual([['TRANSICION|TA|MAÑANA', 20], ['JARDIN|JA|MAÑANA', 20]]);
    expect(centrosDesdePropuesta(estudiantes, null).size).toBe(0);
  });
});
