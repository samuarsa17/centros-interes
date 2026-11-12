// CORS y respuestas JSON comunes a las Edge Functions.
// Solo se permiten los orígenes del secreto ORIGENES_PERMITIDOS (separados por coma),
// por ejemplo: "http://localhost:5173,https://centros-interes.pages.dev".

const ENCABEZADOS_PERMITIDOS = 'authorization, x-client-info, apikey, content-type'

function origenesPermitidos(): string[] {
  return (Deno.env.get('ORIGENES_PERMITIDOS') ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
}

export function encabezadosCors(req: Request): Record<string, string> {
  const encabezados: Record<string, string> = {
    'Access-Control-Allow-Headers': ENCABEZADOS_PERMITIDOS,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
  const origen = req.headers.get('Origin')
  if (origen && origenesPermitidos().includes(origen)) {
    encabezados['Access-Control-Allow-Origin'] = origen
  }
  return encabezados
}

/** Respuesta a la consulta previa (preflight) que hace el navegador. */
export function responderPreflight(req: Request): Response {
  return new Response(null, { status: 204, headers: encabezadosCors(req) })
}

/** Respuesta JSON que nunca se guarda en caché (puede llevar contraseñas). */
export function responderJson(req: Request, estado: number, cuerpo: unknown): Response {
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: {
      ...encabezadosCors(req),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  })
}
