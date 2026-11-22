import { describe, expect, it } from 'vitest';
import {
  MENSAJE_OFERTA_APROBADA, avisoPreferencias, errorCambioOferta, errorDocenteElegido, estadoOferta,
} from './oferta';

const centro = { nombre: 'Robótica', estado: 'activo' as const };
const libre = { propuestaAprobada: false, asignados: 0, preferencias: 0 };
const cambio = (c: Partial<{ cupo: number; docenteId: number | null; activa: boolean }> = {}) =>
  ({ cupo: 35, docenteId: 7, activa: true, ...c });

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
    expect(errorCambioOferta(centro, cambio({ docenteId: null }), libre)).toMatch(/elige el docente líder/);
    expect(errorCambioOferta(centro, cambio({ docenteId: null, activa: false }), libre)).toBeNull();
  });
});

describe('errorDocenteElegido', () => {
  const docentes = [{ id: 1, activo: true }, { id: 2, activo: false }];
  it('sin docente o un docente activo: sirve', () => {
    expect(errorDocenteElegido(null, 1, docentes)).toBeNull();
    expect(errorDocenteElegido(1, null, docentes)).toBeNull();
  });
  it('un docente inactivo nuevo: no; el que ya tenía el centro: sí', () => {
    expect(errorDocenteElegido(2, 1, docentes)).toMatch(/inactivo/);
    expect(errorDocenteElegido(2, 2, docentes)).toBeNull();
  });
  it('un docente que no existe: no', () => {
    expect(errorDocenteElegido(9, null, docentes)).toMatch(/no existe/);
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
