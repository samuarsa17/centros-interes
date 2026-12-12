// @vitest-environment jsdom
// Pantalla Estudiantes (y su pestaña Inscripción) con las capas de datos EN MEMORIA
// (mismas interfaces RepositorioEstudiantes, LecturaInscritos y FechasCoordinacion que Supabase).
import '../pruebas/entorno';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminImportar } from './AdminImportar';
import { CONTRASENA_DE_PRUEBA, EstudiantesEnMemoria, FechasEnMemoria, InscritosEnMemoria } from '../data/enMemoria';
import { INSCRIPCION_ABIERTA, OFERTA, REGISTRADOS } from '../pruebas/datosFicticios';

afterEach(cleanup);

function pantalla(fechas = new FechasEnMemoria()) {
  const fuente = new EstudiantesEnMemoria(structuredClone(REGISTRADOS));
  const inscritos = new InscritosEnMemoria({ 'FIC-01': [1, 2, 3] }, OFERTA);
  render(<AdminImportar fuente={fuente} fuenteInscritos={inscritos} fuenteFechas={fechas} />);
  return fuente;
}

describe('AdminImportar (con EstudiantesEnMemoria)', () => {
  it('cuenta los estudiantes y no cuenta a preescolar como «sin cuenta»', async () => {
    pantalla();
    expect(await screen.findByRole('button', { name: /Crear cuentas a todos los que no tienen \(3\)/ })).toBeTruthy();
    expect(screen.getByText('estudiantes cargados').previousElementSibling!.textContent).toBe('5');
  });

  it('crea las cuentas que faltan y muestra las tarjetas con la contraseña', async () => {
    const u = userEvent.setup();
    const fuente = pantalla();
    await u.click(await screen.findByRole('button', { name: /Crear cuentas a todos los que no tienen/ }));
    const tarjetas = await screen.findByRole('dialog', { name: 'Cuentas creadas (todos los salones)' });
    expect(within(tarjetas).getAllByText(CONTRASENA_DE_PRUEBA)).toHaveLength(3);
    expect((await fuente.listar()).filter((e) => e.conCuenta)).toHaveLength(4); // preescolar sigue sin cuenta
  });
});

describe('SeccionInscripcion (con FechasEnMemoria)', () => {
  it('cierra la inscripción abierta después de confirmar', async () => {
    const u = userEvent.setup();
    const fechas = new FechasEnMemoria(INSCRIPCION_ABIERTA);
    pantalla(fechas);
    await u.click(screen.getByRole('tab', { name: 'Inscripción' }));
    expect(await screen.findByText(/Inscripción abierta hasta/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: 'Cerrar ahora' }));
    await u.click(screen.getByRole('button', { name: 'Sí, cerrar ahora' }));
    expect(await screen.findByText('La inscripción quedó cerrada.')).toBeTruthy();
    expect(new Date((await fechas.leer()).cierra!).getTime()).toBeLessThanOrEqual(Date.now());
  });
});
