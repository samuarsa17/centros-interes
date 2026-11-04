// Pruebas de las reglas de ajuste manual. Todos los datos son FICTICIOS.
import { describe, expect, it } from 'vitest';
import {
  centrosParaAjuste, ocupacionActual, resumenPropuesta, validarAjuste,
  type DatosAjuste, type OfertaAjuste,
} from './ajustes';
import type { AsignacionPropuesta } from '../types';

const OFERTAS: OfertaAjuste[] = [
  { id: 1, nombre: 'Robótica', cupo: 2, grados: ['6', '7'], estado: 'activo' },
  { id: 2, nombre: 'Danza', cupo: 35, grados: ['6', '7'], estado: 'activo' },
  { id: 3, nombre: 'Teatro', cupo: 35, grados: ['6'], estado: 'inactivo' },
  { id: 4, nombre: 'Ajedrez', cupo: 35, grados: ['10', '11'], estado: 'activo' },
];

// Robótica (cupo 2) está llena con A y B. C está en Danza. D está pendiente.
const ASIGNACIONES = [
  { codigo: 'A', ofertaId: 1 },
  { codigo: 'B', ofertaId: 1 },
  { codigo: 'C', ofertaId: 2 },
  { codigo: 'D', ofertaId: null },
];

const MOTIVO = 'Solicitud de la familia';

function datos(cambios: Partial<DatosAjuste>): DatosAjuste {
  return {
    estadoPropuesta: 'borrador',
    estudiante: { codigo: 'C', grado: '7' },
    ofertaNuevaId: 2,
    motivo: MOTIVO,
    ofertas: OFERTAS,
    asignaciones: ASIGNACIONES,
    ...cambios,
  };
}

describe('validarAjuste', () => {
  it('rechaza ajustar a un centro lleno, con un mensaje claro', () => {
    const r = validarAjuste(datos({ ofertaNuevaId: 1 }));
    expect(r).toEqual({
      ok: false,
      error: '«Robótica» está lleno (2/2). Elige otro centro o libera un cupo primero.',
    });
  });

  it('rechaza un centro lleno también al asignar a un pendiente', () => {
    const r = validarAjuste(datos({ estudiante: { codigo: 'D', grado: '6' }, ofertaNuevaId: 1 }));
    expect(r.ok).toBe(false);
  });

  it('rechaza un centro inactivo o inexistente', () => {
    expect(validarAjuste(datos({ estudiante: { codigo: 'D', grado: '6' }, ofertaNuevaId: 3 })))
      .toEqual({ ok: false, error: 'Ese Centro de Interés no existe o no está activo.' });
    expect(validarAjuste(datos({ ofertaNuevaId: 99 })).ok).toBe(false);
  });

  it('rechaza un centro no autorizado para el grado', () => {
    expect(validarAjuste(datos({ ofertaNuevaId: 4 })))
      .toEqual({ ok: false, error: '«Ajedrez» no está autorizado para 7°.' });
  });

  it('rechaza asignar al mismo centro en el que ya está', () => {
    expect(validarAjuste(datos({ ofertaNuevaId: 2 })))
      .toEqual({ ok: false, error: 'El estudiante ya está asignado a ese Centro de Interés.' });
  });

  it('exige un motivo de al menos 5 caracteres', () => {
    for (const motivo of ['', '   ', ' abc ']) {
      const r = validarAjuste(datos({ estudiante: { codigo: 'D', grado: '6' }, motivo }));
      expect(r).toEqual({ ok: false, error: 'Escribe el motivo del cambio (al menos 5 caracteres).' });
    }
  });

  it('rechaza cualquier ajuste si la propuesta está aprobada', () => {
    const r = validarAjuste(datos({ estadoPropuesta: 'aprobada', estudiante: { codigo: 'D', grado: '6' } }));
    expect(r).toEqual({ ok: false, error: 'La propuesta está aprobada. Para hacer cambios, primero reábrela.' });
  });

  it('acepta asignar a un pendiente en un centro con cupo', () => {
    expect(validarAjuste(datos({ estudiante: { codigo: 'D', grado: '6' }, ofertaNuevaId: 2 }))).toEqual({ ok: true });
  });

  it('mover a un estudiante libera el cupo de su centro anterior', () => {
    // A pasa de Robótica a Danza: está permitido.
    expect(validarAjuste(datos({ estudiante: { codigo: 'A', grado: '6' }, ofertaNuevaId: 2 }))).toEqual({ ok: true });
    // Después del cambio, Robótica tiene un cupo libre y D ya puede entrar.
    const despues = ASIGNACIONES.map((a) => (a.codigo === 'A' ? { ...a, ofertaId: 2 } : a));
    expect(ocupacionActual(despues).get(1)).toBe(1);
    expect(validarAjuste(datos({
      estudiante: { codigo: 'D', grado: '6' }, ofertaNuevaId: 1, asignaciones: despues,
    }))).toEqual({ ok: true });
  });
});

describe('centrosParaAjuste', () => {
  it('ofrece solo centros activos y autorizados para el grado, marcando los llenos', () => {
    expect(centrosParaAjuste('6', OFERTAS, ASIGNACIONES)).toEqual([
      { id: 2, nombre: 'Danza', cupo: 35, ocupados: 1, lleno: false },
      { id: 1, nombre: 'Robótica', cupo: 2, ocupados: 2, lleno: true },
    ]);
  });
});

describe('resumenPropuesta', () => {
  it('cuenta por opción, preescolar, ajustes manuales y pendientes', () => {
    const base = { motivoPendiente: null };
    const asignaciones: AsignacionPropuesta[] = [
      { ...base, codigo: '1', ofertaId: 1, origen: 'algoritmo', ronda: 1 },
      { ...base, codigo: '2', ofertaId: 1, origen: 'algoritmo', ronda: 1 },
      { ...base, codigo: '3', ofertaId: 2, origen: 'algoritmo', ronda: 2 },
      { ...base, codigo: '4', ofertaId: 2, origen: 'algoritmo', ronda: 3 },
      { ...base, codigo: '5', ofertaId: 5, origen: 'preescolar', ronda: null },
      { ...base, codigo: '6', ofertaId: 2, origen: 'manual', ronda: null },
      { codigo: '7', ofertaId: null, origen: null, ronda: null, motivoPendiente: 'sin_cupo' },
    ];
    expect(resumenPropuesta(asignaciones)).toEqual({
      total: 7, primeraOpcion: 2, segundaOpcion: 1, terceraOpcion: 1, preescolar: 1, manuales: 1, pendientes: 1,
    });
  });
});
