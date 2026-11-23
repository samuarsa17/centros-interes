import { describe, expect, it } from 'vitest';
import {
  MENSAJE_OFERTA_APROBADA, avisoPreferencias, buscarCentro, errorCambioOferta, errorDocenteElegido, errorNuevaOferta,
  estadoOferta, opcionesLineaEje, prepararNuevaOferta, type NuevaOferta,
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

// ── Agregar un centro ────────────────────────────────────────────────────────

const ofertaAno = [
  { id: 1, nombre: 'Robótica', lineaFormacion: 'Científicos en Acción', eje: 'Ciencia, Tecnología e Innovación' },
  { id: 2, nombre: 'Teatro', lineaFormacion: 'Expresión Franciscana', eje: 'Expresión Corporal' },
];
const ctxNueva = {
  propuestaAprobada: false,
  oferta: ofertaAno,
  docenteDe: { 1: 7, 2: null },
  docentes: [{ id: 7, nombre: 'Ana Pérez', activo: true }, { id: 8, nombre: 'Luis Peña', activo: false }, { id: 9, nombre: 'Eva Ruiz', activo: true }],
};
const nueva = (c: Partial<NuevaOferta> = {}): NuevaOferta => ({
  nombre: 'Ajedrez', lineaFormacion: 'Científicos en Acción', eje: 'Pensamiento Lógico Matemático',
  grados: ['6', '7'], docenteId: 9, cupo: 35, activa: true, ...c,
});

describe('errorNuevaOferta', () => {
  it('se permite un centro nuevo completo, y uno sin docente e inactivo', () => {
    expect(errorNuevaOferta(nueva(), ctxNueva)).toBeNull();
    expect(errorNuevaOferta(nueva({ docenteId: null, activa: false }), ctxNueva)).toBeNull();
  });
  it('con la propuesta aprobada no se agrega', () => {
    expect(errorNuevaOferta(nueva(), { ...ctxNueva, propuestaAprobada: true })).toBe(MENSAJE_OFERTA_APROBADA);
  });
  it('nombre, línea y eje obligatorios y de máximo 120 caracteres', () => {
    expect(errorNuevaOferta(nueva({ nombre: '   ' }), ctxNueva)).toMatch(/nombre del Centro/);
    expect(errorNuevaOferta(nueva({ lineaFormacion: '' }), ctxNueva)).toMatch(/línea de formación/);
    expect(errorNuevaOferta(nueva({ eje: ' ' }), ctxNueva)).toMatch(/eje/);
    expect(errorNuevaOferta(nueva({ nombre: 'a'.repeat(121) }), ctxNueva)).toMatch(/máximo 120/);
    expect(errorNuevaOferta(nueva({ nombre: 'a'.repeat(120) }), ctxNueva)).toBeNull();
  });
  it('al menos un grado y solo grados válidos', () => {
    expect(errorNuevaOferta(nueva({ grados: [] }), ctxNueva)).toMatch(/al menos un grado/);
    expect(errorNuevaOferta(nueva({ grados: ['12' as never] }), ctxNueva)).toMatch(/no es válido/);
  });
  it('cupo entero mayor que 0', () => {
    expect(errorNuevaOferta(nueva({ cupo: 0 }), ctxNueva)).toMatch(/entero mayor que 0/);
    expect(errorNuevaOferta(nueva({ cupo: 3.5 }), ctxNueva)).toMatch(/entero mayor que 0/);
    expect(errorNuevaOferta(nueva({ cupo: Number.NaN }), ctxNueva)).toMatch(/entero mayor que 0/);
  });
  it('activo solo con docente; el docente debe existir y estar activo', () => {
    expect(errorNuevaOferta(nueva({ docenteId: null, activa: true }), ctxNueva)).toMatch(/Por definir/);
    expect(errorNuevaOferta(nueva({ docenteId: 8 }), ctxNueva)).toMatch(/inactivo/);
    expect(errorNuevaOferta(nueva({ docenteId: 99 }), ctxNueva)).toMatch(/no existe/);
  });
  it('mismo centro con otro docente: se permite; con el mismo docente o dos "Por definir": no', () => {
    expect(errorNuevaOferta(nueva({ nombre: 'robotica', docenteId: 9 }), ctxNueva)).toBeNull();
    expect(errorNuevaOferta(nueva({ nombre: ' ROBÓTICA ', docenteId: 7 }), ctxNueva))
      .toBe('«Robótica» ya tiene una oferta con el docente Ana Pérez en este año.');
    expect(errorNuevaOferta(nueva({ nombre: 'teatro', docenteId: null, activa: false }), ctxNueva)).toMatch(/«Teatro» ya tiene una oferta "Por definir"/);
  });
});

describe('ayudas para agregar un centro', () => {
  it('buscarCentro sin tildes, mayúsculas ni espacios de más', () => {
    expect(buscarCentro('  robotica ', ofertaAno)?.id).toBe(1);
    expect(buscarCentro('Robótica avanzada', ofertaAno)).toBeUndefined();
    expect(buscarCentro('   ', ofertaAno)).toBeUndefined();
  });
  it('opcionesLineaEje: sin repetir (ni por tildes) y en orden', () => {
    const o = opcionesLineaEje([...ofertaAno, { lineaFormacion: 'Cientificos en accion', eje: ' Expresión  Corporal ' }, { lineaFormacion: '', eje: '' }]);
    expect(o.lineas).toEqual(['Científicos en Acción', 'Expresión Franciscana']);
    expect(o.ejes).toEqual(['Ciencia, Tecnología e Innovación', 'Expresión Corporal']);
  });
  it('prepararNuevaOferta: limpia textos y ordena grados; un centro existente conserva su nombre, línea y eje', () => {
    expect(prepararNuevaOferta(nueva({ nombre: '  Ajedrez   rápido ', grados: ['7', '6', '7', 'TRANSICION'] }), ofertaAno))
      .toMatchObject({ nombre: 'Ajedrez rápido', grados: ['TRANSICION', '6', '7'] });
    expect(prepararNuevaOferta(nueva({ nombre: 'robotica', lineaFormacion: 'Otra', eje: 'Otro' }), ofertaAno))
      .toMatchObject({ nombre: 'Robótica', lineaFormacion: 'Científicos en Acción', eje: 'Ciencia, Tecnología e Innovación' });
  });
});
