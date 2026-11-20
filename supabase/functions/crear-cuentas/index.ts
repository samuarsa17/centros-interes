// Edge Function: crea las cuentas de Supabase Auth de los estudiantes ("alternativa A").
// POST { "ids": [1, 2, …] } (máximo 200). Solo coordinación con verificación en dos pasos.
// Devuelve la contraseña de cada cuenta creada UNA sola vez. Nunca se registran contraseñas
// en console.log ni en la base de datos.

import { MENSAJE_403, clienteAdministrador, esCoordinacion } from '../_shared/coordinacion.ts'
import { responderJson, responderPreflight } from '../_shared/cors.ts'
import {
  CodigoInvalidoError, MENSAJE_CONTRASENA_DEBIL, codigoAIdentificador, generarContrasena,
} from '../_shared/cuentas.ts'

const MAXIMO_POR_LLAMADA = 200
const PREESCOLAR = new Set(['PREJARDIN', 'JARDIN', 'TRANSICION'])

interface FilaEstudiante {
  id: number
  institutional_code: string
  last_names: string
  first_names: string
  school_group: string | null
  grade: string
  is_active: boolean
  auth_user_id: string | null
}

interface Resultado {
  id: number
  codigo: string | null
  apellidos: string | null
  nombres: string | null
  grupo: string | null
  resultado: 'creada' | 'omitida' | 'error'
  contrasena?: string
  error?: string
}

/** Valida el cuerpo: { ids: enteros positivos }, entre 1 y 200, sin repetidos. */
function leerIds(cuerpo: unknown): number[] {
  const ids = (cuerpo as { ids?: unknown } | null)?.ids
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new Error('El cuerpo debe ser { "ids": [ … ] } con al menos un id.')
  }
  if (!ids.every((id) => Number.isSafeInteger(id) && id > 0)) {
    throw new Error('Todos los ids deben ser números enteros positivos.')
  }
  const unicos = [...new Set(ids as number[])]
  if (unicos.length > MAXIMO_POR_LLAMADA) {
    throw new Error(`Máximo ${MAXIMO_POR_LLAMADA} estudiantes por llamada.`)
  }
  return unicos
}

function base(e: FilaEstudiante): Omit<Resultado, 'resultado'> {
  return {
    id: e.id,
    codigo: e.institutional_code,
    apellidos: e.last_names,
    nombres: e.first_names,
    grupo: e.school_group,
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return responderPreflight(req)
  if (req.method !== 'POST') return responderJson(req, 405, { error: 'Método no permitido.' })

  // 1. Primero quién llama; solo después se lee el cuerpo.
  if (!(await esCoordinacion(req))) return responderJson(req, 403, { error: MENSAJE_403 })

  let ids: number[]
  try {
    ids = leerIds(await req.json())
  } catch (e) {
    const mensaje = e instanceof SyntaxError ? 'El cuerpo no es JSON válido.' : (e as Error).message
    return responderJson(req, 400, { error: mensaje })
  }

  const admin = clienteAdministrador()
  const { data, error } = await admin
    .from('students')
    .select('id, institutional_code, last_names, first_names, school_group, grade, is_active, auth_user_id')
    .in('id', ids)
  if (error) {
    console.error('crear-cuentas: no se pudo leer students:', error.code ?? error.message)
    return responderJson(req, 500, { error: 'No se pudo leer la lista de estudiantes.' })
  }

  const porId = new Map((data as FilaEstudiante[]).map((e) => [e.id, e]))
  const resultados: Resultado[] = []

  // 2. Uno por uno, en el orden pedido.
  for (const id of ids) {
    const e = porId.get(id)
    if (!e) {
      resultados.push({ id, codigo: null, apellidos: null, nombres: null, grupo: null, resultado: 'omitida', error: 'El estudiante no existe.' })
      continue
    }
    if (!e.is_active) { resultados.push({ ...base(e), resultado: 'omitida', error: 'El estudiante está inactivo.' }); continue }
    if (e.auth_user_id) { resultados.push({ ...base(e), resultado: 'omitida', error: 'El estudiante ya tiene cuenta.' }); continue }
    if (PREESCOLAR.has(e.grade)) {
      resultados.push({ ...base(e), resultado: 'omitida', error: 'Preescolar no necesita cuenta: su docente asigna el centro.' })
      continue
    }

    let identificador: string
    try {
      identificador = codigoAIdentificador(e.institutional_code)
    } catch (err) {
      if (!(err instanceof CodigoInvalidoError)) throw err
      resultados.push({ ...base(e), resultado: 'error', error: err.message })
      continue
    }

    const contrasena = generarContrasena()
    const creado = await admin.auth.admin.createUser({
      email: identificador,
      password: contrasena,
      email_confirm: true,
      app_metadata: { rol: 'estudiante' },
    })
    if (creado.error || !creado.data.user) {
      // No se vincula una cuenta que ya existía: podría ser ajena al estudiante.
      const codigoError = creado.error?.code
      resultados.push({
        ...base(e),
        resultado: 'error',
        error: codigoError === 'email_exists'
          ? 'Ya existe una cuenta con este código. Revísela a mano en Supabase.'
          : codigoError === 'weak_password'
            ? MENSAJE_CONTRASENA_DEBIL
            : `No se pudo crear la cuenta (${codigoError ?? 'error desconocido'}).`,
      })
      continue
    }
    const usuarioId = creado.data.user.id

    // 3. Vínculo estudiante ↔ cuenta. "is null" evita pisar una cuenta creada al mismo tiempo.
    const vinculo = await admin
      .from('students')
      .update({ auth_user_id: usuarioId })
      .eq('id', e.id)
      .is('auth_user_id', null)
      .select('id')
    if (vinculo.error || vinculo.data?.length !== 1) {
      const borrado = await admin.auth.admin.deleteUser(usuarioId)
      if (borrado.error) {
        console.error(`crear-cuentas: cuenta huérfana ${usuarioId} (no se pudo vincular ni borrar).`)
        resultados.push({
          ...base(e),
          resultado: 'error',
          error: `No se pudo vincular la cuenta y tampoco borrarla. Bórrela a mano en Supabase (usuario ${usuarioId}).`,
        })
      } else {
        resultados.push({ ...base(e), resultado: 'error', error: 'No se pudo vincular la cuenta; se deshizo la creación.' })
      }
      continue
    }

    resultados.push({ ...base(e), resultado: 'creada', contrasena })
  }

  const cuenta = (r: Resultado['resultado']) => resultados.filter((x) => x.resultado === r).length
  console.log(`crear-cuentas: ${cuenta('creada')} creadas, ${cuenta('omitida')} omitidas, ${cuenta('error')} con error.`)

  return responderJson(req, 200, { resultados })
})
