import { describe, expect, it } from 'vitest';
import { asignar, type ResultadoAsignacion } from './asignacion';
import {
  aJsonPropuesta, asignacionDesdeFila, esMotivoPendiente, historialDesdeFilas, nombreUsuario, propuestaDesdeFilas,
  type FilaAsignacion, type FilaCorrida, type FilaHistorial,
} from './propuesta';

const ids = new Map([['A', 1], ['B', 2], ['C', 3], ['D', 4], ['P', 5], ['Q', 6]]);
const codigos = new Map([...ids].map(([c, id]) => [id, c]));

/** Resultado armado a mano con los cuatro casos. */
const resultado: Pick<ResultadoAsignacion, 'asignaciones' | 'pendientes'> = {
  asignaciones: [
    { codigo: 'A', ofertaId: 10, ronda: 1, via: 'directa' },
    { codigo: 'B', ofertaId: 11, ronda: 2, via: 'sorteo' },
    { codigo: 'C', ofertaId: 12, ronda: 3, via: 'sorteo' },
    { codigo: 'P', ofertaId: 20, ronda: 'fijada', via: 'fijada' },
  ],
  pendientes: [
    { codigo: 'D', motivo: 'sin_cupo' },
    { codigo: 'Q', motivo: 'preescolar_sin_asignar' },
  ],
};

describe('aJsonPropuesta (resultado del algoritmo → jsonb de guardar_propuesta)', () => {
  const json = aJsonPropuesta(resultado, ids);
  const de = (id: number) => json.find((e) => e.student_id === id);

  it('algoritmo: origin algorithm y el rango es la ronda', () => {
    expect(de(1)).toEqual({ student_id: 1, offering_id: 10, preference_rank: 1, origin: 'algorithm', notes: null });
    expect(de(2)).toMatchObject({ offering_id: 11, preference_rank: 2, origin: 'algorithm' });
    expect(de(3)).toMatchObject({ offering_id: 12, preference_rank: 3, origin: 'algorithm' });
  });
  it('preescolar fijado: origin preschool y sin rango', () => {
    expect(de(5)).toEqual({ student_id: 5, offering_id: 20, preference_rank: null, origin: 'preschool', notes: null });
  });
  it('pendientes: sin centro, sin rango, sin origen y la CLAVE del motivo en notes', () => {
    expect(de(4)).toEqual({ student_id: 4, offering_id: null, preference_rank: null, origin: null, notes: 'sin_cupo' });
    expect(de(6)).toEqual({ student_id: 6, offering_id: null, preference_rank: null, origin: null, notes: 'preescolar_sin_asignar' });
  });
  it('un elemento por estudiante, sin repetidos', () => {
    expect(json).toHaveLength(6);
    expect(new Set(json.map((e) => e.student_id)).size).toBe(6);
  });
  it('error si un código no tiene id en el año activo', () => {
    expect(() => aJsonPropuesta({ asignaciones: [], pendientes: [{ codigo: 'X', motivo: 'sin_preferencias' }] }, ids))
      .toThrow(/X/);
  });
  it('error si un estudiante aparece dos veces', () => {
    expect(() => aJsonPropuesta({
      asignaciones: [{ codigo: 'A', ofertaId: 10, ronda: 1, via: 'directa' }],
      pendientes: [{ codigo: 'A', motivo: 'sin_cupo' }],
    }, ids)).toThrow(/dos veces/);
  });
  it('con un resultado real del algoritmo: todos los estudiantes, cada motivo y preescolar', () => {
    const r = asignar({
      estudiantes: [
        { codigo: 'A', grado: '4', grupo: '4A' }, { codigo: 'B', grado: '4', grupo: '4A' },
        { codigo: 'C', grado: '4', grupo: '4B' }, { codigo: 'D', grado: '4', grupo: '4B' },
        { codigo: 'P', grado: 'TRANSICION', grupo: 'TA' }, { codigo: 'Q', grado: 'TRANSICION', grupo: 'TB' },
      ],
      ofertas: [
        { id: 10, cupo: 1, grados: ['4'], activa: true },
        { id: 11, cupo: 1, grados: ['4'], activa: true },
        { id: 12, cupo: 5, grados: ['4'], activa: false },
        { id: 20, cupo: 30, grados: ['TRANSICION'], activa: true },
      ],
      preferencias: { A: [10, 11], B: [10, 11], C: [12] },
      fijadas: [{ codigo: 'P', ofertaId: 20 }],
      semilla: 7,
    });
    const json = aJsonPropuesta(r, ids);
    expect(json).toHaveLength(6);
    const porId = new Map(json.map((e) => [e.student_id, e]));
    expect(porId.get(5)).toMatchObject({ offering_id: 20, origin: 'preschool', preference_rank: null });
    expect(porId.get(3)).toMatchObject({ offering_id: null, notes: 'sin_opciones_validas' });
    expect(porId.get(4)).toMatchObject({ offering_id: null, notes: 'sin_preferencias' });
    expect(porId.get(6)).toMatchObject({ offering_id: null, notes: 'preescolar_sin_asignar' });
    // A y B piden 10 y 11 (cupo 1 cada uno): uno obtiene la 1.ª opción y el otro la 2.ª.
    expect([porId.get(1)!.preference_rank, porId.get(2)!.preference_rank].sort()).toEqual([1, 2]);
    for (const e of json) {
      if (e.offering_id === null) expect(e.origin).toBeNull();
      else expect(e.notes).toBeNull();
    }
  });
});

