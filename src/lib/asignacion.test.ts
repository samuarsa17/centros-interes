// Pruebas del algoritmo de asignación. Todos los datos son FICTICIOS.
import { describe, expect, it } from 'vitest';
import {
  asignar,
  crearGenerador,
  repartirMayorResiduo,
  type EntradaAsignacion,
  type EstudianteAsignacion,
  type OfertaAsignacion,
} from './asignacion';
import type { CodigoGrado, Preferencias } from '../types';

// ─── Ayudas para armar datos de prueba ───────────────────────────────────────

const TODOS_LOS_GRADOS: CodigoGrado[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];

function oferta(id: number, cupo: number, extra: Partial<OfertaAsignacion> = {}): OfertaAsignacion {
  return { id, cupo, grados: TODOS_LOS_GRADOS, activa: true, ...extra };
}

/** Crea `cantidad` estudiantes de un salón: códigos "4A-001", "4A-002", … */
function salon(grado: CodigoGrado, grupo: string, cantidad: number): EstudianteAsignacion[] {
  return Array.from({ length: cantidad }, (_, i) => ({
    codigo: `${grado}${grupo}-${String(i + 1).padStart(3, '0')}`,
    grado,
    grupo,
  }));
}

/** Todos los estudiantes con las mismas preferencias. */
function mismasPreferencias(estudiantes: EstudianteAsignacion[], prefs: Preferencias) {
  return Object.fromEntries(estudiantes.map((e) => [e.codigo, prefs]));
}

function contarPorOferta(resultado: ReturnType<typeof asignar>) {
  const conteo = new Map<number, number>();
  for (const a of resultado.asignaciones) conteo.set(a.ofertaId, (conteo.get(a.ofertaId) ?? 0) + 1);
  return conteo;
}

// ─── Pruebas ─────────────────────────────────────────────────────────────────

