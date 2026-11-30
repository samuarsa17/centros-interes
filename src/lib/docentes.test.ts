import { describe, expect, it } from 'vitest';
import {
  LARGO_MAXIMO_NOMBRE, buscarDocente, claveDocente, errorCorreoDocente, errorCrearCuenta, errorDesactivar, errorEliminar,
  errorNombreDocente, filtrarDocentes, limpiarCorreo, limpiarNombre,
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
  it('no si todavía tiene cuenta', () => {
    expect(errorEliminar({ nombre: 'Ana Pérez', activo: false, centros: [], conCuenta: true }))
      .toBe('Primero quita la cuenta de Ana Pérez.');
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

describe('correo del docente', () => {
  const conCorreo = [
    { id: 1, nombre: 'María José Gómez', correo: 'maria.gomez@colegio.edu.co', conCuenta: true },
    { id: 2, nombre: 'Luis Peña', correo: 'luis.pena@colegio.edu.co', conCuenta: false },
    { id: 3, nombre: 'Ana Pérez', correo: null, conCuenta: false },
  ];
  it('se guarda sin espacios y en minúsculas; vacío = sin correo', () => {
    expect(limpiarCorreo('  Ana.Perez@Colegio.EDU.co ')).toBe('ana.perez@colegio.edu.co');
    expect(limpiarCorreo('   ')).toBeNull();
    expect(limpiarCorreo(null)).toBeNull();
  });
  it('es opcional', () => {
    expect(errorCorreoDocente('', conCorreo, 3)).toBeNull();
    expect(errorCorreoDocente('', conCorreo)).toBeNull();
  });
  it('exige un formato válido y máximo 254 caracteres', () => {
    expect(errorCorreoDocente('ana.perez', conCorreo, 3)).toMatch(/correo válido/);
    expect(errorCorreoDocente('ana perez@colegio.edu.co', conCorreo, 3)).toMatch(/correo válido/);
    expect(errorCorreoDocente(`${'a'.repeat(250)}@x.co`, conCorreo, 3)).toMatch(/más de 254/);
    expect(errorCorreoDocente('ana.perez@colegio.edu.co', conCorreo, 3)).toBeNull();
  });
  it('no se repite, sin importar mayúsculas (pero no choca consigo mismo)', () => {
    expect(errorCorreoDocente('LUIS.PENA@colegio.edu.co', conCorreo, 3)).toBe('Ese correo ya está registrado para Luis Peña.');
    expect(errorCorreoDocente('luis.pena@colegio.edu.co', conCorreo)).toMatch(/Luis Peña/);
    expect(errorCorreoDocente('Luis.Pena@colegio.edu.co', conCorreo, 2)).toBeNull();
  });
  it('con cuenta no se puede cambiar ni borrar', () => {
    expect(errorCorreoDocente('otro@colegio.edu.co', conCorreo, 1)).toMatch(/primero quita la cuenta/);
    expect(errorCorreoDocente('', conCorreo, 1)).toMatch(/primero quita la cuenta/);
    expect(errorCorreoDocente(' MARIA.GOMEZ@colegio.edu.co', conCorreo, 1)).toBeNull();
  });
});

describe('crear la cuenta del docente', () => {
  const base = { nombre: 'Ana Pérez', activo: true, correo: 'ana@colegio.edu.co', conCuenta: false };
  it('activo, con correo y sin cuenta', () => {
    expect(errorCrearCuenta(base)).toBeNull();
    expect(errorCrearCuenta({ ...base, conCuenta: true })).toBe('Ana Pérez ya tiene cuenta.');
    expect(errorCrearCuenta({ ...base, activo: false })).toMatch(/inactivo/);
    expect(errorCrearCuenta({ ...base, correo: null })).toMatch(/no tiene correo/);
  });
});
