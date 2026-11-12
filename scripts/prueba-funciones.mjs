// Prueba que las Edge Functions rechacen a quien no es coordinación.
// Uso (la contraseña NO se guarda en ningún archivo):
//   PRUEBA_PASSWORD='...' node --env-file=.env.local scripts/prueba-funciones.mjs
// Usa la cuenta de prueba prueba-0001 (rol estudiante). Solo muestra códigos de estado y mensajes;
// nunca tokens. Envía ids ficticios: aunque algo fallara, no se crearía ninguna cuenta real.

import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const clave = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
const password = process.env.PRUEBA_PASSWORD

const faltantes = [
  ['VITE_SUPABASE_URL', url],
  ['VITE_SUPABASE_PUBLISHABLE_KEY', clave],
  ['PRUEBA_PASSWORD', password],
].filter(([, valor]) => !valor).map(([nombre]) => nombre)
if (faltantes.length > 0) {
  console.error(`Faltan variables de entorno: ${faltantes.join(', ')}`)
  process.exit(1)
}

const IDS_FICTICIOS = [999999]
const resultados = []

/**
 * Llama a la función con fetch directo para ver el código HTTP exacto.
 * conApikey = false simula una llamada sin ninguna credencial.
 */
async function llamar(nombre, cuerpo, token, conApikey = true) {
  const encabezados = { 'Content-Type': 'application/json' }
  if (conApikey) encabezados.apikey = clave
  if (token) encabezados.Authorization = `Bearer ${token}`
  const respuesta = await fetch(`${url}/functions/v1/${nombre}`, {
    method: 'POST',
    headers: encabezados,
    body: JSON.stringify(cuerpo),
  })
  let mensaje = await respuesta.text()
  try { mensaje = JSON.parse(mensaje).error ?? JSON.parse(mensaje).msg ?? JSON.parse(mensaje).message ?? mensaje } catch { /* texto plano */ }
  return { estado: respuesta.status, mensaje }
}

function registrar(numero, nombre, esperado, { estado, mensaje }) {
  const ok = estado === esperado
  resultados.push(ok)
  console.log(`\n${ok ? '✅' : '❌'} ${numero}) ${nombre}`)
  console.log(`   Esperado ${esperado}, recibido ${estado}: ${mensaje}`)
}

// 1) Sin ninguna credencial → 401 (lo rechaza la entrada de Supabase, verify_jwt)
registrar(1, 'crear-cuentas sin ninguna credencial', 401,
  await llamar('crear-cuentas', { ids: IDS_FICTICIOS }, null, false))

// 2) Token inventado → 401 (verify_jwt rechaza un JWT que no es válido)
registrar(2, 'crear-cuentas con un token inventado', 401,
  await llamar('crear-cuentas', { ids: IDS_FICTICIOS }, 'token.inventado.x'))

// 3) Solo la clave publicable → la entrada la acepta como "anónimo" (es pública por diseño),
//    así que llega al código, y es_coordinacion() la rechaza → 403
registrar(3, 'crear-cuentas solo con la clave publicable (anónimo)', 403,
  await llamar('crear-cuentas', { ids: IDS_FICTICIOS }))

// Sesión de estudiante
const supabase = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } })
const { data, error } = await supabase.auth.signInWithPassword({
  email: 'prueba-0001@estudiantes.invalid',
  password,
})
if (error) {
  console.error(`\nNo se pudo iniciar sesión con prueba-0001: ${error.message}`)
  process.exit(1)
}
console.log(`\nSesión iniciada como ${data.user.email} (rol ${data.user.app_metadata?.rol ?? 'sin rol'})`)
const token = data.session.access_token

// 4) y 5) Estudiante con sesión válida → 403
registrar(4, 'crear-cuentas como estudiante', 403, await llamar('crear-cuentas', { ids: IDS_FICTICIOS }, token))
registrar(5, 'restablecer-contrasena como estudiante', 403, await llamar('restablecer-contrasena', { id: IDS_FICTICIOS[0] }, token))

await supabase.auth.signOut()

const aprobadas = resultados.filter(Boolean).length
console.log(`\nResumen: ${aprobadas}/${resultados.length} pruebas aprobadas`)
process.exit(aprobadas === resultados.length ? 0 : 1)
