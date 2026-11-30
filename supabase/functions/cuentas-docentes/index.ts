// Edge Function: cuentas de los DOCENTES líderes (entran con su correo institucional, rol "docente").
// POST { "accion": "crear" | "restablecer" | "quitar", "id": 7 }. Solo coordinación con verificación en dos pasos.
// - crear: el docente debe estar activo, tener correo y no tener cuenta. Devuelve la contraseña UNA sola vez.
// - restablecer: contraseña nueva (solo si la cuenta vinculada es de rol docente). La devuelve UNA sola vez.
// - quitar: borra la cuenta (solo de rol docente); el docente queda sin cuenta (para cambiar el correo o eliminarlo).
// Nunca se registran contraseñas en console.log ni en la base de datos.

import { MENSAJE_403, clienteAdministrador, esCoordinacion } from '../_shared/coordinacion.ts'
import { responderJson, responderPreflight } from '../_shared/cors.ts'
import { MENSAJE_CONTRASENA_DEBIL, generarContrasena } from '../_shared/cuentas.ts'

const ACCIONES = ['crear', 'restablecer', 'quitar'] as const
type Accion = (typeof ACCIONES)[number]

interface FilaDocente {
  id: number
  full_name: string
  email: string | null
  is_active: boolean
  auth_user_id: string | null
}

