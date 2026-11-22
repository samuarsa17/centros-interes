import { describe, expect, it } from 'vitest';
import {
  LARGO_MAXIMO_NOMBRE, buscarDocente, claveDocente, errorDesactivar, errorEliminar, errorNombreDocente, filtrarDocentes,
  limpiarNombre,
} from './docentes';

const docentes = [
  { id: 1, nombre: 'María José Gómez', activo: true },
  { id: 2, nombre: 'Luis Peña', activo: false },
  { id: 3, nombre: 'Ana Pérez', activo: true },
];

describe('nombre del docente', () => {
  it('limpia espacios repetidos', () => {
    expect(limpiarNombre('  Ana   Pérez ')).toBe('Ana Pérez');
    expect(limpiarNombre('   ')).toBe('');
    expect(limpiarNombre(null)).toBe('');
  });
  it('compara sin tildes, mayúsculas ni espacios repetidos', () => {
    expect(claveDocente('  MARÍA   josé Gómez ')).toBe('maria jose gomez');
    expect(buscarDocente('maria jose GOMEZ', docentes)?.id).toBe(1);
    expect(buscarDocente('Luis Pena', docentes)?.id).toBe(2);
    expect(buscarDocente('Luisa Peña', docentes)).toBeUndefined();
  });
  it('obligatorio y con largo máximo', () => {
    expect(errorNombreDocente('  ', docentes)).toBe('Escribe el nombre completo del docente.');
    expect(errorNombreDocente('a'.repeat(LARGO_MAXIMO_NOMBRE + 1), docentes)).toMatch(/más de 120/);
    expect(errorNombreDocente('a'.repeat(LARGO_MAXIMO_NOMBRE), docentes)).toBeNull();
  });
  it('no se puede repetir (también con un docente inactivo)', () => {
    expect(errorNombreDocente('ana perez', docentes)).toBe('Ya existe un docente con ese nombre: Ana Pérez.');
    expect(errorNombreDocente('Luis  Peña', docentes)).toMatch(/Luis Peña/);
    expect(errorNombreDocente('Carlos Ruiz', docentes)).toBeNull();
  });
  it('al editar, no choca consigo mismo', () => {
    expect(errorNombreDocente('Ana Pérez Rojas', docentes, 3)).toBeNull();
    expect(errorNombreDocente('ANA PÉREZ', docentes, 3)).toBeNull();
    expect(errorNombreDocente('Ana Pérez', docentes, 1)).toMatch(/Ya existe/);
  });
});

describe('desactivar', () => {
  it('no se puede si dirige un centro activo', () => {
    expect(errorDesactivar({ nombre: 'Ana Pérez', centros: [{ id: 5, nombre: 'Robótica', activo: true }] }))
      .toBe('No puedes desactivar a Ana Pérez: dirige «Robótica». Cambia primero el docente de ese centro en Oferta.');
  });
  it('sí se puede sin centros o solo con centros inactivos', () => {
    expect(errorDesactivar({ nombre: 'Ana', centros: [] })).toBeNull();
    expect(errorDesactivar({ nombre: 'Ana', centros: [{ id: 5, nombre: 'Robótica', activo: false }] })).toBeNull();
  });
});

describe('eliminar', () => {
  it('solo docentes inactivos', () => {
    expect(errorEliminar({ nombre: 'Ana Pérez', activo: true, centros: [] }))
      .toBe('Primero desactiva a Ana Pérez. Solo se pueden eliminar docentes inactivos.');
  });
  it('no si sigue registrado en un centro, aunque el centro esté inactivo', () => {
    expect(errorEliminar({ nombre: 'Ana Pérez', activo: false, centros: [{ id: 5, nombre: 'Pintura', activo: false }] }))
      .toBe('No puedes eliminar a Ana Pérez: sigue registrado como docente de «Pintura» (inactivo). Cámbialo primero en Oferta.');
  });
  it('sí: inactivo y sin centros', () => {
    expect(errorEliminar({ nombre: 'Ana Pérez', activo: false, centros: [] })).toBeNull();
  });
});

describe('filtrarDocentes', () => {
  it('por nombre (sin tildes) y por estado, en orden alfabético', () => {
    expect(filtrarDocentes(docentes, '', 'todos').map((d) => d.id)).toEqual([3, 2, 1]);
    expect(filtrarDocentes(docentes, 'pena', 'todos').map((d) => d.id)).toEqual([2]);
    expect(filtrarDocentes(docentes, '', 'activos').map((d) => d.id)).toEqual([3, 1]);
    expect(filtrarDocentes(docentes, '', 'inactivos').map((d) => d.id)).toEqual([2]);
    expect(filtrarDocentes(docentes, 'josé', 'inactivos')).toEqual([]);
  });
});
