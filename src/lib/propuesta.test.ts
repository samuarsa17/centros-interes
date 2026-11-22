import { describe, expect, it } from 'vitest';
import { asignar, type ResultadoAsignacion } from './asignacion';
import {
  aJsonPropuesta, asignacionDesdeFila, esMotivoPendiente, eventosDesdeFilas, historialDesdeFilas, nombreUsuario, propuestaDesdeFilas,
  type FilaAsignacion, type FilaCorrida, type FilaEvento, type FilaHistorial,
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

const YO = { id: 'yo', correo: 'yo@colegio.invalid' };
const YO_TEXTO = 'yo@colegio.invalid (tú)';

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
    const p = propuestaDesdeFilas(corrida, filas, codigos, YO);
    expect(p.asignaciones.map((a) => a.codigo)).toEqual(['A', 'B', 'C', 'D', 'P', 'Q']);
    expect(p.asignaciones.find((a) => a.codigo === 'B')).toMatchObject({ ofertaId: 11, origen: 'algoritmo', ronda: 2 });
    expect(p.asignaciones.find((a) => a.codigo === 'P')).toMatchObject({ ofertaId: 20, origen: 'preescolar' });
    expect(p.asignaciones.find((a) => a.codigo === 'D')).toMatchObject({ ofertaId: null, motivoPendiente: 'sin_cupo' });
    expect(p).toMatchObject({ estado: 'borrador', semilla: 12345, proporcionalPorGrupo: true, generadaPor: YO_TEXTO, aprobadaEn: null });
  });

  it('propuesta aprobada por otra cuenta', () => {
    const p = propuestaDesdeFilas({ ...corrida, status: 'approved', approved_by: 'otra', approved_at: '2026-11-20T16:00:00+00:00' }, [], codigos, YO);
    expect(p).toMatchObject({ estado: 'aprobada', aprobadaPor: 'Coordinación', aprobadaEn: '2026-11-20T16:00:00+00:00' });
  });

  it('nombreUsuario y esMotivoPendiente', () => {
    expect(nombreUsuario('yo', YO)).toBe(YO_TEXTO);
    expect(nombreUsuario('yo', { id: 'yo', correo: '' })).toBe('Tú');
    expect(nombreUsuario('otra', YO)).toBe('Coordinación');
    expect(nombreUsuario(null, null)).toBe('Coordinación');
    expect(esMotivoPendiente('sin_preferencias')).toBe(true);
    expect(esMotivoPendiente('Sin cupo')).toBe(false);
  });
});

describe('nombreUsuario con la lista de cuentas de coordinación', () => {
  const yo = { ...YO, correos: new Map([['otra', 'otra@colegio.invalid']]) };
  it('otra cuenta de la lista: su correo, sin "(tú)"', () => {
    expect(nombreUsuario('otra', yo)).toBe('otra@colegio.invalid');
  });
  it('cuenta que no está en la lista o sin autor: "Coordinación"', () => {
    expect(nombreUsuario('borrada', yo)).toBe('Coordinación');
    expect(nombreUsuario(null, yo)).toBe('Coordinación');
  });
});

describe('historialDesdeFilas (solo ajustes manuales)', () => {
  const cambios: FilaHistorial[] = [
    { id: 7, student_id: 2, previous_offering_id: null, new_offering_id: 11, change_reason: 'Cambio por salud',
      changed_at: '2026-11-20T14:00:00+00:00', changed_by: 'yo' },
    { id: 8, student_id: 1, previous_offering_id: 10, new_offering_id: 12, change_reason: 'Pidió cambio',
      changed_at: '2026-11-20T15:00:00+00:00', changed_by: 'otra' },
  ];
  const h = historialDesdeFilas(cambios, codigos, YO);

  it('todo es ajuste, del más reciente al más antiguo', () => {
    expect(h.map((c) => [c.tipo, c.id])).toEqual([['ajuste', 8], ['ajuste', 7]]);
  });
  it('estudiante, cambio, motivo y quién', () => {
    expect(h[1]).toMatchObject({ codigo: 'B', ofertaAnteriorId: null, ofertaNuevaId: 11, motivo: 'Cambio por salud', usuario: YO_TEXTO });
    expect(h[0]).toMatchObject({ codigo: 'A', usuario: 'Coordinación' });
  });
});

describe('eventosDesdeFilas (historial de la propuesta)', () => {
  const corridas = [{ id: 1, seed: 999, proportional_by_group: true }, { id: 2, seed: 12345, proportional_by_group: false }];
  const filas: FilaEvento[] = [
    { id: 1, run_id: 1, event: 'generada', reason: null, created_by: 'yo', created_at: '2026-11-20T10:00:00+00:00' },
    { id: 2, run_id: 1, event: 'aprobada', reason: null, created_by: 'otra', created_at: '2026-11-20T11:00:00+00:00' },
    { id: 3, run_id: 1, event: 'reabierta', reason: 'Faltaba un salón', created_by: 'yo', created_at: '2026-11-20T12:00:00+00:00' },
    { id: 4, run_id: 1, event: 'aprobada', reason: null, created_by: 'yo', created_at: '2026-11-20T12:30:00+00:00' },
    { id: 5, run_id: 2, event: 'generada', reason: null, created_by: 'yo', created_at: '2026-11-20T13:00:00+00:00' },
    { id: 6, run_id: null, event: 'generada', reason: null, created_by: null, created_at: '2026-11-19T09:00:00+00:00' },
    { id: 7, run_id: 2, event: 'borrada', reason: null, created_by: 'yo', created_at: '2026-11-20T14:00:00+00:00' },
  ];
  const e = eventosDesdeFilas(filas, corridas, YO);

  it('conserva TODAS las aprobaciones y reaperturas, del más reciente al más antiguo', () => {
    expect(e.map((x) => [x.id, x.evento])).toEqual([
      [5, 'generada'], [4, 'aprobada'], [3, 'reabierta'], [2, 'aprobada'], [1, 'generada'], [6, 'generada'],
    ]);
  });
  it('descarta eventos desconocidos', () => {
    expect(e.some((x) => x.id === 7)).toBe(false);
  });
  it('generada: semilla y reparto de su corrida; sin corrida, detalle vacío', () => {
    expect(e.find((x) => x.id === 5)!.detalle).toBe('Semilla 12345 · reparto proporcional: no');
    expect(e.find((x) => x.id === 1)!.detalle).toBe('Semilla 999 · reparto proporcional: sí');
    expect(e.find((x) => x.id === 6)).toMatchObject({ corrida: null, detalle: null, usuario: 'Coordinación' });
    expect(e.find((x) => x.id === 2)!.detalle).toBeNull(); // solo las generaciones llevan detalle
  });
  it('motivo de la reapertura y quién', () => {
    expect(e.find((x) => x.id === 3)).toMatchObject({ motivo: 'Faltaba un salón', usuario: YO_TEXTO });
    expect(e.find((x) => x.id === 2)).toMatchObject({ motivo: null, usuario: 'Coordinación' });
  });
});