describe('asignar', () => {
  it('centro con menos solicitudes que cupos: entran todos sin sorteo', () => {
    const estudiantes = salon('5', 'A', 10);
    const r = asignar({
      estudiantes,
      ofertas: [oferta(1, 35)],
      preferencias: mismasPreferencias(estudiantes, [1]),
      semilla: 123,
    });

    expect(r.asignaciones).toHaveLength(10);
    expect(r.asignaciones.every((a) => a.ofertaId === 1 && a.ronda === 1 && a.via === 'directa')).toBe(true);
    expect(r.sorteos).toEqual([]);
    expect(r.pendientes).toEqual([]);
    expect(r.ocupacion).toEqual([{ ofertaId: 1, cupo: 35, ocupados: 10, libres: 25 }]);
    expect(r.resumen).toMatchObject({ total: 10, primeraOpcion: 10, pendientes: 0 });
  });

  it('centro con sobredemanda: se sortean los cupos y el resto pasa a su 2.ª opción', () => {
    const estudiantes = salon('7', 'B', 50);
    const r = asignar({
      estudiantes,
      ofertas: [oferta(1, 35), oferta(2, 35)],
      preferencias: mismasPreferencias(estudiantes, [1, 2]),
      semilla: 2027,
    });

    const enUno = r.asignaciones.filter((a) => a.ofertaId === 1);
    const enDos = r.asignaciones.filter((a) => a.ofertaId === 2);
    expect(enUno).toHaveLength(35);
    expect(enUno.every((a) => a.ronda === 1 && a.via === 'sorteo')).toBe(true);
    expect(enDos).toHaveLength(15);
    expect(enDos.every((a) => a.ronda === 2 && a.via === 'directa')).toBe(true);

    expect(r.sorteos).toHaveLength(1);
    expect(r.sorteos[0]).toMatchObject({ ronda: 1, ofertaId: 1, solicitudes: 50, cupos: 35 });
    expect(r.sorteos[0].ganadores).toEqual(enUno.map((a) => a.codigo));
    expect(r.resumen).toMatchObject({ total: 50, primeraOpcion: 35, segundaOpcion: 15, pendientes: 0 });
  });

  it('el cupo nunca se excede, con muchas semillas y combinaciones', () => {
    const azar = crearGenerador(99);
    const estudiantes = [
      ...salon('6', 'A', 40), ...salon('6', 'B', 38), ...salon('8', 'A', 41), ...salon('10', 'C', 37),
    ];
    const ofertas = [oferta(1, 35), oferta(2, 20), oferta(3, 12), oferta(4, 5), oferta(5, 30), oferta(6, 0)];
    const preferencias = Object.fromEntries(estudiantes.map((e) => {
      const ids = [1, 1, 1, 2, 3, 4, 5, 6]; // la oferta 1 es la más pedida
      const prefs: number[] = [];
      while (prefs.length < 3) {
        const id = ids[Math.floor(azar() * ids.length)];
        if (!prefs.includes(id)) prefs.push(id);
      }
      return [e.codigo, prefs];
    }));
    // Dos fijadas en la oferta 4 (cupo 5): quedan solo 3 cupos libres.
    const fijadas = [{ codigo: '6A-001', ofertaId: 4 }, { codigo: '6A-002', ofertaId: 4 }];

    for (const proporcionalPorGrupo of [false, true]) {
      for (let semilla = 0; semilla < 50; semilla++) {
        const r = asignar({ estudiantes, ofertas, preferencias, fijadas, semilla, proporcionalPorGrupo });
        const conteo = contarPorOferta(r);
        for (const o of ofertas) {
          expect(conteo.get(o.id) ?? 0).toBeLessThanOrEqual(o.cupo);
          const ocup = r.ocupacion.find((x) => x.ofertaId === o.id)!;
          expect(ocup.ocupados).toBe(conteo.get(o.id) ?? 0);
          expect(ocup.ocupados + ocup.libres).toBe(o.cupo);
        }
        // Cada estudiante aparece exactamente una vez: asignado o pendiente.
        const codigos = [...r.asignaciones.map((a) => a.codigo), ...r.pendientes.map((p) => p.codigo)];
        expect(new Set(codigos).size).toBe(estudiantes.length);
        expect(codigos).toHaveLength(estudiantes.length);
        expect(r.advertencias).toEqual([]);
      }
    }
  });

  it('la misma semilla da siempre el mismo resultado (aunque cambie el orden de los datos)', () => {
    const estudiantes = [...salon('9', 'A', 30), ...salon('9', 'B', 25)];
    const entrada: EntradaAsignacion = {
      estudiantes,
      ofertas: [oferta(1, 20), oferta(2, 15), oferta(3, 10)],
      preferencias: mismasPreferencias(estudiantes, [1, 2, 3]),
      semilla: 4242,
      proporcionalPorGrupo: true,
    };

    const primera = asignar(entrada);
    const segunda = asignar(entrada);
    const desordenada = asignar({
      ...entrada,
      estudiantes: [...estudiantes].reverse(),
      ofertas: [...entrada.ofertas].reverse(),
    });
    const otraSemilla = asignar({ ...entrada, semilla: 4243 });

    expect(primera.semilla).toBe(4242);
    expect(segunda).toEqual(primera);
    expect(desordenada).toEqual(primera);
    expect(otraSemilla.asignaciones).not.toEqual(primera.asignaciones);
  });

  it('sin semilla, genera una y la devuelve; repetir con esa semilla reproduce el resultado', () => {
    const estudiantes = salon('3', 'A', 40);
    const entrada: EntradaAsignacion = {
      estudiantes,
      ofertas: [oferta(1, 35)],
      preferencias: mismasPreferencias(estudiantes, [1]),
    };
    const r = asignar(entrada);
    expect(Number.isInteger(r.semilla)).toBe(true);
    expect(asignar({ ...entrada, semilla: r.semilla })).toEqual(r);
  });

  it('reparto proporcional: 40 de 4A y 20 de 4B para 30 cupos dan 20 y 10', () => {
    const a = salon('4', 'A', 40);
    const b = salon('4', 'B', 20);
    const estudiantes = [...a, ...b];
    const r = asignar({
      estudiantes,
      ofertas: [oferta(1, 30)],
      preferencias: mismasPreferencias(estudiantes, [1]),
      semilla: 7,
      proporcionalPorGrupo: true,
    });

    expect(r.sorteos[0].reparto).toEqual([
      { grupo: '4-A', solicitudes: 40, cupos: 20 },
      { grupo: '4-B', solicitudes: 20, cupos: 10 },
    ]);
    const ganadores = new Set(r.asignaciones.map((x) => x.codigo));
    expect(a.filter((e) => ganadores.has(e.codigo))).toHaveLength(20);
    expect(b.filter((e) => ganadores.has(e.codigo))).toHaveLength(10);
  });

  it('pendiente "sin_cupo" cuando sus 3 opciones están llenas', () => {
    // Las ofertas 1, 2 y 3 (1 cupo cada una) se llenan con estudiantes que las piden como 1.ª opción.
    const ocupantes = salon('11', 'A', 3);
    const r = asignar({
      estudiantes: [...ocupantes, { codigo: 'ZZ-001', grado: '11', grupo: 'B' }],
      ofertas: [oferta(1, 1), oferta(2, 1), oferta(3, 1)],
      preferencias: {
        '11A-001': [1], '11A-002': [2], '11A-003': [3],
        'ZZ-001': [1, 2, 3],
      },
      semilla: 1,
    });
    // En la ronda 1, ZZ-001 compite por la oferta 1 y hay sorteo; si pierde, las ofertas 2 y 3
    // ya se llenaron en esa misma ronda. Si gana, el pendiente es 11A-001.
    expect(r.pendientes).toHaveLength(1);
    expect(r.pendientes[0].motivo).toBe('sin_cupo');
    expect(r.ocupacion.every((o) => o.ocupados === 1 && o.libres === 0)).toBe(true);

    // Caso sin sorteo: las tres están llenas de antemano (asignaciones fijadas).
    const r2 = asignar({
      estudiantes: [...ocupantes, { codigo: 'ZZ-001', grado: '11', grupo: 'B' }],
      ofertas: [oferta(1, 1), oferta(2, 1), oferta(3, 1)],
      preferencias: { 'ZZ-001': [1, 2, 3] },
      fijadas: ocupantes.map((e, i) => ({ codigo: e.codigo, ofertaId: i + 1 })),
      semilla: 1,
    });
    expect(r2.pendientes).toEqual([{ codigo: 'ZZ-001', motivo: 'sin_cupo' }]);
    expect(r2.resumen).toMatchObject({ total: 4, fijadas: 3, pendientes: 1 });
  });

  it('pendiente "sin_preferencias" cuando no registró opciones', () => {
    const r = asignar({
      estudiantes: [{ codigo: 'S-001', grado: '8', grupo: 'A' }, { codigo: 'S-002', grado: '8', grupo: 'A' }],
      ofertas: [oferta(1, 35)],
      preferencias: { 'S-002': [] },
      semilla: 1,
    });
    expect(r.pendientes).toEqual([
      { codigo: 'S-001', motivo: 'sin_preferencias' },
      { codigo: 'S-002', motivo: 'sin_preferencias' },
    ]);
  });

  it('la ronda 1 se resuelve completa antes que la ronda 2', () => {
    // X (id 10) tiene 1 cupo. A tiene X como 2.ª opción (su 1.ª, Y, no tiene cupo).
    // B tiene X como 1.ª opción. Aunque A aparece primero, X debe ser para B.
    for (let semilla = 0; semilla < 20; semilla++) {
      const r = asignar({
        estudiantes: [
          { codigo: 'A-001', grado: '6', grupo: 'A' },
          { codigo: 'B-001', grado: '6', grupo: 'B' },
        ],
        ofertas: [oferta(10, 1), oferta(20, 0)],
        preferencias: { 'A-001': [20, 10], 'B-001': [10] },
        semilla,
      });
      expect(r.asignaciones).toEqual([{ codigo: 'B-001', ofertaId: 10, ronda: 1, via: 'directa' }]);
      expect(r.pendientes).toEqual([{ codigo: 'A-001', motivo: 'sin_cupo' }]);
    }
  });

  it('ignora preferencias de ofertas inactivas o no autorizadas para el grado, sin correrlas de ronda', () => {
    const r = asignar({
      estudiantes: [
        { codigo: 'E-001', grado: '2', grupo: 'A' },
        { codigo: 'E-002', grado: '2', grupo: 'A' },
      ],
      ofertas: [
        oferta(1, 35, { activa: false }),          // inactiva
        oferta(2, 35, { grados: ['10', '11'] }),   // no autorizada para 2.°
        oferta(3, 35),
      ],
      preferencias: { 'E-001': [1, 3], 'E-002': [1, 2] },
      semilla: 5,
    });
    // E-001: su 1.ª es inválida, así que obtiene la oferta 3 en la ronda 2 (no en la 1).
    expect(r.asignaciones).toEqual([{ codigo: 'E-001', ofertaId: 3, ronda: 2, via: 'directa' }]);
    expect(r.pendientes).toEqual([{ codigo: 'E-002', motivo: 'sin_opciones_validas' }]);
  });

  it('preescolar sin asignación fijada queda pendiente; con asignación fijada, ocupa cupo', () => {
    const r = asignar({
      estudiantes: [
        { codigo: 'P-001', grado: 'TRANSICION', grupo: 'A' },
        { codigo: 'P-002', grado: 'JARDIN', grupo: 'A' },
        { codigo: 'P-003', grado: '1', grupo: 'A' },
      ],
      ofertas: [oferta(1, 1, { grados: ['TRANSICION', 'JARDIN', '1'] })],
      preferencias: { 'P-002': [1], 'P-003': [1] }, // preescolar no elige: se ignora
      fijadas: [{ codigo: 'P-001', ofertaId: 1 }],
      semilla: 3,
    });
    expect(r.asignaciones).toEqual([{ codigo: 'P-001', ofertaId: 1, ronda: 'fijada', via: 'fijada' }]);
    expect(r.pendientes).toEqual([
      { codigo: 'P-002', motivo: 'preescolar_sin_asignar' },
      { codigo: 'P-003', motivo: 'sin_cupo' },
    ]);
  });

  it('advierte si las asignaciones fijadas superan el cupo y no asigna a nadie más allí', () => {
    const r = asignar({
      estudiantes: [...salon('TRANSICION', 'A', 3), { codigo: 'X-001', grado: '1', grupo: 'A' }],
      ofertas: [oferta(1, 2, { grados: ['TRANSICION', '1'] })],
      preferencias: { 'X-001': [1] },
      fijadas: salon('TRANSICION', 'A', 3).map((e) => ({ codigo: e.codigo, ofertaId: 1 })),
      semilla: 8,
    });
    expect(r.advertencias).toEqual(['La oferta 1 tiene 3 asignaciones fijadas y solo 2 cupos.']);
    expect(r.ocupacion[0]).toEqual({ ofertaId: 1, cupo: 2, ocupados: 3, libres: 0 });
    expect(r.pendientes).toEqual([{ codigo: 'X-001', motivo: 'sin_cupo' }]);
  });

  it('rechaza una semilla inválida', () => {
    const base = { estudiantes: [], ofertas: [], preferencias: {} };
    expect(() => asignar({ ...base, semilla: -1 })).toThrow('semilla');
    expect(() => asignar({ ...base, semilla: 1.5 })).toThrow('semilla');
  });
});

