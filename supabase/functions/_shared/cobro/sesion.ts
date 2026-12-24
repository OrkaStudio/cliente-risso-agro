// Lo común de las funciones del cobro que llama la app (COB-05, COB-08). Quién pide lo dice
// Supabase Auth con el token de la sesión, nunca el cuerpo del pedido.

export async function quienPide(req: Request): Promise<{ id: string; email: string | null } | null> {
  const auth = req.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
    headers: { authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '' },
  })
  if (!r.ok) return null
  const u = await r.json() as { id?: string; email?: string | null }
  return u.id ? { id: u.id, email: u.email ?? null } : null
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-troppero-cuenta',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

/**
 * Una función que llama la app para algo del cobro: atiende sólo con la clave de Mercado Pago
 * cargada y una sesión válida, y contesta en castellano si algo falla.
 */
export function atender(nombre: string, hacer: (quien: { id: string }, token: string, cuerpo: Record<string, unknown>) => Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
    if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405)
    const token = Deno.env.get('MP_ACCESS_TOKEN')
    if (!token) return json({ error: 'Todavía no podemos cobrar. Escribinos y lo resolvemos.' }, 503)
    try {
      const quien = await quienPide(req)
      if (!quien) return json({ error: 'Volvé a entrar a Troppero y probá de nuevo.' }, 401)
      return await hacer(quien, token, (await req.json().catch(() => null)) ?? {})
    } catch (e) {
      const { message = String(e), code } = e as { message?: string; code?: string }
      // P0001: lo que la base explica para la persona («Ya estamos revisando tu comprobante»).
      if (code === 'P0001') return json({ error: message }, 409)
      console.error(nombre, message)
      return json({ error: 'No salió. Probá de nuevo en un rato.' }, 500)
    }
  }
}
