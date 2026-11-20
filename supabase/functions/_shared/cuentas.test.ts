import { describe, expect, it } from 'vitest'
import {
  ALFABETO_CONTRASENA,
  CodigoInvalidoError,
  LONGITUD_CONTRASENA,
  codigoAIdentificador,
  cumpleRequisitos,
  generarContrasena,
  motivoCodigoInvalido,
} from './cuentas.ts'

const CONFUSOS = ['0', 'O', 'o', '1', 'l', 'I']
const MUESTRA = 1000

describe('generarContrasena', () => {
  it('tiene 10 caracteres', () => {
    expect(LONGITUD_CONTRASENA).toBe(10)
    for (let i = 0; i < 50; i++) expect(generarContrasena()).toHaveLength(10)
  })

  it('el alfabeto no tiene caracteres confusos ni repetidos', () => {
    for (const c of CONFUSOS) expect(ALFABETO_CONTRASENA).not.toContain(c)
    expect(new Set(ALFABETO_CONTRASENA).size).toBe(ALFABETO_CONTRASENA.length)
    expect(ALFABETO_CONTRASENA).toHaveLength(56)
  })

  it(`en ${MUESTRA} contraseñas solo aparecen caracteres del alfabeto`, () => {
    for (let i = 0; i < MUESTRA; i++) {
      for (const c of generarContrasena()) {
        expect(CONFUSOS).not.toContain(c)
        expect(ALFABETO_CONTRASENA).toContain(c)
      }
    }
  })

  it('en 10.000 contraseñas: minúscula, mayúscula y dígito siempre, sin confusos, largo 10', () => {
    for (let i = 0; i < 10_000; i++) {
      const c = generarContrasena()
      expect(c).toHaveLength(10)
      expect(c).toMatch(/[a-z]/)
      expect(c).toMatch(/[A-Z]/)
      expect(c).toMatch(/[0-9]/)
      expect(c).not.toMatch(/[0Oo1lI]/)
    }
  })

  it('el dígito aparece alguna vez en cada una de las 10 posiciones', () => {
    const posiciones = new Set<number>()
    for (let i = 0; i < 2_000 && posiciones.size < 10; i++) {
      const c = generarContrasena()
      for (let p = 0; p < c.length; p++) if (/[0-9]/.test(c[p])) posiciones.add(p)
    }
    expect([...posiciones].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  })

  it('cumpleRequisitos exige las tres clases', () => {
    expect(cumpleRequisitos('abcDEF2345')).toBe(true)
    expect(cumpleRequisitos('abcdefghij')).toBe(false)
    expect(cumpleRequisitos('ABCDEF2345')).toBe(false)
    expect(cumpleRequisitos('abcDEFghij')).toBe(false)
  })

  it.each([0, 2, 1.5])('rechaza una longitud de %s', (n) => {
    expect(() => generarContrasena(n)).toThrow()
  })

  it(`${MUESTRA} contraseñas seguidas son todas distintas`, () => {
    const vistas = new Set<string>()
    for (let i = 0; i < MUESTRA; i++) vistas.add(generarContrasena())
    expect(vistas.size).toBe(MUESTRA)
  })
})

describe('codigoAIdentificador', () => {
  it.each([
    ['PRUEBA-0001', 'prueba-0001@estudiantes.invalid'],
    ['  PRUEBA-0001  ', 'prueba-0001@estudiantes.invalid'],
    ['2027A015', '2027a015@estudiantes.invalid'],
    ['est.2027.15', 'est.2027.15@estudiantes.invalid'],
    ['a', 'a@estudiantes.invalid'],
  ])('acepta %j → %s', (codigo, esperado) => {
    expect(motivoCodigoInvalido(codigo)).toBeNull()
    expect(codigoAIdentificador(codigo)).toBe(esperado)
  })

  it.each([
    ['', 'vacío'],
    ['   ', 'solo espacios'],
    ['a b', 'espacio en medio'],
    ['ñandú', 'ñ y tilde'],
    ['x@y', 'arroba'],
    ['a/b', 'barra'],
    ['a_b', 'guion bajo'],
    ['.abc', 'empieza con punto'],
    ['abc.', 'termina con punto'],
    ['a..b', 'dos puntos seguidos'],
    ['a'.repeat(65), 'más de 64 caracteres'],
  ])('rechaza %j (%s)', (codigo) => {
    expect(motivoCodigoInvalido(codigo)).not.toBeNull()
    expect(() => codigoAIdentificador(codigo)).toThrow(CodigoInvalidoError)
  })

  it('acepta exactamente 64 caracteres', () => {
    expect(motivoCodigoInvalido('a'.repeat(64))).toBeNull()
  })
})
