import { describe, expect, it } from 'vitest';
import {
  MENSAJE_CIERRE_ANTES, MENSAJE_GENERAL, MENSAJE_SIN_CIERRE_FUTURO, MENSAJE_SIN_PERMISO,
  abrirAhora, bogotaAIso, cerrarAhora, estadoInscripcion, formatearFecha, isoABogota,
  mensajeErrorBD, textoEstado, validarFechas,
} from './inscripcion';

// Apertura: 25 nov 2026, 8:00 a. m. de Colombia (13:00 UTC). Cierre: 30 nov 2026, 6:00 p. m. (23:00 UTC).
const ABRE = '2026-11-25T13:00:00.000Z';
const CIERRA = '2026-11-30T23:00:00.000Z';
const FECHAS = { abre: ABRE, cierra: CIERRA };
const en = (iso: string) => new Date(iso);

describe('estadoInscripcion', () => {
  it('antes de abrir: por-abrir', () => {
    expect(estadoInscripcion(FECHAS, en('2026-11-20T12:00:00Z'))).toBe('por-abrir');
  });
  it('entre apertura y cierre: abierta', () => {
    expect(estadoInscripcion(FECHAS, en('2026-11-27T15:00:00Z'))).toBe('abierta');
  });
  it('después del cierre: cerrada', () => {
    expect(estadoInscripcion(FECHAS, en('2026-12-01T00:00:00Z'))).toBe('cerrada');
  });
  it('sin fechas: cerrada', () => {
    expect(estadoInscripcion({ abre: null, cierra: null }, en('2026-11-27T15:00:00Z'))).toBe('cerrada');
  });
  it('solo con apertura o solo con cierre: cerrada (como en la base de datos)', () => {
    expect(estadoInscripcion({ abre: ABRE, cierra: null }, en('2026-11-27T15:00:00Z'))).toBe('cerrada');
    expect(estadoInscripcion({ abre: null, cierra: CIERRA }, en('2026-11-27T15:00:00Z'))).toBe('cerrada');
  });
  it('en el instante exacto de apertura ya está abierta', () => {
    expect(estadoInscripcion(FECHAS, en(ABRE))).toBe('abierta');
    expect(estadoInscripcion(FECHAS, new Date(Date.parse(ABRE) - 1))).toBe('por-abrir');
  });
  it('en el instante exacto de cierre ya está cerrada', () => {
    expect(estadoInscripcion(FECHAS, new Date(Date.parse(CIERRA) - 1))).toBe('abierta');
    expect(estadoInscripcion(FECHAS, en(CIERRA))).toBe('cerrada');
  });
  it('acepta el formato de Supabase (+00:00)', () => {
    const f = { abre: '2026-11-25T13:00:00+00:00', cierra: '2026-11-30T23:00:00+00:00' };
    expect(estadoInscripcion(f, en('2026-11-27T15:00:00Z'))).toBe('abierta');
  });
});

describe('textoEstado y formatearFecha (hora de Colombia)', () => {
  it('abierta: muestra la fecha y hora de cierre', () => {
    expect(textoEstado(FECHAS, en('2026-11-27T15:00:00Z')))
      .toBe('Inscripción abierta hasta el 30 de noviembre de 2026, 6:00 p. m.');
  });
  it('por abrir: muestra la fecha de apertura', () => {
    expect(textoEstado(FECHAS, en('2026-11-20T12:00:00Z')))
      .toBe('La inscripción abre el 25 de noviembre de 2026, 8:00 a. m.');
  });
  it('cerrada y sin fechas', () => {
    expect(textoEstado(FECHAS, en('2026-12-01T00:00:00Z'))).toBe('La inscripción está cerrada');
    expect(textoEstado({ abre: null, cierra: null })).toBe('La inscripción está cerrada');
  });
  it('usa la hora de Colombia aunque en UTC ya sea otro día', () => {
    // 1 dic 03:30 UTC = 30 nov 10:30 p. m. en Colombia
    expect(formatearFecha('2026-12-01T03:30:00Z')).toBe('30 de noviembre de 2026, 10:30 p. m.');
    expect(formatearFecha('2026-11-25T05:00:00Z')).toBe('25 de noviembre de 2026, 12:00 a. m.');
    expect(formatearFecha('2026-11-25T17:05:00Z')).toBe('25 de noviembre de 2026, 12:05 p. m.');
  });
});

