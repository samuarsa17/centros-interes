import { describe, expect, it } from 'vitest';
import { armarInscritos } from './inscritos';

const oferta = [{ id: 1, nombre: 'Pintura' }, { id: 2, nombre: 'Danza' }, { id: 3, nombre: 'Ajedrez' }];

describe('armarInscritos', () => {
  it('sin propuesta: las opciones en el orden elegido', () => {
    expect(armarInscritos({ A: [3, 1, 2] }, oferta, null).get('A'))
      .toEqual({ opciones: ['Ajedrez', 'Pintura', 'Danza'], asignacion: null });
  });
  it('con propuesta: centro, pendiente y su estado', () => {
    const m = armarInscritos({ A: [1], B: [2] }, oferta, {
      estado: 'borrador', asignaciones: [{ codigo: 'A', ofertaId: 1 }, { codigo: 'B', ofertaId: null }],
    });
    expect(m.get('A')!.asignacion).toEqual({ centro: 'Pintura', estado: 'borrador' });
    expect(m.get('B')!.asignacion).toEqual({ centro: null, estado: 'borrador' });
  });
  it('asignado sin haber elegido (preescolar) y quien eligió después de generar', () => {
    const m = armarInscritos({ NUEVO: [2] }, oferta, { estado: 'aprobada', asignaciones: [{ codigo: 'P', ofertaId: 3 }] });
    expect(m.get('P')).toEqual({ opciones: [], asignacion: { centro: 'Ajedrez', estado: 'aprobada' } });
    expect(m.get('NUEVO')).toEqual({ opciones: ['Danza'], asignacion: null });
  });
  it('centro que ya no existe', () => {
    expect(armarInscritos({ A: [9] }, oferta, null).get('A')!.opciones).toEqual(['Centro 9 (ya no existe)']);
  });
});
