// @vitest-environment jsdom
// Pantalla Asignación con la capa de datos EN MEMORIA (misma interfaz RepositorioAsignacion que Supabase).
// El algoritmo (src/lib/asignacion.ts) es el real; solo cambia dónde se guarda la propuesta.
import '../pruebas/entorno';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminAsignacion } from './AdminAsignacion';
import { AsignacionEnMemoria } from '../data/enMemoria';
import { ESTUDIANTES, OFERTA, PREFERENCIAS } from '../pruebas/datosFicticios';

afterEach(cleanup);
const nueva = () => new AsignacionEnMemoria(structuredClone(ESTUDIANTES), structuredClone(OFERTA), structuredClone(PREFERENCIAS));

describe('AdminAsignacion (con AsignacionEnMemoria)', () => {
  it('genera la propuesta en borrador respetando el cupo, y luego la aprueba', async () => {
    const u = userEvent.setup();
    const fuente = nueva();
    render(<AdminAsignacion fuente={fuente} />);
    await u.click(await screen.findByRole('button', { name: 'Generar propuesta' }));
    expect(await screen.findByText('Borrador')).toBeTruthy();

    const { propuesta } = await fuente.cargar();
    const enRobotica = propuesta!.asignaciones.filter((a) => a.ofertaId === 1);
    expect(enRobotica).toHaveLength(2); // cupo 2: dos ganan el sorteo
    expect(propuesta!.asignaciones.filter((a) => a.ronda === 2)).toHaveLength(2); // los otros dos, su 2.ª opción

    await u.click(screen.getByRole('button', { name: 'Aprobar propuesta' }));
    await u.click(screen.getByRole('button', { name: 'Sí, aprobar' }));
    expect((await screen.findAllByText('Aprobada')).length).toBeGreaterThan(0);
    expect((await fuente.cargar()).propuesta!.estado).toBe('aprobada');
  });

  it('con la misma semilla el sorteo da el mismo resultado', async () => {
    const resultado = async () => {
      const u = userEvent.setup();
      const fuente = nueva();
      render(<AdminAsignacion fuente={fuente} />);
      await u.type(await screen.findByLabelText(/Semilla/), '12345');
      await u.click(screen.getByRole('button', { name: 'Generar propuesta' }));
      await screen.findByText('Borrador');
      cleanup();
      return (await fuente.cargar()).propuesta!.asignaciones.map((a) => `${a.codigo}:${a.ofertaId}`);
    };
    expect(await resultado()).toEqual(await resultado());
  });
});
