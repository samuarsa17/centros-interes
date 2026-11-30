// Reglas puras del inicio de sesión (sin Supabase): conversión del usuario,
// decisión de qué pantalla mostrar y mensajes de error en español.

import { codigoAIdentificador } from '../../supabase/functions/_shared/cuentas.ts';

export type Pantalla =
  | 'estudiante'
  | 'docente'
  | 'coordinacion'
  | 'verificar-codigo'
  | 'activar-verificacion'
  | 'sin-permisos';

/** Nivel de verificación de la sesión. Supabase lo declara como texto; solo 'aal2' habilita coordinación. */
export type NivelAal = 'aal1' | 'aal2' | (string & {}) | null;

/** Mismo mensaje para código inexistente, código inválido y contraseña incorrecta: no revela nada. */
export const MENSAJE_CREDENCIALES = 'Usuario o contraseña incorrectos.';
export const MENSAJE_SIN_PERMISOS = 'Tu cuenta no tiene permisos. Comunícate con coordinación.';
export const MENSAJE_CODIGO_MFA = 'El código no es correcto o ya venció. Escribe el que aparece ahora en tu app.';
const MENSAJE_LIMITE = 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.';
const MENSAJE_CONEXION = 'No hay conexión con el servidor. Revisa tu internet.';
const MENSAJE_GENERAL = 'No se pudo completar la operación. Inténtalo de nuevo.';

/**
 * Lo que escribe la persona → correo para Supabase Auth.
 * Con "@" es un correo (coordinación); sin "@" es un código institucional (estudiante).
 * Devuelve null si no sirve (vacío o código inválido): así no se consulta a Supabase.
 */
export function usuarioAIdentificador(texto: string): string | null {
  const limpio = texto.trim();
  if (limpio === '') return null;
  if (limpio.includes('@')) return limpio.toLowerCase();
  try {
    return codigoAIdentificador(limpio);
  } catch {
    return null;
  }
}

/** Qué pantalla corresponde según el rol (app_metadata.rol) y el nivel de verificación. */
export function decidirPantalla(e: { rol: unknown; aalActual: NivelAal; aalSiguiente: NivelAal }): Pantalla {
  if (e.rol === 'estudiante') return 'estudiante';
  // Docente: entra con su correo y solo contraseña (decisión del 30 nov 2026); solo ve sus centros.
  if (e.rol === 'docente') return 'docente';
  if (e.rol !== 'coordinacion') return 'sin-permisos';
  if (e.aalActual === 'aal2') return 'coordinacion';
  // aal1: si ya tiene un factor verificado, Supabase indica que puede subir a aal2.
  return e.aalSiguiente === 'aal2' ? 'verificar-codigo' : 'activar-verificacion';
}

interface ErrorAuth { code?: string; status?: number; name?: string }

function esErrorDeConexion(e: ErrorAuth): boolean {
  return e.name === 'AuthRetryableFetchError' || e.status === 0 || e.name === 'TypeError';
}

/** Error al iniciar sesión → mensaje en español. */
export function mensajeErrorInicio(e: ErrorAuth): string {
  if (e.status === 429 || e.code === 'over_request_rate_limit') return MENSAJE_LIMITE;
  if (esErrorDeConexion(e)) return MENSAJE_CONEXION;
  // invalid_credentials, email_not_confirmed, user_banned…: siempre el mismo mensaje.
  return MENSAJE_CREDENCIALES;
}

/** Error al verificar el código de la app autenticadora → mensaje en español. */
export function mensajeErrorMfa(e: ErrorAuth): string {
  if (e.status === 429 || e.code === 'over_request_rate_limit') return MENSAJE_LIMITE;
  if (esErrorDeConexion(e)) return MENSAJE_CONEXION;
  if (e.code === 'mfa_verification_failed' || e.code === 'mfa_challenge_expired' || e.status === 422) {
    return MENSAJE_CODIGO_MFA;
  }
  return MENSAJE_GENERAL;
}

/** Clave TOTP en grupos de 4 para copiarla a mano: "ABCD EFGH IJ". */
export function agruparClave(clave: string): string {
  return clave.replace(/(.{4})/g, '$1 ').trim();
}
