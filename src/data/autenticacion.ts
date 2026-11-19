// Capa de autenticación real con Supabase Auth ("alternativa A" + verificación en dos pasos TOTP).
// Las pantallas llaman a estas funciones; nunca importan Supabase directamente.

import { obtenerSupabase } from '../lib/supabase';

/** null si Supabase está configurado; si no, el mensaje para mostrar. */
export function revisarConfiguracion(): string | null {
  try {
    obtenerSupabase();
    return null;
  } catch (err) {
    return (err as Error).message;
  }
}
import {
  MENSAJE_CREDENCIALES,
  decidirPantalla,
  mensajeErrorInicio,
  mensajeErrorMfa,
  usuarioAIdentificador,
  type Pantalla,
} from '../lib/acceso';
import type { CodigoGrado } from '../types';

export interface EstadoAcceso {
  pantalla: Pantalla;
  correo: string;
}

/** Estado de la sesión guardada en esta pestaña, o null si no hay sesión. */
export async function estadoActual(): Promise<EstadoAcceso | null> {
  const sb = obtenerSupabase();
  const { data: sesion } = await sb.auth.getSession();
  if (!sesion.session) return null;

  // getUser() consulta al servidor: el rol no sale de lo guardado en el navegador.
  const { data: u, error: errorUsuario } = await sb.auth.getUser();
  if (errorUsuario || !u.user) return null;

  const { data: aal, error: errorAal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (errorAal) throw new Error(mensajeErrorMfa(errorAal));

  const pantalla = decidirPantalla({
    rol: u.user.app_metadata?.rol,
    aalActual: aal.currentLevel,
    aalSiguiente: aal.nextLevel,
  });
  // Sin rol: se cierra la sesión de inmediato (solo en esta pestaña).
  if (pantalla === 'sin-permisos') await sb.auth.signOut({ scope: 'local' });
  return { pantalla, correo: u.user.email ?? '' };
}

/** Inicia sesión con código institucional (estudiante) o correo (coordinación). */
export async function iniciarSesion(usuario: string, contrasena: string): Promise<EstadoAcceso> {
  const email = usuarioAIdentificador(usuario);
  if (!email) throw new Error(MENSAJE_CREDENCIALES); // código inválido: ni siquiera se consulta
  const { error } = await obtenerSupabase().auth.signInWithPassword({ email, password: contrasena });
  if (error) throw new Error(mensajeErrorInicio(error));
  const estado = await estadoActual();
  if (!estado) throw new Error(MENSAJE_CREDENCIALES);
  return estado;
}

export async function cerrarSesion(): Promise<void> {
  await obtenerSupabase().auth.signOut();
}

/** Avisa cuando la sesión se cierra (botón Salir, sesión vencida, otra pestaña). Devuelve cómo dejar de escuchar. */
export function alCerrarseLaSesion(aviso: () => void): () => void {
  const { data } = obtenerSupabase().auth.onAuthStateChange((evento) => {
    // No se llama a Supabase dentro de este aviso (lo recomienda la documentación).
    if (evento === 'SIGNED_OUT') setTimeout(aviso, 0);
  });
  return () => data.subscription.unsubscribe();
}

// ── Verificación en dos pasos (TOTP) ─────────────────────────────────────────

async function verificar(factorId: string, codigo: string): Promise<EstadoAcceso> {
  const sb = obtenerSupabase();
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: codigo.replace(/\s/g, '') });
  if (error) throw new Error(mensajeErrorMfa(error));
  const estado = await estadoActual();
  if (!estado) throw new Error(MENSAJE_CREDENCIALES);
  return estado;
}

/** Con un factor TOTP ya verificado: comprueba el código de 6 dígitos y sube la sesión a aal2. */
export async function verificarCodigo(codigo: string): Promise<EstadoAcceso> {
  const { data, error } = await obtenerSupabase().auth.mfa.listFactors();
  if (error) throw new Error(mensajeErrorMfa(error));
  const factor = data.totp[0]; // data.totp solo trae factores verificados
  if (!factor) throw new Error('No hay una app autenticadora activada en esta cuenta.');
  return verificar(factor.id, codigo);
}

export interface DatosActivacion {
  factorId: string;
  /** Imagen del código QR (data URL en SVG) que entrega Supabase. */
  qr: string;
  /** La misma clave en texto, por si no se puede escanear. */
  clave: string;
}

/** Prepara la activación: borra intentos sin verificar y registra un factor TOTP nuevo. */
export async function prepararActivacion(): Promise<DatosActivacion> {
  const sb = obtenerSupabase();
  const lista = await sb.auth.mfa.listFactors();
  if (lista.error) throw new Error(mensajeErrorMfa(lista.error));
  for (const f of lista.data.all) {
    if (f.factor_type === 'totp' && f.status === 'unverified') {
      await sb.auth.mfa.unenroll({ factorId: f.id });
    }
  }

  const { data, error } = await sb.auth.mfa.enroll({
    factorType: 'totp',
    issuer: 'Centros de Interés',
    friendlyName: `App autenticadora ${new Date().toISOString()}`,
  });
  if (error) throw new Error(mensajeErrorMfa(error));
  return { factorId: data.id, qr: data.totp.qr_code, clave: data.totp.secret };
}

/** Confirma la activación con el primer código de la app; la sesión queda en aal2. */
export function confirmarActivacion(factorId: string, codigo: string): Promise<EstadoAcceso> {
  return verificar(factorId, codigo);
}

// ── Datos del estudiante (pantalla temporal) ─────────────────────────────────

export interface MiEstudiante {
  codigo: string;
  nombres: string;
  apellidos: string;
  grado: CodigoGrado;
  grupo: string | null;
}

/** La fila del propio estudiante (RLS solo deja ver la suya). */
export async function miEstudiante(): Promise<MiEstudiante | null> {
  const { data, error } = await obtenerSupabase()
    .from('students')
    .select('institutional_code, first_names, last_names, grade, school_group')
    .maybeSingle();
  if (error) throw new Error('No se pudieron leer tus datos. Inténtalo de nuevo.');
  if (!data) return null;
  return {
    codigo: data.institutional_code,
    nombres: data.first_names,
    apellidos: data.last_names,
    grado: data.grade as CodigoGrado,
    grupo: data.school_group,
  };
}

// TEMPORAL (prueba de la entrega 3): cuántas ofertas puede leer coordinación desde Supabase.
// Con aal2 deben ser 29. Quitar junto con <IndicadorOfertas> en App.tsx.
export async function contarOfertasSupabase(): Promise<number> {
  const { count, error } = await obtenerSupabase()
    .from('center_offerings')
    .select('id', { count: 'exact', head: true });
  if (error) throw new Error(`No se pudieron contar las ofertas (${error.code ?? 'sin código'}).`);
  return count ?? 0;
}
