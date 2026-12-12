// @vitest-environment jsdom
// Pantalla Oferta con la capa de datos EN MEMORIA (misma interfaz RepositorioOferta que Supabase).
import '../pruebas/entorno';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminOferta } from './AdminOferta';
import { OfertaEnMemoria } from '../data/enMemoria';
import { datosOferta } from '../pruebas/datosFicticios';

afterEach(cleanup);

describe('AdminOferta (con OfertaEnMemoria)', () => {
  it('no deja desactivar un centro con estudiantes asignados', async () => {
    const u = userEvent.setup();
    render(<AdminOferta fuente={new OfertaEnMemoria(datosOferta())} />);
    await u.click(await screen.findByRole('button', { name: 'Editar Robótica' }));
    const ventana = screen.getByRole('dialog');
    expect(within(ventana).getByLabelText<HTMLInputElement>('Cupo').min).toBe('2'); // el campo no deja bajar de los asignados
    await u.click(within(ventana).getByLabelText(/Activo/));
    await u.click(within(ventana).getByRole('button', { name: 'Guardar' }));
    expect((await within(ventana).findByRole('alert')).textContent)
      .toBe('No puedes desactivar «Robótica»: tiene 2 estudiantes asignados en la propuesta actual.');
  });

  it('cambia el cupo y la tabla muestra el valor nuevo', async () => {
    const u = userEvent.setup();
    const fuente = new OfertaEnMemoria(datosOferta());
    render(<AdminOferta fuente={fuente} />);
    await u.click(await screen.findByRole('button', { name: 'Editar Pintura' }));
    const cupo = within(screen.getByRole('dialog')).getByLabelText('Cupo');
    await u.clear(cupo);
    await u.type(cupo, '40');
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Guardar' }));
    await screen.findByText('Se guardaron los cambios de «Pintura».');
    expect((await fuente.cargar()).oferta.find((o) => o.nombre === 'Pintura')!.cupo).toBe(40);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