describe('conversión con los campos de fecha y hora', () => {
  it('el valor del campo es hora de Colombia', () => {
    expect(bogotaAIso('2026-11-25T08:00')).toBe(ABRE);
    expect(bogotaAIso('2026-11-30T21:00')).toBe('2026-12-01T02:00:00.000Z');
  });
  it('ida y vuelta', () => {
    expect(isoABogota(ABRE)).toBe('2026-11-25T08:00');
    expect(isoABogota(bogotaAIso('2027-02-28T23:59'))).toBe('2027-02-28T23:59');
    expect(isoABogota(null)).toBe('');
  });
  it.each(['', 'mañana', '2026-11-25', '2026-02-31T08:00', '2026-11-25T25:00'])('rechaza %j', (v) => {
    expect(bogotaAIso(v)).toBeNull();
  });
});

describe('validarFechas', () => {
  it('acepta cierre posterior a apertura', () => {
    expect(validarFechas(FECHAS)).toBeNull();
  });
  it('exige las dos fechas', () => {
    expect(validarFechas({ abre: null, cierra: CIERRA })).toMatch(/apertura/);
    expect(validarFechas({ abre: ABRE, cierra: null })).toMatch(/cierre/);
  });
  it('rechaza cierre igual o anterior a la apertura', () => {
    expect(validarFechas({ abre: ABRE, cierra: ABRE })).toBe(MENSAJE_CIERRE_ANTES);
    expect(validarFechas({ abre: CIERRA, cierra: ABRE })).toBe(MENSAJE_CIERRE_ANTES);
  });
});

describe('Abrir ahora y Cerrar ahora', () => {
  const ahora = en('2026-11-27T15:00:00.000Z');
  it('Abrir ahora pone la apertura en este momento y conserva el cierre', () => {
    expect(abrirAhora({ abre: null, cierra: CIERRA }, ahora)).toEqual({ abre: ahora.toISOString(), cierra: CIERRA });
  });
  it('Abrir ahora exige un cierre futuro', () => {
    expect(() => abrirAhora({ abre: ABRE, cierra: null }, ahora)).toThrow(MENSAJE_SIN_CIERRE_FUTURO);
    expect(() => abrirAhora({ abre: ABRE, cierra: '2026-11-26T00:00:00Z' }, ahora)).toThrow(MENSAJE_SIN_CIERRE_FUTURO);
  });
  it('Cerrar ahora conserva una apertura pasada', () => {
    const r = cerrarAhora(FECHAS, ahora);
    expect(r).toEqual({ abre: ABRE, cierra: ahora.toISOString() });
    expect(estadoInscripcion(r, ahora)).toBe('cerrada');
    expect(validarFechas(r)).toBeNull();
  });
  it('Cerrar ahora vacía una apertura futura (para no romper la regla de fechas)', () => {
    expect(cerrarAhora({ abre: '2026-12-01T13:00:00Z', cierra: '2026-12-05T13:00:00Z' }, ahora))
      .toEqual({ abre: null, cierra: ahora.toISOString() });
  });
});

describe('mensajeErrorBD', () => {
  it('P0001: el mensaje de la base de datos tal cual', () => {
    expect(mensajeErrorBD({ code: 'P0001', message: 'La inscripción no está abierta.' })).toBe('La inscripción no está abierta.');
    expect(mensajeErrorBD({ code: 'P0001', message: 'Debes elegir 3 Centros de Interés.' })).toBe('Debes elegir 3 Centros de Interés.');
  });
  it('permisos, fechas y otros errores', () => {
    expect(mensajeErrorBD({ code: '42501', message: 'new row violates row-level security policy' })).toBe(MENSAJE_SIN_PERMISO);
    expect(mensajeErrorBD({ code: '23514', message: 'violates check constraint' })).toBe(MENSAJE_CIERRE_ANTES);
    expect(mensajeErrorBD({ code: '', message: 'TypeError: Failed to fetch' })).toBe(MENSAJE_GENERAL);
  });
});
