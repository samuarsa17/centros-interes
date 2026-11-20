import { describe, expect, it } from 'vitest';
import {
  MENSAJE_OFERTA_APROBADA, avisoPreferencias, buscarDocente, errorCambioOferta, estadoOferta, limpiarDocente,
} from './oferta';

const centro = { nombre: 'Robótica', estado: 'activo' as const };
const libre = { propuestaAprobada: false, asignados: 0, preferencias: 0 };
const cambio = (c: Partial<{ cupo: number; docente: string | null; activa: boolean }> = {}) =>
  ({ cupo: 35, docente: 'Ana Pérez', activa: true, ...c });

describe('estado de la oferta', () => {
  it('activo, por definir o inactivo', () => {
    expect(estadoOferta(true, true)).toBe('activo');
    expect(estadoOferta(false, false)).toBe('por_definir');
    expect(estadoOferta(false, true)).toBe('inactivo');
  });
});

describe('errorCambioOferta (las cuatro reglas)', () => {
  it('se permite un cambio normal', () => {
    expect(errorCambioOferta(centro, cambio(), libre)).toBeNull();
  });
  it('1. con la propuesta aprobada, solo lectura', () => {
    expect(errorCambioOferta(centro, cambio(), { ...libre, propuestaAprobada: true })).toBe(MENSAJE_OFERTA_APROBADA);
  });
  it('2. cupo entero ≥ 1 y no menor que los asignados', () => {
    expect(errorCambioOferta(centro, cambio({ cupo: 0 }), libre)).toMatch(/entero mayor que 0/);
    expect(errorCambioOferta(centro, cambio({ cupo: 2.5 }), libre)).toMatch(/entero mayor que 0/);
    expect(errorCambioOferta(centro, cambio({ cupo: 9 }), { ...libre, asignados: 10 })).toMatch(/No puedes bajar el cupo a 9: «Robótica» ya tiene 10/);
    expect(errorCambioOferta(centro, cambio({ cupo: 10 }), { ...libre, asignados: 10 })).toBeNull();
  });
  it('3. no desactivar con asignados', () => {
    expect(errorCambioOferta(centro, cambio({ activa: false }), { ...libre, asignados: 1 })).toMatch(/No puedes desactivar «Robótica»/);
    expect(errorCambioOferta(centro, cambio({ activa: false }), libre)).toBeNull();
  });
  it('4. activar exige docente', () => {
    expect(errorCambioOferta(centro, cambio({ docente: null }), libre)).toMatch(/docente líder/);
    expect(errorCambioOferta(centro, cambio({ docente: '   ' }), libre)).toMatch(/docente líder/);
    expect(errorCambioOferta(centro, cambio({ docente: null, activa: false }), libre)).toBeNull();
  });
});

describe('docente', () => {
  const docentes = [{ id: 1, nombre: 'María José Gómez' }, { id: 2, nombre: 'Luis Peña' }];
  it('encuentra al docente sin importar tildes, mayúsculas ni espacios', () => {
    expect(buscarDocente('  maria   jose GOMEZ ', docentes)?.id).toBe(1);
    expect(buscarDocente('Luis Pena', docentes)?.id).toBe(2);
    expect(buscarDocente('Luisa Peña', docentes)).toBeUndefined();
  });
  it('limpia espacios y deja null si está vacío', () => {
    expect(limpiarDocente('  Ana   Pérez ')).toBe('Ana Pérez');
    expect(limpiarDocente('   ')).toBeNull();
    expect(limpiarDocente(null)).toBeNull();
  });
});

describe('avisoPreferencias', () => {
  it('avisa solo al desactivar un centro activo con preferencias', () => {
    expect(avisoPreferencias(centro, cambio({ activa: false }), { ...libre, preferencias: 12 })).toMatch(/^12 preferencias/);
    expect(avisoPreferencias(centro, cambio(), { ...libre, preferencias: 12 })).toBeNull();
    expect(avisoPreferencias(centro, cambio({ activa: false }), libre)).toBeNull();
    expect(avisoPreferencias({ estado: 'inactivo' }, cambio({ activa: false }), { ...libre, preferencias: 3 })).toBeNull();
  });
});
