// @vitest-environment jsdom
// Pantalla del estudiante con la capa de datos EN MEMORIA (misma interfaz InscripcionEstudiante que Supabase).
import '../pruebas/entorno';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SeleccionPreferencias } from './SeleccionPreferencias';
import { InscripcionEnMemoria } from '../data/enMemoria';
import { ESTUDIANTES, INSCRIPCION_ABIERTA, INSCRIPCION_CERRADA, OFERTA } from '../pruebas/datosFicticios';
import { MENSAJE_GENERAL } from '../lib/inscripcion';

afterEach(cleanup);
const publica = OFERTA.filter((o) => o.estado === 'activo').map(({ id, nombre, lineaFormacion, eje }) => ({ id, nombre, lineaFormacion, eje }));
const centro = (nombre: string) => screen.findByRole('button', { name: new RegExp(nombre) });

describe('SeleccionPreferencias (con InscripcionEnMemoria)', () => {
  it('elige 3 centros en orden y los guarda', async () => {
    const fuente = new InscripcionEnMemoria(ESTUDIANTES[0], publica, [], INSCRIPCION_ABIERTA);
    const u = userEvent.setup();
    render(<SeleccionPreferencias fuente={fuente} />);
    await u.click(await centro('Pintura'));
    await u.click(await centro('Robótica'));
    await u.click(await centro('Narrativas'));
    await u.click(screen.getByRole('button', { name: 'Guardar mis preferencias' }));
    expect(await screen.findByText(/¡Listo! Tus preferencias quedaron registradas/)).toBeTruthy();
    expect(fuente.guardadas()).toEqual([2, 1, 3]);
  });

  it('con la inscripción cerrada muestra lo guardado en solo lectura', async () => {
    const fuente = new InscripcionEnMemoria(ESTUDIANTES[0], publica, [3, 2, 1], INSCRIPCION_CERRADA);
    render(<SeleccionPreferencias fuente={fuente} />);
    expect(await screen.findByText(/No puedes cambiar tus preferencias/)).toBeTruthy();
    expect(((await centro('Robótica')) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Guardar mis preferencias' })).toBeNull();
  });

  it('si se cae la conexión al guardar, muestra el error y conserva las fechas (sin errores ocultos)', async () => {
    const fuente = new InscripcionEnMemoria(ESTUDIANTES[0], publica, [], INSCRIPCION_ABIERTA);
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const u = userEvent.setup();
    render(<SeleccionPreferencias fuente={fuente} />);
    for (const n of ['Robótica', 'Pintura', 'Narrativas']) await u.click(await centro(n));
    fuente.desconectado = true;
    await u.click(screen.getByRole('button', { name: 'Guardar mis preferencias' }));
    expect(await screen.findByText(MENSAJE_GENERAL)).toBeTruthy();
    expect(screen.getByText(/Inscripción abierta hasta/)).toBeTruthy(); // las fechas anteriores se conservan
    expect(aviso).toHaveBeenCalledWith('No se pudieron releer las fechas de inscripción:', expect.any(Error));
    aviso.mockRestore();
  });

  it('preescolar no elige: ve que su docente asigna el centro', async () => {
    const fuente = new InscripcionEnMemoria({ ...ESTUDIANTES[0], grado: 'JARDIN' }, publica, [], INSCRIPCION_ABIERTA);
    render(<SeleccionPreferencias fuente={fuente} />);
    expect(await screen.findByText('Tu Centro de Interés lo asigna tu docente')).toBeTruthy();
  });
});
