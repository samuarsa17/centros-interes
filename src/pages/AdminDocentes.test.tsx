// @vitest-environment jsdom
// Pantalla Docentes con la capa de datos EN MEMORIA (misma interfaz RepositorioDocentes que Supabase).
import '../pruebas/entorno';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminDocentes } from './AdminDocentes';
import { CONTRASENA_DE_PRUEBA, DocentesEnMemoria } from '../data/enMemoria';
import { DOCENTES } from '../pruebas/datosFicticios';

afterEach(cleanup);
const nueva = () => new DocentesEnMemoria(structuredClone(DOCENTES));

describe('AdminDocentes (con DocentesEnMemoria)', () => {
  it('agrega un docente y lo muestra en la lista', async () => {
    const u = userEvent.setup();
    render(<AdminDocentes fuente={nueva()} />);
    await u.click(await screen.findByRole('button', { name: /Agregar docente/ }));
    const ventana = screen.getByRole('dialog');
    await u.type(within(ventana).getByLabelText(/Nombre completo/), 'Docente  Ficticio   Nuevo');
    await u.click(within(ventana).getByRole('button', { name: 'Guardar' }));
    expect(await screen.findByText('Se agregó a Docente Ficticio Nuevo.')).toBeTruthy();
  });

  it('no deja repetir un nombre (sin importar tildes ni mayúsculas)', async () => {
    const u = userEvent.setup();
    render(<AdminDocentes fuente={nueva()} />);
    await u.click(await screen.findByRole('button', { name: /Agregar docente/ }));
    const ventana = screen.getByRole('dialog');
    await u.type(within(ventana).getByLabelText(/Nombre completo/), 'DOCENTE FICTICIA A');
    await u.click(within(ventana).getByRole('button', { name: 'Guardar' }));
    expect((await within(ventana).findByRole('alert')).textContent).toBe('Ya existe un docente con ese nombre: Docente Ficticia A.');
  });

  it('no deja desactivar a quien dirige un centro activo', async () => {
    const u = userEvent.setup();
    render(<AdminDocentes fuente={nueva()} />);
    await u.click(await screen.findByRole('button', { name: 'Desactivar a Docente Ficticio B' }));
    // El aviso sale de una vez, sin abrir la confirmación.
    expect((await screen.findByRole('alert')).textContent).toMatch(/No puedes desactivar a Docente Ficticio B: dirige «Pintura»/);
    expect(screen.queryByRole('button', { name: 'Sí, desactivar' })).toBeNull();
  });

  it('desactiva a un docente sin centros activos (con confirmación)', async () => {
    const u = userEvent.setup();
    const fuente = new DocentesEnMemoria([...structuredClone(DOCENTES), { id: 9, nombre: 'Docente Ficticio Libre', activo: true, correo: null, conCuenta: false, centros: [] }]);
    render(<AdminDocentes fuente={fuente} />);
    await u.click(await screen.findByRole('button', { name: 'Desactivar a Docente Ficticio Libre' }));
    await u.click(screen.getByRole('button', { name: 'Sí, desactivar' }));
    expect(await screen.findByText('Docente Ficticio Libre quedó inactivo.')).toBeTruthy();
    expect((await fuente.listar()).find((d) => d.id === 9)!.activo).toBe(false);
  });

  it('crea la cuenta de un docente con correo y muestra su tarjeta con la contraseña', async () => {
    const u = userEvent.setup();
    render(<AdminDocentes fuente={nueva()} />);
    await u.click(await screen.findByRole('button', { name: 'Crear la cuenta de Docente Ficticia A' }));
    expect(await screen.findByText('Cuenta creada · Docente Ficticia A')).toBeTruthy();
    expect(screen.getByText(CONTRASENA_DE_PRUEBA)).toBeTruthy();
    expect(screen.getAllByText('a@colegio.invalid').length).toBeGreaterThan(0);
  });
});