describe('repartirMayorResiduo', () => {
  it('reparte por partes enteras y da los sobrantes a los mayores residuos', () => {
    // 7 cupos para 5, 3 y 2 solicitudes: 3,5 · 2,1 · 1,4 → 3, 2, 1 y el sobrante va al de 0,5.
    const reparto = repartirMayorResiduo(7, [
      { clave: 'A', solicitudes: 5 }, { clave: 'B', solicitudes: 3 }, { clave: 'C', solicitudes: 2 },
    ], crearGenerador(1));
    expect(Object.fromEntries(reparto)).toEqual({ A: 4, B: 2, C: 1 });
  });

  it('con residuos empatados, el sobrante se decide con la semilla y el total es exacto', () => {
    const grupos = [{ clave: 'A', solicitudes: 7 }, { clave: 'B', solicitudes: 7 }, { clave: 'C', solicitudes: 7 }];
    const vistos = new Set<string>();
    for (let semilla = 0; semilla < 30; semilla++) {
      const reparto = repartirMayorResiduo(10, grupos, crearGenerador(semilla));
      expect([...reparto.values()].reduce((s, n) => s + n, 0)).toBe(10);
      expect([...reparto.values()].sort()).toEqual([3, 3, 4]);
      vistos.add([...reparto.entries()].find(([, n]) => n === 4)![0]);
      // Misma semilla, mismo reparto.
      expect(repartirMayorResiduo(10, grupos, crearGenerador(semilla))).toEqual(reparto);
    }
    expect(vistos.size).toBeGreaterThan(1); // el desempate no favorece siempre al mismo grupo
  });
});
