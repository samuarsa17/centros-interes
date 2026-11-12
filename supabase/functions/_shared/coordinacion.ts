// Clientes de Supabase y verificación de coordinación para las Edge Functions.
// Las claves las entrega Supabase como variables de entorno: nunca se escriben en el código.
// Se prefieren las claves nuevas (SUPABASE_*_KEYS); las antiguas (anon / service_role)
// dejan de funcionar a fines de 2026 y solo se usan si las nuevas no están.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.119.0'

const OPCIONES_SERVIDOR = { auth: { persistSession: false, autoRefreshToken: false } }

/** Lee una clave nueva (JSON con nombre → clave) o, si no existe, la antigua. */
function leerClave(variableNueva: string, variableAntigua: string): string {
  const nuevas = Deno.env.get(variableNueva)
  if (nuevas) {
    const porNombre = JSON.parse(nuevas) as Record<string, string>
    const clave = porNombre['default'] ?? Object.values(porNombre)[0]
    if (clave) return clave
  }
  const antigua = Deno.env.get(variableAntigua)
  if (antigua) return antigua
  throw new Error(`Falta la variable de entorno ${variableNueva} (o ${variableAntigua}).`)
}

function urlProyecto(): string {
  const url = Deno.env.get('SUPABASE_URL')
  if (!url) throw new Error('Falta la variable de entorno SUPABASE_URL.')
  return url
}

/**
 * true solo si quien llama es coordinación con verificación en dos pasos (aal2).
 * La decisión la toma la base de datos con es_coordinacion(), usando el token de quien llama.
 */
export async function esCoordinacion(req: Request): Promise<boolean> {
  const autorizacion = req.headers.get('Authorization')
  if (!autorizacion?.startsWith('Bearer ')) return false

  const cliente = createClient(urlProyecto(), leerClave('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), {
    ...OPCIONES_SERVIDOR,
    global: { headers: { Authorization: autorizacion } },
  })
  const { data, error } = await cliente.rpc('es_coordinacion')
  if (error) {
    console.error('es_coordinacion() falló:', error.code ?? error.message)
    return false
  }
  return data === true
}

/** Cliente de administrador (salta RLS). Usarlo solo después de esCoordinacion(). */
export function clienteAdministrador(): SupabaseClient {
  return createClient(urlProyecto(), leerClave('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), OPCIONES_SERVIDOR)
}

export const MENSAJE_403 = 'Solo coordinación, con verificación en dos pasos, puede hacer esta operación.'
