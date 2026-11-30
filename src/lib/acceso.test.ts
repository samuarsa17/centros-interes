import { describe, expect, it } from 'vitest';
import {
  MENSAJE_CODIGO_MFA,
  MENSAJE_CREDENCIALES,
  agruparClave,
  decidirPantalla,
  mensajeErrorInicio,
  mensajeErrorMfa,
  usuarioAIdentificador,
  type NivelAal,
} from './acceso';

describe('usuarioAIdentificador', () => {
  it.each([
    ['PRUEBA-0001', 'prueba-0001@estudiantes.invalid'],
    ['  2027A015 ', '2027a015@estudiantes.invalid'],
    ['Coordinacion-Prueba@Colegio.Invalid', 'coordinacion-prueba@colegio.invalid'],
    ['Docente.Prueba@Colegio.Invalid', 'docente.prueba@colegio.invalid'],
    ['  coordinacion-prueba@colegio.invalid  ', 'coordinacion-prueba@colegio.invalid'],
  ])('%j → %s', (texto, esperado) => {
    expect(usuarioAIdentificador(texto)).toBe(esperado);
  });

  it.each(['', '   ', 'a b', 'ñandú', '.abc', 'a..b'])('%j no sirve → null', (texto) => {
    expect(usuarioAIdentificador(texto)).toBeNull();
  });
});

describe('decidirPantalla', () => {
  const casos: [unknown, NivelAal, NivelAal, string][] = [
    ['estudiante', 'aal1', 'aal1', 'estudiante'],
    ['estudiante', 'aal2', 'aal2', 'estudiante'],
    ['docente', 'aal1', 'aal1', 'docente'],
    ['docente', 'aal1', 'aal2', 'docente'],
    ['Docente', 'aal1', 'aal1', 'sin-permisos'],
    ['coordinacion', 'aal2', 'aal2', 'coordinacion'],
    ['coordinacion', 'aal1', 'aal2', 'verificar-codigo'],
    ['coordinacion', 'aal1', 'aal1', 'activar-verificacion'],
    ['coordinacion', null, null, 'activar-verificacion'],
    [undefined, 'aal1', 'aal1', 'sin-permisos'],
    ['', 'aal1', 'aal1', 'sin-permisos'],
    ['admin', 'aal2', 'aal2', 'sin-permisos'],
    ['Coordinacion', 'aal2', 'aal2', 'sin-permisos'],
  ];
  it.each(casos)('rol %j, actual %s, siguiente %s → %s', (rol, aalActual, aalSiguiente, esperado) => {
    expect(decidirPantalla({ rol, aalActual, aalSiguiente })).toBe(esperado);
  });

  it('coordinación nunca entra a sus pantallas sin aal2', () => {
    for (const actual of ['aal1', null] as NivelAal[]) {
      for (const siguiente of ['aal1', 'aal2', null] as NivelAal[]) {
        expect(decidirPantalla({ rol: 'coordinacion', aalActual: actual, aalSiguiente: siguiente })).not.toBe('coordinacion');
      }
    }
  });
});

describe('mensajes de error', () => {
  it('credenciales incorrectas y correo sin confirmar dan el mismo mensaje', () => {
    expect(mensajeErrorInicio({ code: 'invalid_credentials', status: 400 })).toBe(MENSAJE_CREDENCIALES);
    expect(mensajeErrorInicio({ code: 'email_not_confirmed', status: 400 })).toBe(MENSAJE_CREDENCIALES);
  });

  it('distingue límite de intentos y falta de conexión', () => {
    expect(mensajeErrorInicio({ status: 429 })).toMatch(/Demasiados intentos/);
    expect(mensajeErrorInicio({ name: 'AuthRetryableFetchError', status: 0 })).toMatch(/conexión/);
  });

  it('código de la app incorrecto o vencido', () => {
    expect(mensajeErrorMfa({ code: 'mfa_verification_failed', status: 422 })).toBe(MENSAJE_CODIGO_MFA);
    expect(mensajeErrorMfa({ code: 'mfa_challenge_expired' })).toBe(MENSAJE_CODIGO_MFA);
  });

  it('agrupa la clave TOTP de 4 en 4', () => {
    expect(agruparClave('ABCDEFGHIJ')).toBe('ABCD EFGH IJ');
  });
});
