// Prueba del inicio de sesión con Supabase Auth ("alternativa A", versión simple).
// Uso (la contraseña NO se guarda en ningún archivo):
//   PRUEBA_PASSWORD='...' node --env-file=.env.local scripts/prueba-login.mjs
// Nunca imprime tokens. Solo usa la clave publicable (nunca service_role).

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

/** Convierte un código institucional en el identificador interno de Supabase Auth. */
function codigoAIdentificador(codigo) {
  return `${codigo.trim().toLowerCase()}@estudiantes.invalid`
}

const supabase = createClient(url, clave, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const resultados = []
function registrar(letra, nombre, ok, detalle) {
  resultados.push({ letra, nombre, ok })
  console.log(`\n${ok ? '✅' : '❌'} ${letra}) ${nombre}`)
  if (detalle) console.log(`   ${detalle}`)
}

// a) Código → identificador interno
const codigo = 'PRUEBA-0001'
const identificador = codigoAIdentificador(codigo)
registrar('a', 'Código → identificador interno',
  identificador === 'prueba-0001@estudiantes.invalid',
  `"${codigo}" → ${identificador}`)

// b) Inicio de sesión con la contraseña correcta
{
  const { data, error } = await supabase.auth.signInWithPassword({ email: identificador, password })
  if (error) {
    registrar('b', 'Inicio de sesión con contraseña correcta', false, `Error: ${error.message}`)
  } else {
    registrar('b', 'Inicio de sesión con contraseña correcta', true,
      `Correo: ${data.user.email} · id: ${data.user.id}`)
  }
}

// c) Lectura de students con la sesión iniciada (RLS activo, sin políticas → lista vacía)
{
  const { data, error } = await supabase.from('students').select('id')
  if (error) {
    registrar('c', 'Leer students con sesión (debe dar 0 filas)', false,
      `Error: ${error.message}${error.code ? ` (código ${error.code})` : ''}`)
  } else {
    registrar('c', 'Leer students con sesión (debe dar 0 filas)', data.length === 0,
      `Filas devueltas: ${data.length}`)
  }
}

// d) Cierre de sesión
{
  const { error } = await supabase.auth.signOut()
  const { data } = await supabase.auth.getSession()
  registrar('d', 'Cerrar sesión', !error && data.session === null,
    error ? `Error: ${error.message}` : 'Sesión cerrada (no queda sesión activa)')
}

// e) Inicio de sesión con contraseña incorrecta (debe fallar)
{
  const { data, error } = await supabase.auth.signInWithPassword({
    email: identificador,
    password: 'contraseña-incorrecta-de-prueba',
  })
  if (error) {
    registrar('e', 'Inicio de sesión con contraseña incorrecta (debe fallar)', true,
      `Mensaje de error: ${error.message}`)
  } else {
    registrar('e', 'Inicio de sesión con contraseña incorrecta (debe fallar)', false,
      `¡Inició sesión! Usuario: ${data.user?.email}`)
    await supabase.auth.signOut()
  }
}

const aprobadas = resultados.filter((r) => r.ok).length
console.log(`\nResumen: ${aprobadas}/${resultados.length} pruebas aprobadas`)
process.exit(aprobadas === resultados.length ? 0 : 1)
