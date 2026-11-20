// Generador de contraseñas e identificador interno de las cuentas de estudiantes.
// TypeScript puro (sin nada propio de Deno): lo usan las Edge Functions y lo prueba Vitest.

/** Dominio reservado (RFC 2606): nunca recibe correos reales. */
export const DOMINIO_ESTUDIANTES = 'estudiantes.invalid'

export const LONGITUD_CONTRASENA = 10

/**
 * Alfabeto sin caracteres confusos al leer una contraseña impresa:
 * sin 0, O, o, 1, l, I. Son 56 caracteres (24 mayúsculas + 24 minúsculas + 8 dígitos).
 */
export const ALFABETO_CONTRASENA = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'

/** Mensaje cuando Supabase rechaza una contraseña (código weak_password). */
export const MENSAJE_CONTRASENA_DEBIL =
  'Supabase rechazó la contraseña por no cumplir los requisitos. Revise Authentication → Password requirements.'

/** Largo máximo de la parte antes de la @ en un correo. */
export const LARGO_MAXIMO_CODIGO = 64

/**
 * Letras sin tilde, números y guion, separados por puntos sueltos:
 * no puede empezar ni terminar en punto, ni tener dos puntos seguidos.
 */
const PATRON_CODIGO = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*$/

export class CodigoInvalidoError extends Error {
  constructor(mensaje: string) {
    super(mensaje)
    this.name = 'CodigoInvalidoError'
  }
}

/** Devuelve el motivo por el que el código no sirve, o null si es válido. */
export function motivoCodigoInvalido(codigo: string): string | null {
  const limpio = codigo.trim()
  if (limpio === '') return 'El código está vacío.'
  if (limpio.length > LARGO_MAXIMO_CODIGO) {
    return `El código tiene más de ${LARGO_MAXIMO_CODIGO} caracteres.`
  }
  if (!PATRON_CODIGO.test(limpio)) {
    return 'El código solo puede tener letras sin tilde, números, guion y puntos sueltos (no al inicio ni al final).'
  }
  return null
}

/** "PRUEBA-0001" → "prueba-0001@estudiantes.invalid". Lanza CodigoInvalidoError si no es válido. */
export function codigoAIdentificador(codigo: string): string {
  const motivo = motivoCodigoInvalido(codigo)
  if (motivo) throw new CodigoInvalidoError(motivo)
  return `${codigo.trim().toLowerCase()}@${DOMINIO_ESTUDIANTES}`
}

/**
 * true si la contraseña tiene al menos una minúscula, una mayúscula y un dígito
 * (requisito de Supabase: "Lowercase, uppercase letters and digits").
 */
export function cumpleRequisitos(contrasena: string): boolean {
  return /[a-z]/.test(contrasena) && /[A-Z]/.test(contrasena) && /[0-9]/.test(contrasena)
}

/**
 * Contraseña aleatoria con crypto.getRandomValues que SIEMPRE tiene minúscula, mayúscula y dígito.
 * Método "descartar y repetir": se genera una contraseña uniforme y, si le falta alguna clase,
 * se descarta y se genera otra (pasa en ~25 % de los casos, casi siempre por falta de dígito).
 * Así todas las contraseñas válidas tienen exactamente la misma probabilidad.
 */
export function generarContrasena(longitud: number = LONGITUD_CONTRASENA): string {
  if (!Number.isInteger(longitud) || longitud < 3) {
    throw new Error('La contraseña necesita al menos 3 caracteres (minúscula, mayúscula y dígito).')
  }
  for (;;) {
    const candidata = contrasenaUniforme(longitud)
    if (cumpleRequisitos(candidata)) return candidata
  }
}

/**
 * Contraseña uniforme sobre el alfabeto, sin garantizar clases.
 * Usa "rechazo de valores": descarta los bytes ≥ 224 (el mayor múltiplo de 56 que cabe en 256),
 * para que todos los caracteres tengan la misma probabilidad (con un simple % 56 no la tendrían).
 */
function contrasenaUniforme(longitud: number): string {
  const n = ALFABETO_CONTRASENA.length
  const limite = 256 - (256 % n)
  const bytes = new Uint8Array(longitud * 2)
  let resultado = ''
  while (resultado.length < longitud) {
    crypto.getRandomValues(bytes)
    for (const byte of bytes) {
      if (byte >= limite) continue
      resultado += ALFABETO_CONTRASENA[byte % n]
      if (resultado.length === longitud) break
    }
  }
  return resultado
}