/** Valida el cuerpo: { accion, id }. */
function leerPedido(cuerpo: unknown): { accion: Accion; id: number } {
  const c = cuerpo as { accion?: unknown; id?: unknown } | null
  if (!ACCIONES.includes(c?.accion as Accion)) {
    throw new Error('El cuerpo debe ser { "accion": "crear" | "restablecer" | "quitar", "id": <entero positivo> }.')
  }
  if (!Number.isSafeInteger(c?.id) || (c?.id as number) <= 0) {
    throw new Error('El id del docente debe ser un número entero positivo.')
  }
  return { accion: c!.accion as Accion, id: c!.id as number }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return responderPreflight(req)
  if (req.method !== 'POST') return responderJson(req, 405, { error: 'Método no permitido.' })

  // 1. Primero quién llama; solo después se lee el cuerpo.
  if (!(await esCoordinacion(req))) return responderJson(req, 403, { error: MENSAJE_403 })

  let pedido: { accion: Accion; id: number }
  try {
    pedido = leerPedido(await req.json())
  } catch (e) {
    const mensaje = e instanceof SyntaxError ? 'El cuerpo no es JSON válido.' : (e as Error).message
    return responderJson(req, 400, { error: mensaje })
  }

  const admin = clienteAdministrador()
  const { data, error } = await admin
    .from('teachers')
    .select('id, full_name, email, is_active, auth_user_id')
    .eq('id', pedido.id)
    .maybeSingle()
  if (error) {
    console.error('cuentas-docentes: no se pudo leer teachers:', error.code ?? error.message)
    return responderJson(req, 500, { error: 'No se pudo leer el docente.' })
  }
  if (!data) return responderJson(req, 404, { error: 'El docente no existe.' })
  const d = data as FilaDocente
  const respuesta = (contrasena?: string) => ({ id: d.id, nombre: d.full_name, correo: d.email, contrasena })

  // ── crear ──────────────────────────────────────────────────────────────────
  if (pedido.accion === 'crear') {
    if (!d.is_active) return responderJson(req, 409, { error: 'El docente está inactivo. Actívalo primero.' })
    if (!d.email) return responderJson(req, 409, { error: 'El docente no tiene correo. Agrégalo con «Editar».' })
    if (d.auth_user_id) return responderJson(req, 409, { error: 'El docente ya tiene cuenta.' })

    const contrasena = generarContrasena()
    const creado = await admin.auth.admin.createUser({
      email: d.email.trim().toLowerCase(),
      password: contrasena,
      email_confirm: true,
      app_metadata: { rol: 'docente' },
    })
    if (creado.error || !creado.data.user) {
      // No se vincula una cuenta que ya existía: podría ser de otra persona (o de coordinación).
      const codigo = creado.error?.code
      console.error('cuentas-docentes: no se pudo crear la cuenta del docente', d.id, codigo ?? 'sin código')
      if (codigo === 'email_exists') {
        return responderJson(req, 409, { error: 'Ya existe una cuenta con ese correo. Revísela a mano en Supabase.' })
      }
      if (codigo === 'weak_password') return responderJson(req, 422, { error: MENSAJE_CONTRASENA_DEBIL })
      return responderJson(req, 500, { error: `No se pudo crear la cuenta (${codigo ?? 'error desconocido'}).` })
    }
    const usuarioId = creado.data.user.id

    // Vínculo docente ↔ cuenta. "is null" evita pisar una cuenta creada al mismo tiempo.
    const vinculo = await admin
      .from('teachers')
      .update({ auth_user_id: usuarioId })
      .eq('id', d.id)
      .is('auth_user_id', null)
      .select('id')
    if (vinculo.error || vinculo.data?.length !== 1) {
      const borrado = await admin.auth.admin.deleteUser(usuarioId)
      if (borrado.error) {
        console.error(`cuentas-docentes: cuenta huérfana ${usuarioId} (no se pudo vincular ni borrar).`)
        return responderJson(req, 500, {
          error: `No se pudo vincular la cuenta y tampoco borrarla. Bórrela a mano en Supabase (usuario ${usuarioId}).`,
        })
      }
      return responderJson(req, 500, { error: 'No se pudo vincular la cuenta; se deshizo la creación.' })
    }
    console.log(`cuentas-docentes: cuenta creada para el docente ${d.id}.`)
    return responderJson(req, 200, respuesta(contrasena))
  }

  // ── restablecer y quitar: solo sobre una cuenta de rol docente ────────────
  if (!d.auth_user_id) return responderJson(req, 404, { error: 'El docente no tiene cuenta.' })
  const usuario = await admin.auth.admin.getUserById(d.auth_user_id)
  if (usuario.error || !usuario.data.user) {
    return responderJson(req, 404, { error: 'La cuenta vinculada no existe en Supabase Auth.' })
  }
  // Así una fila mal vinculada no permite tocar una cuenta de coordinación o de un estudiante.
  if (usuario.data.user.app_metadata?.rol !== 'docente') {
    console.error(`cuentas-docentes: la cuenta vinculada al docente ${d.id} no tiene rol docente.`)
    return responderJson(req, 409, { error: 'La cuenta vinculada no es de docente. Revísela a mano.' })
  }

  if (pedido.accion === 'restablecer') {
    const contrasena = generarContrasena()
    const cambio = await admin.auth.admin.updateUserById(d.auth_user_id, { password: contrasena })
    if (cambio.error) {
      console.error('cuentas-docentes: no se pudo cambiar la contraseña:', cambio.error.code ?? 'sin código')
      if (cambio.error.code === 'weak_password') return responderJson(req, 422, { error: MENSAJE_CONTRASENA_DEBIL })
      return responderJson(req, 500, { error: 'No se pudo cambiar la contraseña.' })
    }
    console.log(`cuentas-docentes: contraseña cambiada para el docente ${d.id}.`)
    return responderJson(req, 200, respuesta(contrasena))
  }

  // quitar: al borrar la cuenta, teachers.auth_user_id queda vacío (on delete set null).
  const borrado = await admin.auth.admin.deleteUser(d.auth_user_id)
  if (borrado.error) {
    console.error('cuentas-docentes: no se pudo borrar la cuenta:', borrado.error.code ?? 'sin código')
    return responderJson(req, 500, { error: 'No se pudo quitar la cuenta.' })
  }
  await admin.from('teachers').update({ auth_user_id: null }).eq('id', d.id)
  console.log(`cuentas-docentes: cuenta quitada al docente ${d.id}.`)
  return responderJson(req, 200, respuesta())
})
