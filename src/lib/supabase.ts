// Cliente de Supabase para el navegador. Solo usa la clave PUBLICABLE (nunca service_role).
// La sesión se guarda en sessionStorage: se cierra al cerrar la pestaña (computadores compartidos).
// Solo lo usa la capa de datos (src/data/); las pantallas nunca lo importan.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/** true solo con VITE_MODO_DEMO=1: datos simulados en memoria, sin Supabase. */
export const MODO_DEMO = import.meta.env.VITE_MODO_DEMO === '1';

export const MENSAJE_SIN_CONFIGURACION =
  'Falta configurar Supabase: revisa VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY en .env.local.';

let cliente: SupabaseClient | null = null;

/** El cliente se crea la primera vez que se necesita (nunca en modo demostración). */
export function obtenerSupabase(): SupabaseClient {
  if (MODO_DEMO) throw new Error('En modo demostración no se usa Supabase.');
  if (cliente) return cliente;

  const url = import.meta.env.VITE_SUPABASE_URL;
  const clave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !clave) throw new Error(MENSAJE_SIN_CONFIGURACION);

  cliente = createClient(url, clave, {
    auth: {
      storage: window.sessionStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  return cliente;
}
