import { describe, expect, it } from 'vitest';
import {
  DIRECCION_APP, agruparPorSalon, armarTarjetas, crearEnLotes, descripcionSalon, dividirEnLotes, necesitaCuenta,
  resumirResultados,
} from './creacionCuentas';
import type { EstudianteRegistrado, ResultadoCuenta } from '../types';

const numeros = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('dividirEnLotes', () => {
  it.each([
    [0, []],
    [1, [1]],
    [200, [200]],
    [201, [200, 1]],
    [450, [200, 200, 50]],
  ])('%i elementos → lotes de %j', (n, tamanos) => {
    expect(dividirEnLotes(numeros(n), 200).map((l) => l.length)).toEqual(tamanos);
  });

  it('mantiene el orden y no pierde ni repite elementos', () => {
    const lotes = dividirEnLotes(numeros(450), 200);
    expect(lotes.flat()).toEqual(numeros(450));
    expect(lotes[1][0]).toBe(201);
  });

  it('por defecto usa lotes de 200', () => {
    expect(dividirEnLotes(numeros(401)).map((l) => l.length)).toEqual([200, 200, 1]);
  });

  it.each([0, -1, 1.5])('rechaza el tamaño %s', (tamano) => {
    expect(() => dividirEnLotes([1, 2], tamano)).toThrow();
  });
});

const creada = (id: number, extra: Partial<ResultadoCuenta> = {}): ResultadoCuenta => ({
  id, codigo: `C-${id}`, apellidos: `APELLIDO ${id}`, nombres: `NOMBRE ${id}`, grupo: 'A',
  resultado: 'creada', contrasena: `Clave${id}xyz`, ...extra,
});

describe('crearEnLotes', () => {
  it('llama lote por lote, en orden, y avisa el avance', async () => {
    const llamadas: number[][] = [];
    const avances: string[] = [];
    const r = await crearEnLotes(numeros(5), async (lote) => { llamadas.push(lote); return lote.map((id) => creada(id)); },
      (i, n) => avances.push(`${i}/${n}`), 2);
    expect(llamadas).toEqual([[1, 2], [3, 4], [5]]);
    expect(avances).toEqual(['1/3', '2/3', '3/3']);
    expect(r.resultados).toHaveLength(5);
    expect(r.pendientes).toEqual([]);
    expect(r.error).toBeUndefined();
  });

  it('si un lote falla, se detiene pero CONSERVA las contraseñas ya creadas', async () => {
    const r = await crearEnLotes(numeros(5), async (lote) => {
      if (lote.includes(3)) throw new Error('Sin conexión');
      return lote.map((id) => creada(id));
    }, undefined, 2);
    expect(r.resultados.map((x) => x.contrasena)).toEqual(['Clave1xyz', 'Clave2xyz']);
    expect(r.pendientes).toEqual([3, 4, 5]);
    expect(r.error).toBe('Sin conexión');
  });
});

describe('resumirResultados', () => {
  it('cuenta creadas, omitidas y con error', () => {
    expect(resumirResultados([
      creada(1), creada(2),
      { ...creada(3), resultado: 'omitida', contrasena: undefined, error: 'Ya tiene cuenta' },
      { ...creada(4), resultado: 'error', contrasena: undefined, error: 'Código inválido' },
    ])).toEqual({ creadas: 2, omitidas: 1, conError: 1 });
  });
});

const est = (id: number, extra: Partial<EstudianteRegistrado> = {}): EstudianteRegistrado => ({
  id, codigo: `C-${id}`, apellidos: `APELLIDO ${id}`, nombres: `NOMBRE ${id}`,
  grado: '4', grupo: 'A', jornada: 'MAÑANA', activo: true, conCuenta: false, ...extra,
});