const corrida: FilaCorrida = {
  id: 3, seed: 12345, proportional_by_group: true, status: 'draft',
  created_by: 'yo', created_at: '2026-11-20T15:00:00+00:00',
  approved_by: null, approved_at: null, reopened_by: null, reopened_at: null, reopen_reason: null,
};

describe('de la base de datos a la app', () => {
  it('cada origen se traduce y la ronda solo aplica al algoritmo', () => {
    const fila = (f: Partial<FilaAsignacion>): FilaAsignacion =>
      ({ student_id: 1, offering_id: 10, preference_rank: null, origin: null, notes: null, ...f });
    expect(asignacionDesdeFila(fila({ origin: 'algorithm', preference_rank: 2 }), codigos))
      .toEqual({ codigo: 'A', ofertaId: 10, origen: 'algoritmo', ronda: 2, motivoPendiente: null });
    expect(asignacionDesdeFila(fila({ origin: 'preschool' }), codigos)).toMatchObject({ origen: 'preescolar', ronda: null });
    expect(asignacionDesdeFila(fila({ origin: 'manual', preference_rank: 3 }), codigos)).toMatchObject({ origen: 'manual', ronda: null });
    expect(asignacionDesdeFila(fila({ offering_id: null, notes: 'sin_cupo' }), codigos))
      .toEqual({ codigo: 'A', ofertaId: null, origen: null, ronda: null, motivoPendiente: 'sin_cupo' });
    expect(asignacionDesdeFila(fila({ offering_id: null, notes: 'otra cosa' }), codigos)).toMatchObject({ motivoPendiente: null });
    expect(asignacionDesdeFila(fila({ student_id: 99 }), codigos)).toBeNull();
  });

  it('ida y vuelta: lo que se guarda se lee igual', () => {
    const filas = aJsonPropuesta(resultado, ids).map((e): FilaAsignacion => ({ ...e }));
    const p = propuestaDesdeFilas(corrida, filas, codigos, 'yo');
    expect(p.asignaciones.map((a) => a.codigo)).toEqual(['A', 'B', 'C', 'D', 'P', 'Q']);
    expect(p.asignaciones.find((a) => a.codigo === 'B')).toMatchObject({ ofertaId: 11, origen: 'algoritmo', ronda: 2 });
    expect(p.asignaciones.find((a) => a.codigo === 'P')).toMatchObject({ ofertaId: 20, origen: 'preescolar' });
    expect(p.asignaciones.find((a) => a.codigo === 'D')).toMatchObject({ ofertaId: null, motivoPendiente: 'sin_cupo' });
    expect(p).toMatchObject({ estado: 'borrador', semilla: 12345, proporcionalPorGrupo: true, generadaPor: 'Tú', aprobadaEn: null });
  });

  it('propuesta aprobada por otra cuenta', () => {
    const p = propuestaDesdeFilas({ ...corrida, status: 'approved', approved_by: 'otra', approved_at: '2026-11-20T16:00:00+00:00' }, [], codigos, 'yo');
    expect(p).toMatchObject({ estado: 'aprobada', aprobadaPor: 'Coordinación', aprobadaEn: '2026-11-20T16:00:00+00:00' });
  });

  it('nombreUsuario y esMotivoPendiente', () => {
    expect(nombreUsuario('yo', 'yo')).toBe('Tú');
    expect(nombreUsuario('otra', 'yo')).toBe('Coordinación');
    expect(nombreUsuario(null, null)).toBe('Coordinación');
    expect(esMotivoPendiente('sin_preferencias')).toBe(true);
    expect(esMotivoPendiente('Sin cupo')).toBe(false);
  });
});

describe('historialDesdeFilas', () => {
  const corridas: FilaCorrida[] = [
    { ...corrida, id: 1, created_at: '2026-11-20T10:00:00+00:00', approved_by: 'otra', approved_at: '2026-11-20T11:00:00+00:00',
      status: 'draft', reopened_by: 'yo', reopened_at: '2026-11-20T12:00:00+00:00', reopen_reason: 'Faltaba un salón' },
    { ...corrida, id: 2, created_at: '2026-11-20T13:00:00+00:00', proportional_by_group: false },
  ];
  const cambios: FilaHistorial[] = [{
    id: 7, student_id: 2, previous_offering_id: null, new_offering_id: 11, change_reason: 'Cambio por salud',
    changed_at: '2026-11-20T14:00:00+00:00', changed_by: 'yo',
  }];
  const h = historialDesdeFilas(corridas, cambios, codigos, 'yo');

  it('une ajustes, generaciones, aprobaciones y reaperturas, del más reciente al más antiguo', () => {
    expect(h.map((c) => c.tipo)).toEqual(['ajuste', 'generacion', 'reapertura', 'aprobacion', 'generacion']);
  });
  it('quién: "Tú" o "Coordinación"', () => {
    expect(h.map((c) => c.usuario)).toEqual(['Tú', 'Tú', 'Tú', 'Coordinación', 'Tú']);
  });
  it('detalles y motivos', () => {
    expect(h[0]).toMatchObject({ codigo: 'B', ofertaAnteriorId: null, ofertaNuevaId: 11, motivo: 'Cambio por salud' });
    expect(h[1].detalle).toBe('Corrida n.º 2 · Semilla 12345 · reparto proporcional: no');
    expect(h[2]).toMatchObject({ motivo: 'Faltaba un salón', detalle: 'Corrida n.º 1' });
  });
  it('ids sin repetir (los de las corridas son negativos)', () => {
    expect(new Set(h.map((c) => c.id)).size).toBe(h.length);
  });
});
