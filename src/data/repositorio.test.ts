// Pruebas del ciclo de la propuesta en la capa de datos simulada. Todos los datos son FICTICIOS.
import { describe, expect, it } from 'vitest';
import { CONTRASENA_DEMO, RepositorioSimulado } from './repositorio';
import { asignar } from '../lib/asignacion';
import type { Estudiante } from '../types';

/** Ejecuta el algoritmo con los datos actuales del repositorio. */
async function generar(repo: RepositorioSimulado, semilla = 1) {
  const [estudiantes, oferta, preferencias] = await Promise.all([
    repo.listarEstudiantes(), repo.listarOferta(), repo.listarPreferencias(),
  ]);
  return asignar({
    estudiantes: estudiantes.map((e) => ({ codigo: e.codigo, grado: e.grado, grupo: `${e.grupo} · ${e.jornada}` })),
    ofertas: oferta.map((o) => ({ id: o.id, cupo: o.cupo, grados: o.grados, activa: o.estado === 'activo' })),
    preferencias,
    semilla,
  });
}

const FICTICIOS: Estudiante[] = [
  { codigo: 'F7-1', apellidos: 'Ficticio Uno', nombres: 'Prueba', grado: '7', grupo: '7B', jornada: 'MAÑANA' },
  { codigo: 'F7-2', apellidos: 'Ficticio Dos', nombres: 'Prueba', grado: '7', grupo: '7B', jornada: 'MAÑANA' },
];

describe('RepositorioSimulado: propuesta', () => {
  it('solo coordinación puede guardar, ajustar o aprobar', async () => {
    const repo = new RepositorioSimulado(0);
    const resultado = await generar(repo);
    await expect(repo.guardarPropuesta(resultado)).rejects.toThrow('Solo coordinación');

    await repo.iniciarSesion('DEMO-03', CONTRASENA_DEMO); // sesión de estudiante
    await expect(repo.guardarPropuesta(resultado)).rejects.toThrow('Solo coordinación');

    await repo.iniciarSesion('coordinacion', CONTRASENA_DEMO);
    await repo.guardarPropuesta(resultado);
    await repo.cerrarSesion();
    await expect(repo.aprobarPropuesta()).rejects.toThrow('Solo coordinación');
  });

  it('ciclo completo: generar → ajustar → aprobar → bloqueo → reabrir → ajustar, con historial', async () => {
    const repo = new RepositorioSimulado(0);
    await repo.iniciarSesion('coordinacion', CONTRASENA_DEMO);
    await repo.importarEstudiantes(FICTICIOS);

    const p = await repo.guardarPropuesta(await generar(repo));
    expect(p.estado).toBe('borrador');
    expect(p.generadaPor).toBe('Coordinación (demo)');
    expect(p.asignaciones.every((a) => a.ofertaId === null)).toBe(true); // nadie tiene preferencias

    // Dos centros autorizados para 7°; X con cupo 1.
    const [x, y] = (await repo.listarOferta()).filter((o) => o.estado === 'activo' && o.grados.includes('7'));
    await repo.guardarOferta({ ...x, cupo: 1 });

    const ajustada = await repo.ajustarAsignacion('F7-1', x.id, 'Asignación manual de prueba');
    expect(ajustada.asignaciones.find((a) => a.codigo === 'F7-1')).toMatchObject({ ofertaId: x.id, origen: 'manual' });

    // X quedó lleno: no se puede ajustar ahí.
    await expect(repo.ajustarAsignacion('F7-2', x.id, 'Intento a centro lleno'))
      .rejects.toThrow(`«${x.nombre}» está lleno (1/1)`);
    await expect(repo.ajustarAsignacion('F7-2', y.id, 'ab')).rejects.toThrow('motivo');
    await repo.ajustarAsignacion('DEMO-03', y.id, 'Asignación manual de prueba');

    // Aprobar bloquea todo cambio.
    const aprobada = await repo.aprobarPropuesta();
    expect(aprobada).toMatchObject({ estado: 'aprobada', aprobadaPor: 'Coordinación (demo)' });
    await expect(repo.ajustarAsignacion('F7-2', y.id, 'Después de aprobar')).rejects.toThrow('aprobada');
    await expect(repo.guardarPropuesta(await generar(repo))).rejects.toThrow('aprobada');
    await expect(repo.guardarAsignacionPreescolar({ grado: 'TRANSICION', grupo: 'TA', jornada: 'MAÑANA' }, null))
      .rejects.toThrow('aprobada');
    await expect(repo.generarPreferenciasPrueba()).rejects.toThrow('aprobada');
    await expect(repo.aprobarPropuesta()).rejects.toThrow('ya está aprobada');

    // Reabrir exige motivo.
    await expect(repo.reabrirPropuesta('no')).rejects.toThrow('motivo');
    const reabierta = await repo.reabrirPropuesta('Corrección pedida por rectoría');
    expect(reabierta).toMatchObject({ estado: 'borrador', aprobadaEn: null, aprobadaPor: null });

    // Mover a F7-1 de X a Y libera X, y F7-2 ya puede entrar.
    await repo.ajustarAsignacion('F7-1', y.id, 'Cambio para liberar cupo');
    await repo.ajustarAsignacion('F7-2', x.id, 'Ahora sí hay cupo');

    const historial = await repo.listarHistorial(); // más reciente primero
    expect(historial.map((c) => c.tipo)).toEqual([
      'ajuste', 'ajuste', 'reapertura', 'aprobacion', 'ajuste', 'ajuste', 'generacion',
    ]);
    expect(historial[0]).toMatchObject({
      usuario: 'Coordinación (demo)', codigo: 'F7-2', ofertaAnteriorId: null, ofertaNuevaId: x.id, motivo: 'Ahora sí hay cupo',
    });
    expect(historial[1]).toMatchObject({ codigo: 'F7-1', ofertaAnteriorId: x.id, ofertaNuevaId: y.id });
    expect(historial[2]).toMatchObject({ motivo: 'Corrección pedida por rectoría' });
    expect(historial.every((c) => !Number.isNaN(Date.parse(c.fecha)))).toBe(true);

    // Generar de nuevo descarta los ajustes manuales y lo deja registrado.
    const nueva = await repo.guardarPropuesta(await generar(repo, 2));
    expect(nueva.asignaciones.some((a) => a.origen === 'manual')).toBe(false);
    const [ultima] = await repo.listarHistorial();
    expect(ultima.tipo).toBe('generacion');
    expect(ultima.detalle).toContain('Semilla 2');
    expect(ultima.detalle).toContain('se descartaron 3 ajustes manuales');
  });
});