describe('armarTarjetas', () => {
  const porId = new Map([
    [1, est(1, { grado: '7', grupo: 'B', jornada: 'TARDE', apellidos: 'ZAPATA', nombres: 'ANA' })],
    [2, est(2, { grado: '4', grupo: 'A', jornada: 'MAÑANA', apellidos: 'RUIZ', nombres: 'LUIS' })],
    [3, est(3, { grado: '4', grupo: 'A', jornada: 'MAÑANA', apellidos: 'GÓMEZ', nombres: 'EVA' })],
  ]);

  it('solo incluye cuentas creadas con contraseña', () => {
    const t = armarTarjetas([
      creada(1),
      { ...creada(2), resultado: 'omitida', contrasena: undefined, error: 'Ya tiene cuenta' },
      { ...creada(3), resultado: 'error', contrasena: undefined },
      { ...creada(4), contrasena: undefined },
    ], porId);
    expect(t.map((x) => x.id)).toEqual([1]);
  });

  it('arma nombre, salón con grado y jornada, código, contraseña y dirección', () => {
    const [t] = armarTarjetas([creada(1, { apellidos: 'ZAPATA', nombres: 'ANA', grupo: 'B', codigo: '2027B001' })], porId);
    expect(t).toEqual({
      id: 1, nombreCompleto: 'ANA ZAPATA', salon: '7° · Grupo B · Tarde', grupo: 'B',
      codigo: '2027B001', contrasena: 'Clave1xyz', direccion: DIRECCION_APP,
    });
    expect(DIRECCION_APP).toBe('https://centros-interes-sfa.pages.dev');
  });

  it('ordena por salón y luego por apellidos', () => {
    const t = armarTarjetas([
      creada(1, { apellidos: 'ZAPATA', nombres: 'ANA' }),
      creada(2, { apellidos: 'RUIZ', nombres: 'LUIS' }),
      creada(3, { apellidos: 'GÓMEZ', nombres: 'EVA' }),
    ], porId);
    expect(t.map((x) => x.nombreCompleto)).toEqual(['EVA GÓMEZ', 'LUIS RUIZ', 'ANA ZAPATA']);
  });

  it('sirve para el resultado de restablecer-contrasena (una sola tarjeta)', () => {
    const t = armarTarjetas([creada(2, { apellidos: 'RUIZ', nombres: 'LUIS', contrasena: 'NuevaClave' })], porId);
    expect(t).toHaveLength(1);
    expect(t[0].contrasena).toBe('NuevaClave');
    expect(t[0].salon).toBe('4° · Grupo A · Mañana');
  });
});

describe('agruparPorSalon', () => {
  it('separa por grado, grupo y jornada, en orden, y cuenta los que necesitan cuenta', () => {
    const grupos = agruparPorSalon([
      est(1, { grado: '7', grupo: 'A' }),
      est(2, { grupo: 'A', jornada: 'TARDE' }),
      est(3, { grupo: 'A', jornada: 'MAÑANA', conCuenta: true }),
      est(4, { grupo: 'A', jornada: 'MAÑANA', apellidos: 'AAA' }),
      est(5, { grado: 'TRANSICION', grupo: 'TA' }),
      est(6, { grupo: 'A', jornada: 'MAÑANA', activo: false }),
    ]);
    expect(grupos.map((g) => descripcionSalon(g.salon))).toEqual([
      'Transición · Grupo TA · Mañana', '4° · Grupo A · Mañana', '4° · Grupo A · Tarde', '7° · Grupo A · Mañana',
    ]);
    const cuartoManana = grupos[1];
    expect(cuartoManana.estudiantes[0].apellidos).toBe('AAA');
    expect(cuartoManana.sinCuenta).toEqual([4]); // 3 ya tiene cuenta, 6 está inactivo
    expect(grupos[0].sinCuenta).toEqual([]); // preescolar no necesita cuenta
  });

  it('necesitaCuenta: activo, sin cuenta y no preescolar', () => {
    expect(necesitaCuenta(est(1))).toBe(true);
    expect(necesitaCuenta(est(1, { conCuenta: true }))).toBe(false);
    expect(necesitaCuenta(est(1, { activo: false }))).toBe(false);
    expect(necesitaCuenta(est(1, { grado: 'JARDIN' }))).toBe(false);
  });
});
