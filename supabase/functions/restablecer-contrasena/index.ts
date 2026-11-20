// Edge Function: genera una contraseña nueva para la cuenta de un estudiante.
// POST { "id": 123 }. Solo coordinación con verificación en dos pasos.
// La contraseña nueva se devuelve UNA sola vez y nunca se registra en logs ni en la base de datos.
// Nota: las sesiones que el estudiante ya tenía abiertas siguen activas hasta que vencen.

import { MENSAJE_403, clienteAdministrador, esCoordinacion } from '../_shared/coordinacion.ts'
import { responderJson, responderPreflight } from '../_shared/cors.ts'
import { MENSAJE_CONTRASENA_DEBIL, generarContrasena } from '../_shared/cuentas.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return responderPreflight(req)
  if (req.method !== 'POST') return responderJson(req, 405, { error: 'Método no permitido.' })

  if (!(await esCoordinacion(req))) return responderJson(req, 403, { error: MENSAJE_403 })

  let id: unknown
  try {
    id = ((await req.json()) as { id?: unknown } | null)?.id
  } catch {
    return responderJson(req, 400, { error: 'El cuerpo no es JSON válido.' })
  }
  if (!Number.isSafeInteger(id) || (id as number) <= 0) {
    return responderJson(req, 400, { error: 'El cuerpo debe ser { "id": <entero positivo> }.' })
  }

  const admin = clienteAdministrador()
  const { data: e, error } = await admin
    .from('students')
    .select('id, institutional_code, last_names, first_names, school_group, auth_user_id')
    .eq('id', id as number)
    .maybeSingle()
  if (error) {
    console.error('restablecer-contrasena: no se pudo leer students:', error.code ?? error.message)
    return responderJson(req, 500, { error: 'No se pudo leer el estudiante.' })
  }
  if (!e) return responderJson(req, 404, { error: 'El estudiante no existe.' })
  if (!e.auth_user_id) return responderJson(req, 404, { error: 'El estudiante no tiene cuenta.' })

  // Solo cuentas de estudiante: así una fila mal vinculada no permite tocar una cuenta de coordinación.
  const usuario = await admin.auth.admin.getUserById(e.auth_user_id)
  if (usuario.error || !usuario.data.user) {
    return responderJson(req, 404, { error: 'La cuenta vinculada no existe en Supabase Auth.' })
  }
  if (usuario.data.user.app_metadata?.rol !== 'estudiante') {
    console.error(`restablecer-contrasena: la cuenta vinculada al estudiante ${e.id} no tiene rol estudiante.`)
    return responderJson(req, 409, { error: 'La cuenta vinculada no es de estudiante. Revísela a mano.' })
  }

  const contrasena = generarContrasena()
  const cambio = await admin.auth.admin.updateUserById(e.auth_user_id, { password: contrasena })
  if (cambio.error) {
    console.error('restablecer-contrasena: no se pudo cambiar la contraseña:', cambio.error.code ?? 'sin código')
    if (cambio.error.code === 'weak_password') return responderJson(req, 422, { error: MENSAJE_CONTRASENA_DEBIL })
    return responderJson(req, 500, { error: 'No se pudo cambiar la contraseña.' })
  }

  console.log(`restablecer-contrasena: contraseña cambiada para el estudiante ${e.id}.`)
  return responderJson(req, 200, {
    id: e.id,
    codigo: e.institutional_code,
    apellidos: e.last_names,
    nombres: e.first_names,
    grupo: e.school_group,
    contrasena,
  })
})
